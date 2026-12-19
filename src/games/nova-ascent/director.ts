import {
  ROCKET_IDS,
  type RocketFlyEvent,
  type RocketGrid,
  type RocketId,
  type RocketVisualState,
} from '../triple-rocket/math';
import type { Award } from '../triple-rocket/presentation';
import type { NovaReels } from './reels';
import type { Formation } from './formation';
import type { Flyby } from './prismMotion';

export const art = (file: string) =>
  '/assets/nova-ascent/' +
  file +
  '.webp' +
  (file === 'sky' ? '?v=moon1' : file === 'atlas' ? '?v=blast' : '');
export const flightSeconds = [0, 1.9, 2.6, 4] as const;
export const colors = [0xc363ff, 0xff4341, 0x19ffb4];
export const names = ['PRISM', 'VORTEX', 'ECHO'];
// Shared by the 3D well and crystal trails. The camera shows 10 units vertically.
export const reelLayout = { pitch: 0.1915, row: 1.035, y: -1.31 };
export const initialGrid: RocketGrid = [
  ['A', 'ROCKET_GREEN', 'Q'],
  ['DRUM', 'FROG', 'FAN'],
  ['ENVELOPE', 'WILD', 'J'],
  ['K', 'DRUM', 'K'],
  ['FAN', 'ROCKET_PURPLE', 'FROG'],
];
export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const now = () => performance.now() / 1000;
export const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const smooth = (a: number, b: number, t: number) => {
  const v = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
};

// The display saturates independently of the saved misses and launch odds.
export type EnginePreview = boolean | 'compare';
const comparison = [1, 5, 10];
export function engineCharge(streak: number) {
  return (Math.min(10, Math.max(1, Math.floor(streak))) - 1) / 9;
}
export interface Flight {
  ids: RocketId[];
  start: number;
  duration: number;
}
export interface Trail {
  event: RocketFlyEvent;
  start: number;
  duration: number;
  hit: boolean;
}
export const wheelState = () => ({ angle: 0, tick: -100, won: -1, start: now() });

// A presentation clock shared by the DOM controls and the single R3F renderer.
// All round results come from RocketSession. No game logic depends on a frame.
export class Director {
  reels?: NovaReels;
  levels = [1, 1, 1];
  thrust = [0, 0, 0];
  ignition = [-100, -100, -100];
  get engineLevels() {
    return this.thrust.map((p) => 1 + Math.round(p * 9));
  }
  private streaks = [0, 0, 0];
  hit = [-100, -100, -100];
  active: RocketId[] = [];
  flight?: Flight;
  formation?: Formation;
  swoop?: Flyby;
  wheel?: ReturnType<typeof wheelState>;
  award?: Award;
  awardStart = -100;
  awardStretch = 1;
  pulse = -100;
  storm = -100;
  trails: Trail[] = [];
  spinning = false;
  armed = [false, false, false];
  echo = false;
  pressed = false;
  sync(states: Record<RocketId, RocketVisualState>, active: RocketId[] = [], preview: EnginePreview = false) {
    for (const [i, id] of ROCKET_IDS.entries()) {
      const full = preview === true || active.includes(id);
      this.streaks[i] = states[id].streak;
      this.levels[i] = full ? 3 : preview === 'compare' ? i + 1 : states[id].stage;
      const next = full ? 1 : engineCharge(preview === 'compare' ? comparison[i] : states[id].streak);
      if (next < 1) this.ignition[i] = -100;
      else if (preview && this.thrust[i] < 1) this.ignition[i] = now();
      this.thrust[i] = next;
    }
    this.active = active;
  }
  send(events: RocketFlyEvent[], fast: boolean, timeScale = 1) {
    const t = now(),
      duration = (fast ? 0.21 : 0.5) * timeScale;
    const step = Math.min(fast ? 0.025 : 0.076, 0.36 / events.length) * timeScale;
    this.trails = events.map((event, i) => ({ event, start: t + i * step, duration, hit: false }));
    return (duration + (events.length - 1) * step) * 1000;
  }
  collect(t: number, charge: (i: number, ignition: boolean) => void) {
    for (const trail of this.trails) {
      if (trail.hit || t < trail.start + trail.duration) continue;
      const i = ROCKET_IDS.indexOf(trail.event.id);
      this.hit[i] = t;
      // Resolve each arrival separately, even when a spin has several of one color.
      // A co-launch may precede another ordinary event for the same ship.
      this.levels[i] = Math.max(this.levels[i], trail.event.nextStage);
      const belowMax = this.thrust[i] < 1;
      if (belowMax) {
        this.thrust[i] = trail.event.triggeredPop ? 1 : engineCharge(++this.streaks[i]);
        if (this.thrust[i] === 1) this.ignition[i] = t;
      }
      trail.hit = true;
      charge(i, belowMax && this.thrust[i] === 1);
    }
  }
  stormAge(t: number) {
    return (t - this.storm) / this.awardStretch;
  }
  win(award: Award, loud: boolean, stretch = 1) {
    this.award = award;
    this.awardStretch = stretch;
    this.awardStart = now();
    if (loud) this.storm = this.pulse = this.awardStart;
  }
  dismiss() {
    this.award = undefined;
    this.awardStretch = 1;
    this.storm = this.pulse = -100;
  }
}
