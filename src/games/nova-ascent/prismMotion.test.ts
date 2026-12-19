import { BONUS_TIME, introMs, respinMs } from './fusionTiming';
import { Euler, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { FusionBoard, FusionFrame } from './fusion';
import { arrivalPose, dockPose } from './formation';
import { echoPass, prismPass, prismPose, startFlyby, type Flyby } from './prismMotion';

function board(...boosts: FusionBoard['boosts']): FusionBoard {
  const cells: FusionBoard['cells'] = Array(15).fill(null);
  cells[7] = { kind: 'cash', cents: 100 };
  for (const { index, mult } of boosts) cells[index] = { kind: 'cash', cents: 100 * mult };
  return {
    cells,
    boosts,
    newCells: [7],
    left: 3,
    grand: false,
    totalCents: cells.reduce((sum, coin) => sum + (coin?.cents ?? 0), 0),
  };
}

// An unsorted pair, a board with no boost, then the same cell on another board.
const saved = (): FusionFrame => [
  board({ index: 14, mult: 2 }, { index: 0, mult: 4 }),
  board(),
  board({ index: 14, mult: 3 }),
];

function flight(turbo: boolean): Flyby {
  return {
    pass: prismPass(saved(), turbo, 12345)!,
    width: 390,
    height: 660,
    source: { x: 55, y: 44 },
    targets: [
      { x: 335, y: 237 },
      { x: 55, y: 135 },
      { x: 335, y: 595 },
    ],
  };
}

it('starts both Turbo flights on the first visible frame even after a slow board mount', () => {
  for (const pass of [echoPass(saved(), true, 0)!, prismPass(saved(), true, 0)!]) {
    pass.awaitingFrame = true;
    const scene = { ...flight(true), pass };
    const first = 1100;
    startFlyby(pass, first);
    expect(pass.awaitingFrame).toBe(false);
    expect(prismPose(scene, first - pass.start).visible).toBe(true);
    startFlyby(pass, first + 250);
    expect(pass.start).toBe(first);
    expect(pass.start + pass.hits[0].at).toBeGreaterThan(first + 250);
  }
});

describe('To The Moon bonus timing', () => {
  it('extends the previous release by 20% in normal and Turbo play', () => {
    expect(BONUS_TIME).toBe(1.5);
    expect(introMs(false)).toBe(4800);
    expect(introMs(true)).toBe(2475);
    expect(respinMs(false)).toBe(1020);
    expect(respinMs(true)).toBe(390);
  });

  it.each([false, true])('paces every contact and return once (turbo %s)', (turbo) => {
    const echo = echoPass(saved(), turbo, 0)!;
    const prism = prismPass(saved(), turbo, 0)!;
    const speed = turbo ? 0.52 : 1;
    [1140, 1680, 2220].forEach((at, i) => expect(echo.hits[i].at).toBeCloseTo(at * speed));
    [1560, 2167.5, 2775].forEach((at, i) => expect(prism.hits[i].at).toBeCloseTo(at * speed));
    expect(echo.duration).toBeCloseTo(3135 * speed);
    expect(prism.duration).toBeCloseTo(3975 * speed);
  });
});

describe('PRISM flight', () => {
  it('skips a frame with only new locks', () => {
    expect(prismPass([board(), board()], false, 0)).toBeUndefined();
  });

  it('replays only the saved boosts, in order, without changing the frame', () => {
    const frame = saved();
    const before = structuredClone(frame);
    const pass = prismPass(frame, false, 12345)!;
    expect(pass.start).toBe(12345);
    expect(pass.hits.map(({ board, index, mult }) => ({ board, index, mult }))).toEqual([
      { board: 0, index: 14, mult: 2 },
      { board: 0, index: 0, mult: 4 },
      { board: 2, index: 14, mult: 3 },
    ]);
    expect(frame).toEqual(before);
  });

  it.each([false, true])('places the nose at each coin centre on its impact beat (turbo %s)', (turbo) => {
    const scene = flight(turbo);
    let previous = 0;
    for (const [i, hit] of scene.pass.hits.entries()) {
      expect(hit.at).toBeGreaterThan(previous);
      previous = hit.at;
      const pose = prismPose(scene, hit.at);
      expect(pose.visible).toBe(true);
      expect(pose.scale).toBeGreaterThan(0);
      // Project the local nose through the renderer’s actual ZXY rotation.
      // Stage coordinates point downwards, whereas Three.js Y points up.
      const nose = new Vector3(0, 0.5, 0)
        .multiplyScalar(pose.scale)
        .applyEuler(new Euler(pose.pitch, pose.yaw, pose.roll, 'ZXY'));
      expect(pose.x + nose.x).toBeCloseTo(scene.targets[i].x, 6);
      expect(pose.y - nose.y).toBeCloseTo(scene.targets[i].y, 6);
    }
    expect(scene.pass.duration).toBeGreaterThan(previous);
    const returning = previous + (scene.pass.duration - previous) / 4;
    expect(prismPose(scene, returning).visible).toBe(true);
    expect(prismPose(scene, scene.pass.duration).visible).toBe(false);
  });

  it('shortens the entire clock in Turbo, including the return after the last hit', () => {
    const normal = flight(false).pass;
    const turbo = flight(true).pass;
    expect(turbo.rate / normal.rate).toBeCloseTo(0.52);
    expect(turbo.start).toBe(normal.start);
    expect(turbo.rate).toBeGreaterThan(0);
    expect(turbo.rate).toBeLessThan(normal.rate);
    expect(turbo.hits).toHaveLength(normal.hits.length);
    normal.hits.forEach((hit, i) => expect(turbo.hits[i].at).toBeCloseTo(hit.at * 0.52));
    expect(turbo.duration).toBeCloseTo(normal.duration * 0.52);
  });
});

describe('ECHO flight', () => {
  it('visits only counters that refill, in board order, without mutating the result', () => {
    const frame = saved();
    frame[1].newCells = [];
    const before = structuredClone(frame);
    const plan = echoPass(frame, false, 200)!;
    expect(plan.hits.map((hit) => hit.board)).toEqual([0, 2]);
    expect(plan.ship).toBe('green');
    expect(frame).toEqual(before);
    frame[0].left = 0;
    frame[2].left = 0;
    expect(echoPass(frame, false, 0)).toBeUndefined();
  });
  it.each([false, true])('reaches the right edge counters on all three boards (turbo %s)', (turbo) => {
    const scene = flight(turbo);
    scene.pass = echoPass(saved(), turbo, 0)!;
    scene.targets = [132, 318, 503].map((y) => ({ x: 340, y }));
    for (const [i, hit] of scene.pass.hits.entries()) {
      const pose = prismPose(scene, hit.at);
      const nose = new Vector3(0, 0.5, 0)
        .multiplyScalar(pose.scale)
        .applyEuler(new Euler(pose.pitch, pose.yaw, pose.roll, 'ZXY'));
      expect(pose.x + nose.x).toBeCloseTo(scene.targets[i].x, 6);
      expect(pose.y - nose.y).toBeCloseTo(scene.targets[i].y, 6);
    }
    expect(prismPose(scene, scene.pass.duration).visible).toBe(false);
  });
});

describe('Rocket impacts', () => {
  it.each([false, true])('strikes, holds and rebounds on the pass clock (turbo %s)', (turbo) => {
    const prism = flight(turbo);
    const echo = {
      ...prism,
      pass: echoPass(saved(), turbo, 0)!,
      targets: [132, 318, 503].map((y) => ({ x: 340, y })),
    };
    for (const view of [echo, prism]) {
      const { hits, rate } = view.pass;
      for (const [i, hit] of hits.entries()) {
        const distance = (offset: number) => {
          const pose = prismPose(view, hit.at + offset * rate);
          const nose = new Vector3(0, 0.5, 0)
            .multiplyScalar(pose.scale)
            .applyEuler(new Euler(pose.pitch, pose.yaw, pose.roll, 'ZXY'));
          return Math.hypot(pose.x + nose.x - view.targets[i].x, pose.y - nose.y - view.targets[i].y);
        };
        expect(distance(-20)).toBeGreaterThan(5);
        expect(distance(0)).toBeCloseTo(0);
        expect(distance(16)).toBeCloseTo(0);
        expect(distance(76)).toBeGreaterThan(12);
      }
    }
  });
});

describe('Bonus fleet layout', () => {
  it.each([1, 2, 3])('docks %i ships above their plaques without an intro jump', (count) => {
    const width = 390;
    const ids = ['purple', 'red', 'green'] as const;
    const docks = ids.slice(0, count).map((id, i) => ({
      id,
      x: ((i + 0.5) * width) / count,
      bottom: 80,
      width: width / count,
      height: 72,
    }));
    for (const [i, slot] of docks.entries()) {
      const side = Math.sign(i - (count - 1) / 2);
      for (const time of [0, 0.8, 1.65, 2.5]) {
        const rest = dockPose(slot, side, time);
        expect(rest.y - rest.scale / 2).toBeGreaterThan(slot.bottom - slot.height);
        expect(rest.y + rest.scale / 2).toBeLessThan(slot.bottom);
        expect(rest.scale * 1.25).toBeLessThan(slot.width);
        const end = arrivalPose({ width, height: 670, docks }, i, 1, rest);
        for (const key of ['x', 'y', 'scale', 'pitch', 'yaw', 'roll'] as const) {
          expect(end[key]).toBeCloseTo(rest[key], 6);
        }
      }
    }
  });

  it.each([
    [320, 451],
    [390, 670],
    [572, 714],
  ])('brings the entire ship forward and keeps it visible at %i × %i', (width, height) => {
    for (const pass of [prismPass(saved(), false, 0)!, echoPass(saved(), false, 0)!]) {
      const echo = pass.ship === 'green';
      const source = dockPose(
        {
          id: pass.ship,
          x: width * (echo ? 5 / 6 : 1 / 6),
          bottom: height * 0.119,
          width: width / 3,
          height: height * 0.107,
        },
        echo ? 1 : -1,
        0,
      );
      const targets = (
        echo
          ? [
              [0.87, 0.21],
              [0.87, 0.48],
              [0.87, 0.75],
            ]
          : [
              [0.87, 0.41],
              [0.13, 0.27],
              [0.87, 0.95],
            ]
      ).map(([x, y]) => ({ x: x * width, y: y * height }));
      const view = { pass, width, height, source, targets };
      const first = pass.hits[0].at;
      expect(prismPose(view, 0).scale).toBeCloseTo(source.scale);
      const bank = prismPose(view, first * 0.45);
      expect(bank.scale).toBeGreaterThan(width * 0.39);
      expect(Math.abs(bank.x - width / 2)).toBeLessThan(width * 0.1);

      // Follow the hull, including the frames immediately after each strike.
      for (let t = 0; t <= pass.hits.at(-1)!.at; t += 16) {
        const { x, y, scale } = prismPose(view, t);
        expect(Math.min(x, width - x, y, height - y)).toBeGreaterThan(scale * 0.55);
        if (t >= first) expect(scale).toBeGreaterThan(width * 0.22);
      }
      for (const hit of pass.hits) {
        const impact = prismPose(view, hit.at);
        const next = prismPose(view, hit.at + 1);
        expect(impact.scale).toBeGreaterThan(width * 0.22);
        for (const key of ['x', 'y', 'scale', 'roll'] as const) {
          expect(Math.abs(next[key] - impact[key])).toBeLessThan(1);
        }
      }
    }
  });
});
