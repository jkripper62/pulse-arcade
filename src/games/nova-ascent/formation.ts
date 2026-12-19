import type { RocketId } from '../triple-rocket/math';
import { MathUtils } from 'three';
import { smooth } from './director';

export type Dock = { id: RocketId; x: number; bottom: number; width: number; height: number };
export type Formation = {
  width: number;
  height: number;
  docks: Dock[];
  intro?: Animation;
};

// CSS pixels in the same top-down frame as the flight targets. Reserve space
// for the full jet between the nozzle and the live text on the nameplate.
export function dockPose(dock: Dock, side: number, time: number) {
  const phase = time * 1.85 + (dock.id === 'purple' ? 0 : dock.id === 'red' ? 1.8 : 3.6);
  const scale = Math.min(dock.height * 0.78, dock.width * 0.74);
  return {
    x: dock.x,
    y: dock.bottom - scale * (0.68 + 0.022 * Math.sin(phase)),
    scale,
    pitch: 0.09 + 0.045 * Math.cos(phase),
    yaw: -side * 0.18 + 0.13 * Math.sin(phase * 0.52),
    roll: side * 0.078 + 0.035 * Math.sin(phase * 0.74),
  };
}

// Follow the intro's own animation clock. The medal occupies the lower half
// of the stage, so bank into formation above it before the board count lands.
export function arrivalPose(formation: Formation, i: number, p: number, rest: ReturnType<typeof dockPose>) {
  const { width, height, docks } = formation;
  const n = docks.length;
  const side = i - (n - 1) / 2;
  const lift = smooth(0, 0.24 + i * 0.01, p);
  const settle = Math.sin((p - 0.24) * 41) * Math.exp(-Math.max(0, p - 0.24) * 14);
  const dock = smooth(0.79, 0.985, p);
  const mix = (a: number, b: number) => MathUtils.lerp(a, b, dock);
  const rise = Math.sin(p * 14);
  const spread = Math.min(width * (n === 2 ? 0.392 : 0.314), height * 0.274);
  const size = Math.min(width * (n === 1 ? 0.46 : n === 2 ? 0.31 : 0.242), height * 0.212);
  const bank = (side || 0.6) * Math.sin(Math.PI * lift);
  return {
    x: mix(width / 2 + spread * side * (1 - 0.62 * (1 - lift)) + bank * width * 0.17, rest.x),
    y: mix(
      height * (0.278 + 0.045 * Math.abs(side) + (1 - lift) * 0.89 - 0.015 * settle + 0.009 * rise),
      rest.y,
    ),
    scale: mix(size * (0.48 + 0.52 * lift + 0.053 * settle) * (side === 0 ? 1.06 : 1), rest.scale),
    pitch: mix(0.11 + 0.41 * (1 - lift), rest.pitch) + 0.24 * Math.sin(Math.PI * dock),
    yaw: mix(-0.24 * side + 0.16 * rise + 0.43 * bank, rest.yaw),
    roll: mix(-0.19 * side + 0.46 * bank + 0.048 * Math.cos(p * 20 + i), rest.roll),
  };
}
