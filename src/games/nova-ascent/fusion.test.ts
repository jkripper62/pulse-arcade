import { describe, expect, it } from 'vitest';
import {
  ROCKET_ALL_SYMBOLS,
  ROCKET_IDS,
  ROCKET_TO_TOKEN,
  evaluateRocketPaylines,
  type RocketGrid,
  type RocketId,
} from '../triple-rocket/math';
import { crystalChance, fusionWeights, playFusion, type FusionVault } from './fusion';
import { NOVA_RULES } from './math';

const empty: FusionVault = { counts: [0, 0, 0], purple: [] };
const queue: FusionVault = {
  counts: [136, 10, 99],
  purple: [
    { id: 'old-1', mult: 8 },
    { id: 'old-2', mult: 3 },
  ],
};
const miss = 0.9;
const repeat = (n: number, v = miss) => Array<number>(n).fill(v);
function sequence(...values: number[]) {
  let index = 0;
  return () => values[index++] ?? miss;
}

// Choose specific stops in the actual weighted generator, so the normal
// charge path is tested without forcing a feature or using random samples.
function spins(grid: RocketGrid, ...values: number[]) {
  const stops = grid.flatMap((column, col) =>
    column.map((symbol) => {
      const reel = fusionWeights[col];
      const lower = ROCKET_ALL_SYMBOLS.slice(0, ROCKET_ALL_SYMBOLS.indexOf(symbol)).reduce(
        (sum, id) => sum + reel[id],
        0,
      );
      return (lower + reel[symbol] / 2) / 180;
    }),
  );
  return sequence(...stops, ...values);
}

function blank(): RocketGrid {
  return [
    ['A', 'Q', 'A'],
    ['K', 'J', 'K'],
    ['Q', 'K', 'A'],
    ['A', 'J', 'K'],
    ['J', 'K', 'A'],
  ];
}

describe('Fusion base game', () => {
  it('retains each color and reel total without WHEEL or changes to the old rules', () => {
    for (const [i, row] of fusionWeights.entries()) {
      const original = NOVA_RULES.weights[i];
      expect(Object.values(row).reduce((n, weight) => n + weight, 0)).toBeCloseTo(180);
      expect(row.WHEEL).toBe(0);
      expect(original.WHEEL).toBe(i < 4 ? 1 : 0);
      for (const token of Object.values(ROCKET_TO_TOKEN)) expect(row[token]).toBe(original[token]);
      expect(row.K / row.WILD).toBeCloseTo(original.K / original.WILD);
    }
  });

  it('charges each crystal in order, caps the chance at 3% and has no guaranteed entry', () => {
    expect(crystalChance(1)).toBe(0.01);
    expect(crystalChance(5)).toBeCloseTo((1 + 8 / 9) / 100);
    expect(crystalChance(10)).toBe(0.03);
    expect(crystalChance(137)).toBe(0.03);
    const grid = blank();
    grid[0][2] = grid[1][0] = 'ROCKET_PURPLE';
    const noBonus = playFusion(1, queue, spins(grid, 0.03, 0.031, 0, 0));
    expect(noBonus.after.counts).toEqual([138, 10, 99]);
    expect(noBonus.frames).toEqual([]);
    expect(noBonus.values[10]).toBe(100);
    expect(noBonus.totalCents).toBe(0);
    expect(noBonus.after.purple).toEqual(queue.purple);
    // At 1.1%, the first crystal misses and the second one launches.
    const bonus = playFusion(1, empty, spins(grid, 0.011, 0.011, 0, 0));
    expect(bonus.flyEvents.map((f) => f.triggeredPop)).toEqual([false, true]);
    expect(bonus.active).toEqual(['purple']);
    expect(bonus.after.counts).toEqual([0, 0, 0]);
  });

  it('launches once per color, never co-pops and seeds even untriggered colors', () => {
    const grid = blank();
    grid[0][0] = grid[1][1] = 'ROCKET_GREEN';
    grid[2][1] = 'ROCKET_RED';
    grid[4][2] = 'ROCKET_PURPLE';
    const out = playFusion(10, queue, spins(grid, 0.029, 0.03, 0.07, 0, 0, 0.96, 0.99999));
    expect(out.flyEvents.map((f) => f.triggeredPop)).toEqual([true, false, false, false]);
    expect(out.active).toEqual(['green']);
    expect(out.after.counts).toEqual([137, 11, 0]);
    expect(queue.counts).toEqual([136, 10, 99]);
    expect(out.frames[0][0].newCells).toEqual([0, 6, 7, 14]);
    expect(out.frames[0][0].cells.map((coin) => coin?.cents ?? 0)).toEqual(out.values);
    expect(out.values[7]).toBe(20000);
    expect(out.values[14]).toBe(1000000);
    expect(out.frames.map(([board]) => board.left)).toEqual([4, 3, 2, 1, 0]);
  });

  it('uses only the oldest saved PRISM on a positive line win, never on the coin payout', () => {
    const grid = blank();
    grid[1][0] = grid[2][0] = 'A';
    grid[4][2] = 'ROCKET_GREEN';
    const out = playFusion(1, queue, spins(grid, 0, 0));
    expect(out.winLines).toEqual(evaluateRocketPaylines(grid, 1, NOVA_RULES.paytable));
    const lineCents = out.winLines.reduce((sum, line) => sum + Math.round(line.payout * 100), 0);
    expect(lineCents).toBeGreaterThan(0);
    expect(out.mult).toBe(8);
    expect(out.baseCents).toBe(lineCents * 8);
    expect(out.totalCents).toBe(lineCents * 8 + 100);
    expect(out.after.purple).toEqual([queue.purple[1]]);
    expect(queue.purple).toHaveLength(2);
  });

  it('rejects malformed requests before drawing', () => {
    const never = () => {
      throw new Error('unexpected draw');
    };
    expect(() => playFusion(3, empty, never)).toThrow(RangeError);
    expect(() => playFusion(10, { counts: [1, -1, 5], purple: [] }, never)).toThrow(RangeError);
    expect(() => playFusion(10, empty, never, 'SINGLE_ROCKET', { active: [] })).toThrow(RangeError);
  });
});

