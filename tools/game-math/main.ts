import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { OutputFile } from 'esbuild';
import { createAdminServer } from './http';
import { jobProgress } from './progress';
import { type Comparison, sameParams } from './model';
import { games } from './registry';
import { createService, type Job } from './service';
import { createPreview, previewRead, previewSchema, previewWrite, runPair, type Pair } from './preview';
import type { Block } from './comparison';

import {
  createFusion,
  fusionSchema,
  fusionRead,
  fusionWrite,
  runFusion,
  type FusionBlock,
  type FusionPair,
} from './v3/service';

if (!isMainThread && 'mode' in workerData) {
  parentPort!.postMessage(runFusion(workerData));
} else if (!isMainThread && !('game' in workerData)) {
  parentPort!.postMessage(runPair(workerData));
} else if (!isMainThread) {
  const { game, baseline, params, spins, seed, bet }: Job = workerData;
  const adapter = games.get(game)!;
  const base = adapter.simulate(baseline, spins, seed, bet);
  const trial = sameParams(baseline, params) ? base : adapter.simulate(params, spins, seed, bet);
  parentPort!.postMessage({ baseline: base, trial });
}

function run(job: Job): Promise<Comparison>;
function run(job: Block): Promise<Pair>;
function run(job: FusionBlock): Promise<FusionPair>;
function run(job: Job | Block | FusionBlock): Promise<Comparison | Pair | FusionPair> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: job, env: {} });
    const timer = setTimeout(() => void worker.terminate(), 180_000);
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Simulation stopped before completion'));
    });
  });
}

function assets(files: OutputFile[]) {
  const html = 'text/html; charset=utf-8';
  const css = 'text/css; charset=utf-8';
  const login = readFileSync('tools/game-math/login.html', 'utf8');
  const map = new Map<string, { type: string; body: string | Uint8Array }>([
    ['/login', { type: html, body: login }],
    [
      '/login?error=1',
      { type: html, body: login.replace('<!--error-->', '<p role="alert">รหัสไม่ถูกต้อง ลองอีกครั้ง</p>') },
    ],
    ['/login.css', { type: css, body: readFileSync('tools/game-math/login.css') }],
    ['/cover.jpg', { type: 'image/jpeg', body: readFileSync('public/assets/thumbnails/nova-ascent.jpg') }],
    ['/', { type: html, body: readFileSync('tools/game-math/index.html') }],
  ]);
  for (const file of files) {
    map.set('/' + basename(file.path), {
      type: file.path.endsWith('.css') ? css : 'text/javascript',
      body: file.contents,
    });
  }
  return map;
}

// Use the operator's home directory, outside both the Vite tree and the public build.
export function start(files: OutputFile[]) {
  const port = Number(process.env.PULSE_MATH_PORT || 5290);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid PULSE_MATH_PORT');
  const dir = join(homedir(), '.pulse-arcade', 'game-math');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const key = join(dir, 'admin-key.txt');
  let password = process.env.PULSE_MATH_PASSWORD;
  if (password === undefined) {
    if (!existsSync(key))
      writeFileSync(key, randomBytes(24).toString('base64url'), { mode: 0o600, flag: 'wx' });
    password = readFileSync(key, 'utf8').trim();
    console.log('Admin key file', key);
  }
  if (password.trim().length < 16) throw new Error('Use at least 16 characters for PULSE_MATH_PASSWORD');
  const checkout = createHash('sha256').update(process.cwd()).digest('hex').slice(0, 16);
  const engineHash = createHash('sha256')
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex');
  const service = createService({
    games,
    dbPath: join(dir, checkout + '.sqlite'),
    operator: userInfo().username,
    run,
    engineHash,
  });
  const db = new DatabaseSync(join(dir, checkout + '-preview.sqlite'));
  db.exec(previewSchema);
  const get = db.prepare(previewRead);
  const put = db.prepare(previewWrite);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(
      () => void preview.tick().catch(() => console.error('Preview checkpoint unavailable')),
      10,
    );
  }
  const preview = createPreview({
    engineHash,
    run,
    schedule,
    read: () => {
      const row = !closed && get.get();
      return row ? JSON.parse(String(row.job)) : undefined;
    },
    save: (job) => {
      put.run(JSON.stringify(job));
    },
  });
  db.exec(fusionSchema);
  const readFusion = db.prepare(fusionRead);
  const writeFusion = db.prepare(fusionWrite);
  let fusionTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleFusion() {
    clearTimeout(fusionTimer);
    fusionTimer = setTimeout(
      () => void fusion.tick().catch(() => console.error('Fusion checkpoint unavailable')),
      10,
    );
  }
  const fusion = createFusion({
    engineHash,
    run,
    schedule: scheduleFusion,
    read: (key) => {
      const row = !closed && readFusion.get(key);
      return row ? JSON.parse(String(row.data)) : undefined;
    },
    save: (key, data) => {
      writeFusion.run(key, JSON.stringify(data));
    },
  });
  const server = createAdminServer({
    assets: assets(files),
    password,
    api: async (path, method, body) => {
      if (method === 'GET' && path === '/api/fusion/progress') {
        const row = readFusion.get('job');
        return jobProgress(row && JSON.parse(String(row.data)), engineHash);
      }
      if (method === 'GET' && path === '/api/triad/progress') {
        const row = get.get();
        return jobProgress(row && JSON.parse(String(row.job)), engineHash);
      }
      if (path.startsWith('/api/fusion')) return fusion.api(path, method, body);
      if (path.startsWith('/api/triad')) return preview.api(path, method, body);
      return service.api(path, method, body);
    },
  });
  server.once('listening', schedule);
  server.once('listening', scheduleFusion);
  server.once('close', () => {
    closed = true;
    clearTimeout(fusionTimer);
    clearTimeout(timer);
    db.close();
    service.close();
  });
  server.listen(port, '127.0.0.1', () => console.log('Game Math Simulator  http://127.0.0.1:' + port));
}
