import { describe, expect, it } from 'vitest';
import { createNovaRules, resolveNovaCoinTable } from '../../src/games/nova-ascent/tuning';
import { BASE_HOLD_COIN_TABLE, ROCKET_BASE_WEIGHTS } from '../../src/games/triple-rocket/math';
import { novaDefaults, novaFields, simulateNova, simulateNovaBatches, validateNova } from './nova';
import { games } from './registry';

describe('NOVA ASCENT demo simulator', () => {
  it('reproduces the original 71e58cb engine including persistent progress, respins and wheels', () => {
    expect(simulateNova(novaDefaults, 4096, 20261230, 10)).toEqual({
      spins: 4096,
      seed: 20261230,
      bet: 10,
      paid: 1580,
      aboveBet: 708,
      combo: 848,
      fourPlus: 205,
      fiveBet: 90,
      entries: 71,
      basePayout: 18632.8,
      bonusPayout: 37415,
      maxWin: 2013.6,
      histogram: [2516, 866, 401, 223, 28, 62],
    });
  });

  it('preserves full rounds and crystal progression across batch boundaries', () => {
    const nova = games.get('nova-ascent')!;
    // At default odds this seed opens Hold & Win on spin one. Low trigger
    // odds let same-color misses reach the late probability ramp.
    const lowTrigger = { ...novaDefaults, crystalPct: 0.1, threePayPct: 83, bonusPct: 175 };
    for (const params of [novaDefaults, lowTrigger]) {
      const spins = 2048;
      const expected = nova.simulate(params, spins, 42003, 5);
      for (const size of [1, 127, 512, spins, spins + 1]) {
        const run = nova.batches(params, spins, 42003, 5, size);
        const batches = Math.ceil(spins / size);
        for (let i = 1; i < batches; i++) {
          if (run.next().done) throw new Error('Simulation ended early');
        }
        expect(run.next()).toEqual({ done: true, value: expected });
      }
    }
  });

  it('distinguishes a tie from a profit and counts a full bonus once', () => {
    expect(simulateNova(novaDefaults, 1, 172, 10)).toMatchObject({
      paid: 1,
      aboveBet: 0,
      maxWin: 10,
      histogram: [0, 0, 1, 0, 0, 0],
    });
    expect(simulateNova(novaDefaults, 1, 42003, 10)).toMatchObject({
      entries: 1,
      basePayout: 9.2,
      bonusPayout: 1560,
      maxWin: 1569.2,
      histogram: [0, 0, 0, 0, 0, 1],
    });
  });

  it('changes each intended statistic for a fixed stream without changing the reference', () => {
    const metric = {
      rankPct: 'paid',
      wildPct: 'combo',
      threePayPct: 'aboveBet',
      crystalPct: 'entries',
      longPayPct: 'basePayout',
      bonusPct: 'bonusPayout',
    } as const;
    const run = (params: unknown) => simulateNova(params, 1024, 20261230, 10);
    const baseline = run(novaDefaults);
    for (const { key, min, max } of novaFields) {
      const low = run({ ...novaDefaults, [key]: min });
      const high = run({ ...novaDefaults, [key]: max });
      expect(high[metric[key]]).toBeGreaterThan(low[metric[key]]);
    }
    expect(run(novaDefaults)).toEqual(baseline);
  });

  it('preserves positive weights, feature odds, jackpot weights and payout order at the limits', () => {
    const rules = createNovaRules({
      rankPct: 115,
      wildPct: 250,
      threePayPct: 130,
      crystalPct: 2.21,
      longPayPct: 85,
      bonusPct: 175,
    });
    expect(rules.baseTriggerProb).toBe(0.0221);
    for (const [index, reel] of rules.weights.entries()) {
      expect(Object.values(reel).reduce((sum, value) => sum + value, 0)).toBeCloseTo(180, 10);
      for (const id of ['ROCKET_PURPLE', 'ROCKET_RED', 'ROCKET_GREEN', 'WHEEL'] as const)
        expect(reel[id]).toBe(ROCKET_BASE_WEIGHTS[index][id]);
      expect(Object.values(reel).every((value) => value >= 0)).toBe(true);
    }
    for (const row of Object.values(rules.paytable)) {
      if (!row[3]) continue;
      expect(row[4]).toBeGreaterThan(row[3]);
      expect(row[5]).toBeGreaterThan(row[4]);
    }
    const coins = rules.coinTable.entries;
    expect(coins.every((coin) => coin.weight > 0)).toBe(true);
    expect(coins.reduce((sum, coin) => sum + coin.weight, 0)).toBeCloseTo(1000, 10);
    expect(coins.filter((c) => c.kind !== 'cash')).toEqual(
      BASE_HOLD_COIN_TABLE.filter((c) => c.kind !== 'cash'),
    );
    expect(resolveNovaCoinTable(rules.coinTable.id)).toEqual(rules.coinTable);
    expect(resolveNovaCoinTable('nova-base-v2-176')).toBeUndefined();
    expect(resolveNovaCoinTable('other-game')).toBeUndefined();
  });

  it('rejects missing, extra, non-numeric, out-of-range and off-step inputs', () => {
    for (const input of [null, [], {}, { ...novaDefaults, player: 'test' }])
      expect(() => validateNova(input)).toThrow();
    for (const { key, min, max, step } of novaFields) {
      for (const value of [
        undefined,
        null,
        String(min),
        false,
        NaN,
        Infinity,
        min - step,
        max + step,
        min + step / 2,
      ])
        expect(() => validateNova({ ...novaDefaults, [key]: value })).toThrow();
    }
    expect(() => simulateNova(novaDefaults, 0, 1, 10)).toThrow();
    expect(() => simulateNova(novaDefaults, Infinity, 1, 10)).toThrow();
    expect(() => simulateNova(novaDefaults, 1, 0x1_0000_0000, 10)).toThrow();
    expect(() => simulateNova(novaDefaults, 1, 1, 3)).toThrow();
    for (const size of [0, -1, 1.5, Infinity, NaN]) {
      expect(() => simulateNovaBatches(novaDefaults, 1, 1, 10, size).next()).toThrow('Invalid batch size');
    }
  });
});
