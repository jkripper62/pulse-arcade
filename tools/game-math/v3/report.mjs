// Generate the reference directly from the release engine. Purchases are independent studies.
import { deepStrictEqual } from 'node:assert/strict';
import { build } from 'esbuild';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
const load = createRequire(import.meta.url);
const cache = resolve('node_modules/.cache/pulse-math/fusion');
if (!isMainThread) {
  const engine = load(workerData);
  parentPort.on('message', ({ mode, seed, bet, spins, file }) => {
    let start = 0,
      counts = engine.emptyStats(),
      cursor;
    if (existsSync(file)) ({ start, counts, cursor } = JSON.parse(readFileSync(file, 'utf8')));
    while (start < spins) {
      const size = Math.min(100000, spins - start);
      const result = engine.productionBatch({ mode, bet, seed, spins: size, cursor });
      cursor = result.cursor;
      engine.mergeStats(counts, result.counts);
      start += size;
      writeFileSync(file + '.tmp', JSON.stringify({ start, counts, cursor }));
      renameSync(file + '.tmp', file);
      if (start % 1000000 === 0) parentPort.postMessage({ start });
    }
    parentPort.postMessage({ totals: engine.audit(counts), cursor });
  });
} else {
  const result = await build({
    entryPoints: ['tools/game-math/v3/production.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    write: false,
    metafile: true,
  });
  const hash = (b) => createHash('sha256').update(b).digest('hex');
  const engineHash = hash(result.outputFiles[0].contents);
  const sources = Object.fromEntries(
    Object.keys(result.metafile.inputs)
      .sort()
      .map((p) => [p, hash(readFileSync(p, 'utf8').replaceAll('\r\n', '\n'))]),
  );
  const revision = execFileSync('git', ['rev-parse', 'HEAD:src'], { encoding: 'utf8' }).trim();
  const enginePath = resolve(cache, engineHash + '.cjs');
  mkdirSync(cache, { recursive: true });
  writeFileSync(enginePath, result.outputFiles[0].contents);
  const { emptyStats, mergeStats, audit, blockSeed, blockSize } = load(enginePath);
  const modes = ['base', 'SINGLE_ROCKET', 'TRIPLE_POP'];
  const seed = 20261230,
    bet = 10,
    studies = {},
    queue = [];
  for (const mode of modes) {
    const spins = mode === 'base' ? blockSize : 100000;
    const root = mode === 'base' ? seed : mode === 'SINGLE_ROCKET' ? 328490127 : 613904259;
    studies[mode] = { seed: root, blockSize: spins, streams: [] };
    for (let i = 0; i < 10; i++) {
      const s = blockSeed(root, i);
      queue.push({
        i,
        mode,
        bet,
        seed: s,
        spins,
        file: resolve(cache, [engineHash, bet, mode, s, spins].join('-') + '.json'),
      });
    }
  }
  const started = Date.now();
  let done = 0;
  console.log('Engine', engineHash, 'source', revision);
  const run = async () => {
    const worker = new Worker(new URL(import.meta.url), { workerData: enginePath, env: {} });
    try {
      while (queue.length) {
        const input = queue.shift();
        const { totals, cursor } = await new Promise((ok, fail) => {
          const recv = (msg) => {
            if (msg.start) {
              console.log(input.mode, input.i, msg.start, Math.round((Date.now() - started) / 1000) + 's');
              return;
            }
            worker.off('message', recv);
            worker.off('error', fail);
            ok(msg);
          };
          worker.once('error', fail);
          worker.on('message', recv);
          worker.postMessage(input);
        });
        const study = studies[input.mode];
        study.streams[input.i] = {
          seed: input.seed,
          spins: totals.spins,
          draws: cursor.draws,
          counts: cursor.vault.counts,
          totalCents: totals.totalCents,
          totals,
        };
        console.log('Done', ++done, '/30', input.mode, input.i);
      }
    } finally {
      await worker.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(10, Math.max(1, availableParallelism() - 2)) }, run));
  for (const [mode, s] of Object.entries(studies)) {
    s.totals = audit(s.streams.reduce((out, r) => mergeStats(out, r.totals), emptyStats()));
    if (s.totals.spins !== 10 * s.blockSize) throw Error('Incomplete report');
    console.log(mode, s.totals.spins, (s.totals.totalCents / s.totals.costCents) * 100);
  }
  const path = 'tools/game-math/reports/v3.json';
  if (process.argv.includes('--verify')) {
    const release = JSON.parse(readFileSync(path, 'utf8'));
    deepStrictEqual({ bet, studies }, { bet: release.bet, studies: release.studies });
    console.log('Exact match for every release stream, draw, closing vault and payout');
  } else {
    writeFileSync(path, JSON.stringify({ engineHash, revision, sources, bet, studies }, null, 2) + '\n');
  }
}
