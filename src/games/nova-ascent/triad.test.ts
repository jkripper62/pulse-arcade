import { describe, it, expect } from 'vitest';
import {
  BET_LEVELS,
  ROCKET_TO_TOKEN,
  ROCKET_IDS,
  createRocketMulberry32,
  createRocketRoundId,
  generateRocketBaseGrid,
  evaluateRocketPaylines,
  TripleRocketOutcomeProvider,
  PerceivedGrowthRocketStore,
  type RocketGrid,
} from '../triple-rocket/math';
import { NOVA_RULES } from './math';
import { createTriadRunner, initialVault, triadDefaults, validateTriad, type TriadFixture } from './triad';

function grid(mask = 0, win = false, wheels = false): RocketGrid {
  const result: RocketGrid = [
    ['K', 'K', 'K'],
    win ? ['K', 'K', 'K'] : ['A', 'A', 'A'],
    ['K', 'K', 'K'],
    ['J', 'J', 'J'],
    ['Q', 'Q', 'Q'],
  ];
  if (wheels) for (let i = 0; i < 3; i++) result[i][0] = 'WHEEL';
  for (let i = 0; i < 3; i++) if (mask & (1 << i)) result[4][i] = ROCKET_TO_TOKEN[ROCKET_IDS[i]];
  return result;
}

const sample = [
  [100, 200, 300, 400, 500, 600, 700, 800, 400],
  [100, 200, 300, 400, 500, 600, 700, 800, 3900],
  [100, 200, 300, 400, 500, 600, 700, 500, 200],
];
function trial(f: TriadFixture, claim = false) {
  return createTriadRunner(triadDefaults, 10, createRocketMulberry32(872), initialVault(f.counts)).play(
    'test',
    { fixture: f, claim },
  );
}
const blanks = (n: number) => Array.from({ length: n }, () => grid());

