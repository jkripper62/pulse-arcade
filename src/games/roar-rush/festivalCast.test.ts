import { describe, expect, it, vi } from 'vitest';
import { Group, Scene, Vector3 } from 'three';
import { pinPaw, type FestivalPose } from './festivalRig';
import { bitePose, drawBell } from './festivalFX';

describe('Festival cast', () => {
  it.each([-1, 1])('tracks a bell, closes the jaw, chews and swallows from side %i', (side) => {
    const at = (time: number) => {
      const a: FestivalPose = { x: 100, y: 200, scale: 0.2, level: 1, g: 0 };
      bitePose(a, time, side);
      return a;
    };
    expect(at(0.5).look).toBe(side);
    expect(at(1.07).roar).toBeGreaterThan(0.95);
    expect(at(1.07).bite).toBe(0);
    expect(at(1.28).bite).toBe(1);
    expect(at(1.28).blink).toBe(1);
    expect(at(1.42).chew).toBeGreaterThan(0.95);
    expect(at(1.61).swallow).toBeGreaterThan(0.95);
    expect(at(1.88).bite).toBe(0);
  });

  it.each([0, 1, 2])('clips bell %i into the projected muzzle only through the catch', (k) => {
    const translate = vi.fn(),
      drawImage = vi.fn();
    const paint = new Proxy(
      { translate, drawImage },
      { get: (o, key) => Reflect.get(o, key) ?? (() => {}) },
    ) as unknown as CanvasRenderingContext2D;
    const mouth = { x: 64 + 129 * k, y: 237 - 13 * k, scale: 0.14 + 0.04 * k };
    const draw = (time: number) =>
      drawBell(paint, {} as HTMLImageElement, k, mouth, 0.1, { x: 0.94, y: 0.8, time }, 390, 844);
    draw(1.13);
    const [x, y] = translate.mock.calls.at(-1)!;
    expect(x).toBeCloseTo(mouth.x, 6);
    expect(y).toBeCloseTo(mouth.y, 6);
    draw(1.32);
    expect(drawImage).toHaveBeenCalledOnce();
  });

  it.each([
    [37, 429, -1],
    [352, 151, 1],
  ])('pins the paw to screen target %i,%i after banking', (x, y, side) => {
    const stage = new Scene(),
      body = new Group(),
      paw = new Group(),
      point = new Vector3();
    stage.scale.y = -1;
    stage.add(body);
    body.add(paw);
    body.position.set(125, 205, 32);
    body.scale.setScalar(0.22);
    body.rotation.set(0.15, side * 0.3, -side * 0.4);
    paw.position.set(142 * side, 71, 175);
    paw.rotation.set(-0.12, 0, 0.08);
    const pad = () => paw.localToWorld(new Vector3(0, 0, 28));
    const start = pad();
    pinPaw(body, paw, point, 0.5, x, y);
    expect(pad().x).toBeCloseTo((start.x + x) / 2);
    expect(-pad().y).toBeCloseTo((-start.y + y) / 2);
    pinPaw(body, paw, point, 1, x, y);
    expect(pad().x).toBeCloseTo(x, 6);
    expect(-pad().y).toBeCloseTo(y, 6);
  });
});
