import { describe, expect, it, vi } from 'vitest';
import {
  createInitialRocketsRecord,
  PerceivedGrowthRocketStore,
  ROCKET_TRIGGER_CONFIG,
  type RocketGrid,
} from '../triple-rocket/math';
import { Director, engineCharge } from './director';
import { BONUS_STRETCH } from './fusionTiming';

describe('To The Moon reward effects', () => {
  it('stretches the Fusion finale and restores the original clock for other wins', () => {
    const dir = new Director();
    dir.win('total', true, BONUS_STRETCH);
    expect(dir.stormAge(dir.storm + 1.2)).toBeCloseTo(1);
    dir.dismiss();
    expect(dir.awardStretch).toBe(1);
    for (const award of ['big', 'grand', 'total'] as const) {
      dir.win(award, true);
      expect(dir.stormAge(dir.storm + 1.2)).toBeCloseTo(1.2);
    }
  });
});

describe('NOVA ASCENT engine charge', () => {
  it('stays cold through level 1 and reaches maximum at 10, regardless of pity', () => {
    expect(engineCharge(0)).toBe(0);
    expect(engineCharge(1)).toBe(0);
    for (let i = 2; i <= 10; i++) {
      expect(engineCharge(i)).toBeGreaterThan(engineCharge(i - 1));
    }
    expect(engineCharge(10)).toBe(1);
    expect(engineCharge(ROCKET_TRIGGER_CONFIG.pityCeiling - 1)).toBe(1);
    expect(engineCharge(999)).toBe(1);
  });

  it('bursts once on crossing 10 and keeps surplus crystals in the store', () => {
    const dir = new Director();
    const store = new PerceivedGrowthRocketStore({ persist: false });
    const states = createInitialRocketsRecord();
    states.red = { ...states.red, streak: 9, stage: 2 };
    store.setRocketsForBet(10, states);
    dir.sync(states);
    const grid: RocketGrid = [
      ['ROCKET_RED', 'ROCKET_RED', 'A'],
      ['A', 'A', 'A'],
      ['J', 'J', 'J'],
      ['K', 'J', 'K'],
      ['A', 'A', 'A'],
    ];
    const round = store.processLandedRockets(10, grid, () => 0.9);
    dir.send(round.flyEvents, false);
    const arrival = dir.trails[0].start + dir.trails[0].duration;
    const charge = vi.fn();
    dir.collect(arrival, charge);
    dir.collect(arrival + 1, charge);
    expect(charge.mock.calls).toEqual([
      [1, true],
      [1, false],
    ]);
    dir.sync(round.rocketsSnapshot);
    expect(dir.ignition).toEqual([-100, arrival, -100]);
    expect(dir.engineLevels).toEqual([1, 10, 1]);
    expect(round.rocketsSnapshot.red.streak).toBe(11);
  });

  it.each([false, true])(
    'advances only the ship reached by each crystal, once per arrival (turbo %s)',
    (turbo) => {
      const dir = new Director();
      const store = new PerceivedGrowthRocketStore({ persist: false });
      const states = createInitialRocketsRecord();
      states.red.streak = 3;
      store.setRocketsForBet(10, states);
      dir.sync(store.getRocketsForBet(10));
      const grid: RocketGrid = [
        ['ROCKET_RED', 'ROCKET_PURPLE', 'ROCKET_RED'],
        ['A', 'A', 'A'],
        ['A', 'A', 'A'],
        ['A', 'A', 'A'],
        ['A', 'A', 'A'],
      ];
      const round = store.processLandedRockets(10, grid, () => 0.9);
      dir.send(round.flyEvents, turbo);
      const onHit = vi.fn();
      const arrival = dir.trails[0].start + dir.trails[0].duration;
      dir.collect(arrival - 0.001, onHit);
      expect(onHit).not.toHaveBeenCalled();
      dir.collect(arrival, onHit);
      expect(dir.thrust).toEqual([0, engineCharge(4), 0]);
      expect(dir.levels).toEqual([1, 2, 1]);
      dir.collect(arrival + 1, onHit);
      dir.collect(arrival + 2, onHit);
      expect(onHit.mock.calls).toEqual([
        [1, false],
        [0, false],
        [1, false],
      ]);
      expect(dir.thrust).toEqual([engineCharge(1), engineCharge(5), 0]);
      const before = dir.thrust.slice();
      dir.sync(round.rocketsSnapshot);
      expect(dir.thrust).toEqual(before);
    },
  );

  it('uses saved values on skip and preview exit, keeping a launched ship hot until bonus exit', () => {
    const dir = new Director();
    const states = createInitialRocketsRecord();
    states.green = { ...states.green, streak: 36, stage: 3 };
    const saved = structuredClone(states);
    dir.sync(states, [], 'compare');
    expect(dir.engineLevels).toEqual([1, 5, 10]);
    expect(dir.levels).toEqual([1, 2, 3]);
    dir.sync(states, [], true);
    expect(dir.thrust).toEqual([1, 1, 1]);
    dir.sync(states, ['purple']);
    expect(dir.thrust).toEqual([1, 0, engineCharge(36)]);
    dir.sync(states);
    expect(dir.thrust).toEqual([0, 0, engineCharge(36)]);
    expect(states).toEqual(saved);
  });
});