describe('NOVA three-reward preview · independent crystal rights', () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7])('resolves exactly the newly filled colors in mask %i', (mask) => {
    const r = trial({
      counts: [11, 11, 11],
      grids: [grid(mask, true), ...blanks(10)],
      mult: 8,
      boards: sample,
      free: 10,
    });
    const events = r.events;
    expect(events[0]).toMatchObject({
      kind: 'spin',
      ready: ROCKET_IDS.filter((_, i) => mask & (1 << i)),
      baseCents: 12000,
    });
    const order = events.flatMap((e) =>
      e.kind === 'prism' ? ['purple'] : e.kind === 'wheel' ? [e.color] : [],
    );
    expect(order).toEqual(ROCKET_IDS.filter((_, i) => mask & (1 << i)));
    expect(r.totals.totalCents).toBe((mask & 1 ? 96000 : 12000) + (mask & 2 ? 15000 : 0));
    expect(r.after.counts).toEqual(ROCKET_IDS.map((_, i) => (mask & (1 << i) ? 0 : 11)));
    expect(r.after.badges).toEqual(ROCKET_IDS.map((_, i) => mask !== 7 && !!(mask & (1 << i))));
    expect(events.at(-1)?.kind).toBe('total');
    expect(r.totals.hold).toBe(0);
  });

  it('preserves surplus and inactive progress without replaying old badges', () => {
    const first = grid(3);
    first[3][1] = 'ROCKET_PURPLE';
    const after = trial({ counts: [11, 11, 6], grids: [first], mult: 8 }).after;
    expect(after.counts).toEqual([0, 0, 6]);
    expect(after.reserve).toEqual([1, 0, 0]);
    expect(after.badges).toEqual([true, true, false]);
    expect(after.purple[0].mult).toBe(8);
    const next = createTriadRunner(triadDefaults, 10, createRocketMulberry32(13), after);
    const r = next.play('again', { fixture: { grids: [grid(1, true)] } });
    expect(r.totals.purple).toBe(0);
    expect(r.totals.purpleCents).toBe(84000);
    expect(r.after.reserve).toEqual([2, 0, 0]);
    expect(r.after.purple).toEqual([]);
    const end = grid();
    for (const c of [3, 4]) end[c].fill('ROCKET_GREEN');
    const last = next.play('final', { fixture: { grids: [end, ...blanks(10)], free: 10 } });
    expect(last.after).toMatchObject({
      badges: [false, false, false],
      counts: [2, 0, 0],
      reserve: [0, 0, 0],
    });
  });

  it.each([2, 25])('applies ×%i once for a single winning line or 25 winning lines', (mult) => {
    const single = grid(1);
    single[1][1] = 'K';
    single[0][0] = single[0][2] = single[2][0] = single[2][2] = 'J';
    const a = trial({ counts: [11, 0, 0], grids: [single], mult });
    expect(a.totals.lines).toBe(1);
    expect(a.totals.totalCents).toBe(480 * mult);
    const b = trial({ counts: [11, 0, 0], grids: [grid(1, true)], mult });
    expect(b.totals.lines).toBe(25);
    expect(b.totals.totalCents).toBe(12000 * mult);
  });

  it('uses queued multipliers in receipt order, only on positive line wins', () => {
    const vault = initialVault([11, 0, 0]);
    vault.purple.push({ id: 'first', mult: 3 });
    const runner = createTriadRunner(triadDefaults, 10, createRocketMulberry32(117), vault);
    const a = runner.play('a', { fixture: { grids: [grid(1, true)], mult: 25 } });
    expect(a.totals.totalCents).toBe(36000);
    expect(a.after.purple.map((p) => p.mult)).toEqual([25]);
    const b = runner.play('b', { fixture: { grids: [grid()] } });
    expect(b.after.purple).toEqual(a.after.purple);
    const c = runner.play('c', { fixture: { grids: [grid(0, true)] } });
    expect(c.totals.totalCents).toBe(300000);
    expect(c.after.purple).toHaveLength(0);
  });

  it.each([1, 2, 3])('generates %i boards under only one red spin', (n) => {
    const r = trial({ counts: [0, 11, 0], grids: [grid(2)], boards: sample.slice(0, n) });
    expect(r.events.filter((e) => e.kind === 'wheel')).toHaveLength(1);
    const rows = r.events.filter((e) => e.kind === 'board');
    expect(rows.map((e) => e.priorCents)).toEqual([0, 4000, 11500].slice(0, n));
    expect(r.totals.redCents).toBe([4000, 11500, 15000][n - 1]);
  });

  it.each(Array.from({ length: 11 }, (_, i) => i + 10))(
    'awards exactly %i free spins and delays the additional rights',
    (free) => {
      const grids = [grid(4), ...blanks(free)];
      grids[6] = grid(3);
      grids[8] = grid(0, true);
      const r = trial({ counts: [11, 11, 11], grids, free, mult: 8, boards: sample });
      expect(r.events[1]).toMatchObject({ kind: 'wheel', color: 'green', value: free });
      expect(r.events[7]).toMatchObject({
        kind: 'spin',
        ready: ['purple', 'red'],
        free: 6,
        earned: 8,
        baseCents: 0,
      });
      expect(r.events[9]).toMatchObject({ kind: 'spin', free: 8, mult: 8, baseCents: 12000 });
      expect(r.events[free + 2]).toMatchObject({
        kind: 'prism',
        free: 8,
        count: free,
        mult: 8,
        baseCents: 12000,
      });
      expect(r.events[free + 3]).toMatchObject({ kind: 'freeEnd', count: free, totalCents: 96000 });
      expect(r.events[free + 4]).toMatchObject({ kind: 'wheel', color: 'red', value: 3 });
      expect(r.totals).toMatchObject({
        freeSpins: free,
        baseCents: 0,
        greenCents: 12000,
        purpleCents: 84000,
        redCents: 15000,
        totalCents: 111000,
      });
    },
  );

  it('resolves all colors in order, with independent WHEEL awards last', () => {
    const grids = [grid(7, true), grid(0, true), grid(0, true), ...blanks(8)];
    const r = trial({ counts: [11, 11, 11], grids, free: 10, mult: 8, boards: sample, hold: true });
    expect(r.totals.totalCents - r.totals.holdCents).toBe(135000);
    expect(r.events.map((e) => e.kind).slice(0, 7)).toEqual([
      'spin',
      'prism',
      'wheel',
      'board',
      'board',
      'board',
      'wheel',
    ]);
    expect(r.events[17].kind).toBe('freeEnd');
    expect(r.events[18].kind).toBe('hold');
    const separate = trial({ counts: [0, 11, 0], grids: [grid(0, false, true)] });
    expect(separate.totals).toMatchObject({ hold: 1, red: 0 });
    expect(separate.after.counts).toEqual([0, 11, 0]);
    const pair = trial({ counts: [0, 11, 0], grids: [grid(2, false, true)] });
    expect(pair.totals).toMatchObject({ hold: 1, red: 1 });
    expect(pair.after.counts).toEqual([0, 0, 0]);
    expect(pair.after.badges).toEqual([false, true, false]);
  });

  it.each(['SINGLE_ROCKET', 'TRIPLE_POP'] as const)('keeps original %s payout, wheels and vault', (buy) => {
    const vault = initialVault([3, 12, 0]);
    vault.purple.push({ id: 'queued', mult: 11 });
    const expected = structuredClone(vault);
    const original = new TripleRocketOutcomeProvider(createRocketMulberry32(550));
    let h = original.buyPass(10, buy, new PerceivedGrowthRocketStore({ persist: false })).holdAndWinInit!;
    const s = createTriadRunner(triadDefaults, 10, createRocketMulberry32(550), vault).play('buy', { buy });
    expect(s.events[0]).toMatchObject({ kind: 'hold', state: h });
    while (h.active || h.pendingWheelSpins)
      h = h.pendingWheelSpins ? original.spinWheel(h).state : original.stepHoldRespin(h).state;
    expect(s.totals.holdCents).toBe(Math.round(1000 * h.totalBonusMult));
    expect(s.cost).toBe(buy === 'SINGLE_ROCKET' ? 800 : 2000);
    expect(s.after).toEqual(expected);
  });

  it('matches the original reel stream and per-line rounding at every stake', () => {
    for (const bet of BET_LEVELS) {
      for (let seed = 0; seed < 150; seed++) {
        const r = createTriadRunner(triadDefaults, bet, createRocketMulberry32(seed)).play('reels', {});
        const rng = createRocketMulberry32(seed);
        createRocketRoundId(rng);
        const expected = generateRocketBaseGrid(rng, NOVA_RULES.weights);
        const lines = evaluateRocketPaylines(expected, bet, NOVA_RULES.paytable);
        expect(r.events[0]).toMatchObject({ kind: 'spin', grid: expected, winLines: lines });
        expect(r.totals.baseCents).toEqual(
          lines.reduce((sum, line) => sum + Math.round(line.payout * 100), 0),
        );
      }
    }
  });

  it('matches the simulator across automatic replay of overflow claims, including accrued free crystals', () => {
    const player = createTriadRunner(triadDefaults, 10, createRocketMulberry32(20261230));
    const simulator = createTriadRunner(triadDefaults, 10, createRocketMulberry32(20261230));
    let paid = 0,
      claims = 0;
    for (let i = 0; i < 3000; i++) {
      let round = player.play('id-' + i, {});
      let total = round.totals.totalCents;
      while (round.after.counts.includes(12)) {
        claims++;
        round = player.play('claim-' + i + '-' + claims, { claim: true });
        total += round.totals.totalCents;
      }
      const sim = simulator.spin();
      expect(sim.totalCents).toBe(total);
      paid += sim.totalCents;
    }
    expect(paid).toBeGreaterThan(0);
    expect(claims).toBeGreaterThan(0);
    expect(player.vault).toEqual(simulator.vault);
  });

  it('locks the threshold and rejects invalid weights', () => {
    expect(() => validateTriad({ ...triadDefaults, threshold: 9 })).toThrow();
    expect(() => validateTriad({ ...triadDefaults, prism2: -1 })).toThrow();
    expect(() => validateTriad({ ...triadDefaults, boards1: 0, boards2: 0, boards3: 0 })).toThrow();
    expect(() => validateTriad({ ...triadDefaults, echo10: NaN })).toThrow();
    expect(() => validateTriad({ ...triadDefaults, bonusPct: 176 })).toThrow();
  });
});
