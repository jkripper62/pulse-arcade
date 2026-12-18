import { describe, expect, it } from 'vitest';
import {
  boardPrize,
  cometPosition,
  orbitOptions,
  prize,
  wheelMotion,
  wheelProgress,
  wheelTick,
} from './orbit';

describe('NOVA reward presentation', () => {
  it('puts each confirmed award under the nose, never at an edge', () => {
    expect(orbitOptions.red).toEqual([1, 2, 3]);
    expect(orbitOptions.green).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    for (const color of ['red', 'green'] as const) {
      const values = orbitOptions[color];
      for (const [index, value] of values.entries()) {
        const { target, step } = wheelMotion(color, value);
        const pointer = (target + step * index) / 360;
        expect(pointer).toBeCloseTo(Math.round(pointer), 10);
        const tick = wheelTick(target, step);
        expect(values[(values.length - (tick % values.length)) % values.length]).toBe(value);
        expect(wheelTick(target + 0.49 * step, step)).toBe(tick);
        expect(wheelTick(target - 0.49 * step, step)).toBe(tick);
        expect(wheelTick(target + 0.51 * step, step)).toBe(tick + 1);
      }
    }
    expect(() => wheelMotion('green', 9)).toThrow();
    expect(() => wheelMotion('red', 4)).toThrow();
  });

  it('progresses without a bounce and ticks once per crossing at 30 fps', () => {
    expect(wheelProgress(-0.1)).toBe(0);
    expect(wheelProgress(1.1)).toBe(1);
    for (const color of ['red', 'green'] as const) {
      const { step, target } = wheelMotion(color, orbitOptions[color][0]);
      let previous = 0;
      for (let i = 1; i <= 99; i++) {
        const angle = wheelProgress(i / 99) * target;
        expect(angle).toBeGreaterThan(previous);
        expect(wheelTick(angle, step) - wheelTick(previous, step)).toBeLessThanOrEqual(1);
        previous = angle;
      }
      expect(previous).toBe(target);
    }
  });

  it('counts opened cells in cents once each, including restored cells and arbitrary order', () => {
    const values = [2000, 1190, 5, 350, 5, 200, 50, 100, 100];
    expect(boardPrize(values, [0, 5, 5, 0])).toBe(2200);
    const first = boardPrize(values, [8, 3, 2, 0, 1, 6, 5, 7, 4]);
    expect(prize(first)).toBe('40.00');
    expect(prize(first + 7500 + 3500)).toBe('150.00');
    expect(prize(123456)).toBe('1,234.56');
  });

  it('takes off and lands on measured anchors even after a resize', () => {
    const start = { x: 55, y: 80 },
      end = { x: 300, y: 550 },
      bend = { x: -120, y: 60 };
    expect(cometPosition(start, end, bend, 0)).toEqual(start);
    expect(cometPosition(start, end, bend, 0.5)).toEqual({ x: 57.5, y: 375 });
    const moved = { x: 951, y: 630 };
    expect(cometPosition(start, moved, bend, 1)).toEqual(moved);
  });
});
