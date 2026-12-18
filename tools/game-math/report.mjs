import { build } from 'esbuild';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const load = createRequire(import.meta.url);
if (!isMainThread) {
  const { simulate } = load(workerData);
  parentPort.on('message', ({ index, input }) => {
    const { counts, cursor } = simulate(input);
    parentPort.postMessage({ index, counts, pendingPrisms: cursor.vault.purple.length ?? 0 });
  });
} else {
  const version = process.argv[2];
  if (!['v1', 'v2'].includes(version)) throw new Error('Select v1 or v2');
  const source = (
    await build({
      entryPoints: ['tools/game-math/' + version + '.ts'],
      platform: 'node',
      format: 'cjs',
      target: 'es2022',
      write: false,
      bundle: true,
      minify: true,
    })
  ).outputFiles[0].text;
  const engineHash = createHash('sha256').update(source).digest('hex');
  const cache = resolve('node_modules/.cache/pulse-math');
  mkdirSync(cache, { recursive: true });
  const modulePath = resolve(cache, version + '-' + engineHash + '.cjs');
  writeFileSync(modulePath, source);
  const { blockSize, maxSpins, blockSeed, counters, combine, approved } = load(modulePath);
  const seed = 20261230,
    bet = 10,
    params = approved.params,
    blocks = maxSpins / blockSize;
  const threads = Math.max(1, Math.min(blocks, availableParallelism() - 2));
  const totals = counters();
  let index = 0,
    done = 0;
  const started = Date.now();
  const streams = [];
  console.log(version, threads, started, params);
  for (let i = 0; i < threads; i++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: modulePath, env: {} });
    const next = () => {
      if (index >= blocks) return void worker.terminate();
      worker.postMessage({ index, input: { params, bet, seed: blockSeed(seed, index++), spins: blockSize } });
    };
    worker.on('message', ({ index: id, counts: part, pendingPrisms }) => {
      combine(totals, part);
      streams[id] = {
        seed: blockSeed(seed, id),
        spins: part.spins,
        totalCents: part.totalCents,
        draws: part.draws,
        pendingPrisms,
      };
      done++;
      console.log(version, done + '/' + blocks, Math.floor((Date.now() - started) / 1000) + 's');
      if (done === blocks) {
        if (totals.spins !== maxSpins) throw Error('Incomplete simulation');
        const report = { version, seed, bet, params, blockSize, blocks, engineHash, streams, totals };
        mkdirSync('tools/game-math/reports', { recursive: true });
        writeFileSync('tools/game-math/reports/' + version + '.json', JSON.stringify(report, null, 2) + '\n');
        console.log(report);
      }
      next();
    });
    next();
  }
}