describe('Fusion boards and Buy Pass', () => {
  const powers: RocketId[][] = [
    ['purple'],
    ['red'],
    ['green'],
    ['purple', 'red'],
    ['purple', 'green'],
    ['red', 'green'],
    ['purple', 'red', 'green'],
  ];
  it.each(powers.map((active) => ({ active })))('plays $active as one shared feature', ({ active }) => {
    const grid = blank();
    active.forEach((id, i) => (grid[i][1] = ROCKET_TO_TOKEN[id]));
    const out = playFusion(5, empty, spins(grid, ...repeat(active.length * 2, 0), 0.5));
    const turns = active.includes('green') ? 4 : 3;
    const count = active.includes('red') ? 2 : 1;
    expect(out.active).toEqual(active);
    expect(out.frames).toHaveLength(1 + turns);
    expect(out.frames[0]).toHaveLength(count);
    for (const board of out.frames[0]) expect(board.left).toBe(turns);
    expect(out.frames.at(-1)!.every((board) => board.left === 0)).toBe(true);
    expect(out.totalCents).toBe(active.length * 500 * count);
  });

  it.each([
    [0.1999, 1],
    [0.2, 2],
    [0.6999, 2],
    [0.7, 3],
  ])('draws one red board count per bonus at %d', (roll, expected) => {
    const out = playFusion(2, queue, sequence(0.5, 0, roll), 'SINGLE_ROCKET');
    expect(out.active).toEqual(['red']);
    expect(out.frames[0]).toHaveLength(expected);
    expect(out.frames[0].every((board) => board.newCells.length === 1)).toBe(true);
    expect(out.totalCents).toBe(expected * 200);
    expect(out.after).toEqual(queue);
  });

  it.each([
    [0, 'purple'],
    [1 / 3, 'red'],
    [2 / 3, 'green'],
  ] as const)('starts the 80× pass with one crystal at %d', (roll, id) => {
    const out = playFusion(10, queue, sequence(roll, 0), 'SINGLE_ROCKET');
    expect(out.active).toEqual([id]);
    expect(out.grid[2][1]).toBe(ROCKET_TO_TOKEN[id]);
    expect(out.frames[0][0].newCells).toEqual([7]);
    expect(out.winLines).toEqual([]);
    expect(out.after).toEqual(queue);
  });

  it('copies exact 200× seeds, pays two GRANDs once, and stops only the full boards', () => {
    // A and C fill, B locks nine more including three misses at the end.
    const out = playFusion(
      10,
      queue,
      sequence(
        0,
        0,
        0,
        ...repeat(24, 0),
        miss,
        ...repeat(18, 0),
        miss,
        miss,
        miss,
        miss,
        ...repeat(24, 0),
        miss,
      ),
      'TRIPLE_POP',
    );
    expect(out.after).toEqual(queue);
    expect(out.active).toEqual(ROCKET_IDS);
    expect(out.frames[0]).toHaveLength(3);
    const [a, b, c] = out.frames[0];
    expect(a.newCells).toEqual([5, 7, 9]);
    expect(a).toEqual(b);
    expect(b).toEqual(c);
    expect(a.cells[5]).not.toBe(b.cells[5]);
    expect(a.cells.map((coin) => coin?.cents ?? 0)).toEqual(out.values);
    expect(out.frames[1].map((board) => board.left)).toEqual([0, 4, 0]);
    expect(out.frames[2][0].newCells).toEqual([]);
    expect(out.frames[2][2].boosts).toEqual([]);
    expect(out.frames[5].map((board) => board.grand)).toEqual([true, false, true]);
    expect(out.totalCents).toBe((2 * 5000 + 15 + 12 + 15) * 1000);
  });

  it('resets only the board receiving a new coin even when the other board ends first', () => {
    const out = playFusion(
      1,
      empty,
      sequence(0, 0, 0.5, 0, 0, ...repeat(12 + 13), ...repeat(12), 0, 0, ...repeat(12)),
      undefined,
      { active: ['red', 'green'], boards: 2 },
    );
    expect(out.frames.map((frame) => frame.map((b) => b.left))).toEqual([
      [4, 4],
      [4, 3],
      [3, 4],
      [2, 3],
      [1, 2],
      [0, 1],
      [0, 0],
    ]);
    expect(out.totalCents).toBe(600);
  });

  it('awards all full boards on entry without a respin or a duplicate payout', () => {
    const grid = blank().map((column) => column.map(() => 'ROCKET_RED' as const));
    const out = playFusion(100, empty, spins(grid, 0, ...repeat(15, 0), 0.85));
    expect(out.frames).toHaveLength(1);
    expect(out.frames[0].every((b) => b.grand && b.left === 0)).toBe(true);
    expect(out.totalCents).toBe(3 * (5000 + 15) * 10000);
  });

  it('rehearses the triple full-board reveal with distinct snapshots', () => {
    const out = playFusion(1, empty, sequence(), undefined, {
      active: [...ROCKET_IDS],
      boards: 3,
      grand: true,
    });
    expect(out.frames.map(([board]) => board.cells.filter(Boolean).length)).toEqual([3, 14, 15]);
    expect(out.frames[2].every((b) => b.grand)).toBe(true);
  });
});

