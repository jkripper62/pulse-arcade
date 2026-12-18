import { describe, expect, it } from 'vitest';
import { fusionDefaults, playFusion } from '../../../src/games/nova-ascent/fusion';
import { createRocketMulberry32 } from '../../../src/games/triple-rocket/math';
import report from '../reports/v3.json';
import { blockSeed, productionBatch } from './production';
import { audit, emptyStats, mergeStats, observe } from './meter';
import { createFusion, runFusion } from './service';
import { defaults, groups, toRules, validate, type Experiment } from './settings';

const input: Experiment = { mode: 'base', bet: 10, spins: 10000, seed: 20261230, params: { ...defaults } };
function store() {
  const rows = new Map<string, string>();
  return {
    load: () =>
      createFusion({
        engineHash: 'test',
        schedule: () => {},
        run: async (b) => runFusion(b),
        read: (k) => (rows.has(k) ? JSON.parse(rows.get(k)!) : undefined),
        save: (k, data) => {
          rows.set(k, JSON.stringify(data));
        },
      }),
  };
}
describe('NOVA ASCENT · private Fusion V3 simulator', () => {
  it('audits the three studies, independent costs and the untouched 8eab7ad source tree', () => {
    expect(report.revision).toBe('9c5e665fe844a7ac2e803a9cf2436bef822e11e4');
    for (const [mode, study] of Object.entries(report.studies)) {
      const sum = emptyStats();
      expect(study.streams).toHaveLength(10);
      study.streams.forEach((stream, index) => {
        expect(stream.seed).toBe(blockSeed(study.seed, index));
        expect(stream.draws).toBeLessThanOrEqual(Math.floor(2 ** 32 / 10));
        expect(stream.totals.spins).toBe(study.blockSize);
        mergeStats(sum, audit(stream.totals));
      });
      expect(audit(sum)).toEqual(study.totals);
      expect(sum.spins).toBe(mode === 'base' ? 1e8 : 1e6);
      expect(sum.costCents).toBe(sum.spins * 1000 * (mode === 'base' ? 1 : defaults[mode + 'Cost']));
    }
    expect(report.studies.base.totals).toMatchObject({
      entries: 2167106,
      totalCents: 208874368020,
      above: 19357097,
      combo: 22703771,
      full: 482,
    });
  });
  it.each([
    ['base', 4232700, 21400, 30, 194, [16, 20, 5]],
    ['SINGLE_ROCKET', 134489000, 168387, 1000, 477, [0, 0, 0]],
    ['TRIPLE_POP', 965967000, 477822, 1000, 979, [0, 0, 0]],
  ] as const)(
    'reproduces the first 1000 %s outcomes of the frozen pre-edit engine',
    (mode, totalCents, draws, entries, above, counts) => {
      const seed = report.studies[mode].seed;
      const options = { ...input, seed, spins: 1000, mode };
      const direct = productionBatch(options);
      expect(direct.counts).toMatchObject({ totalCents, draws, entries, above });
      expect(direct.cursor.vault.counts).toEqual(counts);
      const rules = toRules(defaults);
      expect(productionBatch(options, (b, v, r, buy) => playFusion(b, v, r, buy, undefined, rules))).toEqual(
        direct,
      );
    },
  );
  it('retains every default and rejects invalid or injected settings', () => {
    expect(toRules(defaults)).toEqual(fusionDefaults);
    expect(groups.map((g) => g.section).filter((x, i, a) => a.indexOf(x) === i)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(groups.flatMap((g) => g.rows.flatMap((r) => r.fields))).toHaveLength(Object.keys(defaults).length);
    expect(JSON.stringify(input).length).toBeLessThan(16384);
    expect(validate({ ...input, spins: 100_000_000 })).toEqual({ ...input, spins: 100_000_000 });
    for (const patch of [
      { spark: 101 },
      { turns: 0 },
      { echo: 2.5 },
      { TRIPLE_POPSeeds: 2 },
      { cap: 1 },
      { spark: null },
      { board0: 0, board1: 0, board2: 0 },
      { WHEEL: 1 },
      { boost0: 0, boost1: 0, boost2: 0 },
      { grand: Infinity },
    ])
      expect(() => validate({ ...input, params: { ...defaults, ...patch } })).toThrow();
    for (const patch of [
      { cursor: {} },
      { current: {} },
      { mode: 'mystery' },
      { bet: 4 },
      { spins: 500 },
      { seed: 2 ** 32 },
      { mode: 'SINGLE_ROCKET', spins: 1e8 },
    ])
      expect(() => validate({ ...input, ...patch })).toThrow();
  });
  it('controls line awards via actual reel draws, not forced hits or a wallet', () => {
    const params: Experiment['params'] = { ...defaults, pay5_A: 50 };
    for (const key of Object.keys(params))
      if (key.startsWith('reel')) params[key] = key.endsWith('_A') ? 1 : 0;
    const pair = runFusion({ ...validate({ ...input, params }), spins: 12 });
    expect(pair.trial).toMatchObject({
      combo: 12,
      fourPlus: 12,
      paid: 12,
      above: 12,
      entries: 0,
      lineCounts: [0, 0, 300],
      baseCents: 600000,
    });
    expect(pair.current).toEqual(productionBatch({ ...input, spins: 12 }).counts);
  });
  it('independently rolls the landing level, awards red boards, green turns and only eligible previous cash', () => {
    const rng = createRocketMulberry32(11);
    const params: Experiment['params'] = {
      ...defaults,
      red1: 100,
      green1: 100,
      purple10: 100,
      board0: 0,
      board1: 1,
      board2: 0,
      echo: 2,
      land: 0,
      spark: 100,
      secondary: 100,
      targets: 1,
      boost0: 0,
      boost1: 0,
      boost2: 1,
    };
    for (const key of Object.keys(params))
      if (key.startsWith('weight')) params[key] = key === 'weight0' ? 1 : 0;
    const round = playFusion(10, { counts: [9, 0, 0], purple: [] }, rng, undefined, undefined, {
      ...toRules(params),
      weights: fusionDefaults.weights.map((column, i) =>
        Object.fromEntries(
          Object.keys(column).map((s) => [
            s,
            s === ['ROCKET_PURPLE', 'ROCKET_RED', 'ROCKET_GREEN', 'J', 'K'][i] ? 1 : 0,
          ]),
        ),
      ) as unknown as typeof fusionDefaults.weights,
    });
    expect(round.after.counts).toEqual([0, 0, 0]);
    expect(round.active).toEqual(['purple', 'red', 'green']);
    expect(round.frames).toHaveLength(3);
    expect(round.frames[0]).toHaveLength(2);
    const out = emptyStats();
    observe(out, round, 1000);
    expect(audit(out)).toMatchObject({
      boards: 2,
      turns: 4,
      boosted: 4,
      boostCounts: [0, 0, 4],
      echoRefills: 0,
    });
  });
  it('prices purchases independently, honors all full boards and never treats an initial lock as a respin', () => {
    const params: Experiment['params'] = {
      ...defaults,
      SINGLE_ROCKETCost: 150,
      SINGLE_ROCKETBoards: 3,
      SINGLE_ROCKETSeeds: 15,
      SINGLE_ROCKETShips: 2,
      grand: 2500,
    };
    const pair = runFusion({ ...validate({ ...input, mode: 'SINGLE_ROCKET', params }), spins: 5 });
    expect(pair.current.costCents).toBe(400000);
    expect(pair.trial).toMatchObject({
      costCents: 750000,
      turns: 0,
      entries: 5,
      full: 15,
      grandCounts: [0, 0, 0, 5],
      grandCents: 37500000,
      baseCents: 0,
    });
    expect(pair.trial.masks[3] + pair.trial.masks[5] + pair.trial.masks[6]).toBe(5);
  });
  it('preserves both RNG cursors and vaults after pause, restart and resume with modified settings', async () => {
    const db = store();
    const svc = db.load();
    const args = { ...input, spins: 100_000, params: { ...defaults, spark: 0 } };
    const { job } = await svc.api('/api/fusion/start', 'POST', args);
    const id = job!.id;
    await svc.tick();
    const paused = await svc.api('/api/fusion/pause', 'POST', { id });
    expect(paused.job?.current.spins).toBe(50000);
    expect(paused.job?.cursor).toBeUndefined();
    await svc.tick();
    await expect(svc.api('/api/fusion/start', 'POST', args)).rejects.toMatchObject({ status: 409 });
    await expect(svc.api('/api/fusion/resume', 'POST', { id: 'stale' })).rejects.toMatchObject({
      status: 409,
    });
    const next = db.load();
    await next.api('/api/fusion/resume', 'POST', { id });
    await next.tick();
    const done = await next.api('/api/fusion', 'GET');
    expect(done.job?.status).toBe('finished');
    const uninterrupted = runFusion(args);
    for (const side of ['current', 'trial'] as const) {
      const expected = uninterrupted[side];
      const actual = done.history[0][side];
      expect(actual.sumSquaredX / args.spins).toBeCloseTo(expected.sumSquaredX / args.spins, 8);
      expect({ ...actual, sumSquaredX: 0 }).toEqual({ ...expected, sumSquaredX: 0 });
    }
    await expect(next.api('/api/fusion/publish', 'POST', { id })).rejects.toMatchObject({ status: 404 });
  }, 60000);
  it('discards an in-flight result after cancellation', async () => {
    const svc = store().load();
    const { job } = await svc.api('/api/fusion/start', 'POST', input);
    const tick = svc.tick();
    await svc.api('/api/fusion/cancel', 'POST', { id: job!.id });
    await tick;
    const ended = await svc.api('/api/fusion', 'GET');
    expect(ended.job).toMatchObject({ status: 'cancelled', current: { spins: 0 }, trial: { spins: 0 } });
    expect(ended.history).toEqual([]);
  });
});
