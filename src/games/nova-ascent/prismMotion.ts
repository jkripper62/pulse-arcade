import { flybyRate } from './fusionTiming';
import type { FusionFrame } from './fusion';
import { smooth } from './director';

export type Point = { x: number; y: number };
type PassClock = {
  start: number;
  awaitingFrame?: boolean;
  rate: number;
  duration: number;
};
export type PrismPass = PassClock & {
  ship: 'purple';
  hits: { board: number; index: number; mult: number; at: number }[];
};
export type EchoPass = PassClock & {
  ship: 'green';
  hits: { board: number; at: number }[];
};
export type RocketPass = PrismPass | EchoPass;

// The first 3D frame sets the shared visual and audio origin. Subsequent
// frames (including a resize) must never restart the flight.
export function startFlyby(pass: RocketPass, time: number) {
  if (!pass.awaitingFrame) return;
  pass.start = time;
  pass.awaitingFrame = false;
}

export type Flyby = {
  pass: RocketPass;
  width: number;
  height: number;
  source: Point;
  targets: Point[];
};

// This timeline replays only boosts that were awarded in the saved frame.
// Speed up long chains, but leave a readable beat for the final multiplier.
export function prismPass(frame: FusionFrame, turbo: boolean, start: number): PrismPass | undefined {
  const boosts = frame.flatMap((b, board) => b.boosts.map((hit) => ({ board, ...hit })));
  if (!boosts.length) return;
  const rate = flybyRate(turbo);
  const gap = Math.max(260, 510 - 35 * boosts.length);
  const hits = boosts.map((hit, i) => ({ ...hit, at: (1040 + gap * i) * rate }));
  return { ship: 'purple', start, rate, hits, duration: hits[hits.length - 1].at + 800 * rate };
}

// ECHO visits only live counters being supplied with a new set of turns.
// This also handles the seed frame, whose newCells are the starting locks.
export function echoPass(frame: FusionFrame, turbo: boolean, start: number): EchoPass | undefined {
  const rate = flybyRate(turbo);
  const hits: EchoPass['hits'] = [];
  frame.forEach((b, board) => {
    if (b.left && b.newCells.length) hits.push({ board, at: (760 + 360 * hits.length) * rate });
  });
  if (!hits.length) return;
  return { ship: 'green', start, rate, hits, duration: hits[hits.length - 1].at + 610 * rate };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const arc = (a: number, b: number, c: number, t: number) => mix(mix(a, b, t), mix(b, c, t), t);

// Stage coordinates are CSS pixels, y down. Rotate and offset the hull so its
// nose (half a model unit above the pivot) meets the exact centre of the coin.
export function prismPose({ pass, source, targets, width: w, height: h }: Flyby, elapsed: number) {
  const i = pass.hits.findIndex((hit) => hit.at >= elapsed);
  const exiting = i < 0;
  const prev = exiting ? targets.length - 1 : i - 1;
  const from = prev < 0 ? source : targets[prev];
  const to = exiting ? source : targets[i];
  const start = prev < 0 ? 0 : pass.hits[prev].at;
  const end = exiting ? start + 510 * pass.rate : pass.hits[i].at;
  // Hold the tip on target for the last few frames and let the burst
  // clear before steering back through the board.
  const pause = exiting ? 138 * pass.rate : 0;
  const landing = exiting ? end : end - Math.min(48 * pass.rate, (end - start) * 0.085);
  const p = Math.max(0, Math.min(1, (elapsed - start - pause) / (landing - start - pause)));
  const side = to.x > w / 2 ? -1 : 1;
  const span = Math.min(w, h * 0.86);
  // Bank across the middle of the cabinet before diving, even for a coin
  // directly below the launch pad on the top board.
  const lead = i === 0;
  const bendX = w * (0.5 + side * (lead ? 0.19 : 0.12));
  const bendY = lead
    ? Math.max(h * 0.28, to.y * 0.42)
    : pass.ship === 'green' && !exiting
      ? (from.y + to.y) * 0.5
      : Math.max(h * 0.1, Math.min(from.y, to.y) - span * 0.27);
  const surge = Math.sin(Math.PI * p);
  const pitch = 0.08 + 0.24 * surge;
  const yaw = side * (0.54 * Math.sin(2 * Math.PI * p));
  const distance = to.x - bendX;
  const angle = Math.atan2(-distance, bendY - to.y);
  let roll: number, x: number, y: number, scale: number;
  if (lead) {
    const open = smooth(0, 0.44, p);
    const dive = smooth(0.48, 1, p);
    scale = span * (0.145 + 0.31 * open - 0.245 * dive);
    roll = mix(mix(0.12, -side * 0.72, open), angle, smooth(0.33, 0.79, p));
    // Keep the silhouette in-frame during the close-up. Aim only after
    // the turn so the wings rotate around the centre of mass.
    const t = smooth(0, 0.56, p);
    const sweep = Math.pow(Math.max(0, (p - 0.49) / 0.51), 1.72);
    x = mix(arc(from.x, w * 0.5, bendX, t), to.x, sweep);
    y = mix(arc(from.y, Math.max(span * 0.19, from.y * 0.86), bendY, t), to.y, sweep);
  } else {
    const t = smooth(0, 1, p);
    const bank = exiting ? w * (from.x > w / 2 ? 0.28 : 0.72) : bendX;
    x = arc(from.x, bank, to.x, t);
    y = arc(from.y, bendY, to.y, t);
    const dx = mix(bank - from.x, to.x - bank, t);
    const dy = mix(bendY - from.y, to.y - bendY, t);
    roll = Math.atan2(-dx, -dy);
    scale = span * (0.215 + 0.07 * surge - (exiting ? 0.07 * t : 0));
    // A quick impact squash conceals the reversal between two strikes.
    scale *= smooth(0.1, 0.4, p);
  }
  const contact = exiting ? 0 : smooth(lead ? 0.58 : 0.5, 1, p);
  const radius = contact * scale * 0.5 * Math.cos(pitch);
  return {
    x: x + Math.sin(roll) * radius,
    y: y + Math.cos(roll) * radius,
    pitch,
    yaw,
    roll,
    scale,
    flash: prev < 0 ? 0 : 1 - smooth(0, 0.37, p),
    visible: !exiting || p < 1,
  };
}