describe('Fusion PRISM', () => {
  it('can repeat and hit multiple coins even on the last miss, without resetting respins', () => {
    const out = playFusion(
      1,
      empty,
      sequence(
        0,
        0,
        ...repeat(13),
        0,
        0,
        0,
        0,
        0.4,
        ...repeat(13),
        0,
        0,
        0.9,
        miss,
        ...repeat(13),
        miss,
        ...repeat(13),
        0,
        0,
        0.9,
        miss,
      ),
      undefined,
      { active: ['purple', 'green'] },
    );
    const [initial, first, second, , final] = out.frames.map(([board]) => board);
    expect(initial.totalCents).toBe(200);
    expect(first.boosts).toEqual([
      { index: 5, mult: 2 },
      { index: 9, mult: 3 },
    ]);
    expect(first.left).toBe(3);
    expect(second.cells[5]?.cents).toBe(800);
    expect(final.boosts).toEqual([{ index: 5, mult: 4 }]);
    expect(final.left).toBe(0);
    expect(out.totalCents).toBe(3500);
  });

  it('caps each cash coin at 500× and excludes all jackpot tiers', () => {
    const grid = blank();
    grid[0][0] = grid[1][0] = grid[2][0] = grid[3][0] = 'ROCKET_PURPLE';
    const shoot = [...repeat(11), 0, 0, 0.9];
    const out = playFusion(
      10,
      empty,
      spins(grid, 0, 0.9589, 0.96, 0.997, 0.99999, ...shoot, ...shoot, ...shoot),
    );
    const board = out.frames.at(-1)![0];
    expect(board.cells.slice(0, 4)).toEqual([
      { kind: 'cash', cents: 500000 },
      { kind: 'mini', cents: 20000 },
      { kind: 'minor', cents: 100000 },
      { kind: 'major', cents: 1000000 },
    ]);
    expect(out.totalCents).toBe(1620000);
  });
});
