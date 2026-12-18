import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { OutputFile } from 'esbuild';
import { createAdminServer } from './http';
import { type Comparison, sameParams } from './model';
import { games } from './registry';
import { createService, type Job } from './service';

if (!isMainThread) {
  const { game, baseline, params, spins, seed, bet }: Job = workerData;
  const adapter = games.get(game)!;
  const base = adapter.simulate(baseline, spins, seed, bet);
  const trial = sameParams(baseline, params) ? base : adapter.simulate(params, spins, seed, bet);
  parentPort!.postMessage({ baseline: base, trial });
}

function run(job: Job): Promise<Comparison> {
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
  const service = createService({
    games,
    dbPath: join(dir, checkout + '.sqlite'),
    operator: userInfo().username,
    run,
    engineHash: createHash('sha256')
      .update(readFileSync(new URL(import.meta.url)))
      .digest('hex'),
  });
  const server = createAdminServer({ assets: assets(files), password, api: service.api });
  server.once('close', service.close);
  server.listen(port, '127.0.0.1', () => console.log('Game Math Simulator  http://127.0.0.1:' + port));
}
