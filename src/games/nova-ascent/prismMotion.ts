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
  source: Point & { scale?: number };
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

// Fit the wings above the bottom row and aim in from the interior at the
// outer columns. Offset the pivot by half the projected hull so the nose
// meets the actual digit. Both legs share this pose at each impact.
function strike(target: Point, scale: number, width: number, height: number, turn: number) {
  const pitch = 0.08;
  const tilt = Math.min(1.08, (2.5 * (height - target.y)) / scale);
  const roll = turn * Math.PI + Math.max(-tilt, Math.min(tilt, (target.x / width - 0.5) * 2.8));
  const radius = 0.5 * scale * Math.cos(pitch);
  return {
    x: target.x + Math.sin(roll) * radius,
    y: target.y + Math.cos(roll) * radius,
    roll,
    scale,
  };
}

export function prismPose({ pass, source, targets, width: w, height: h }: Flyby, elapsed: number) {
  const i = pass.hits.findIndex((hit) => hit.at >= elapsed);
  const exiting = i < 0;
  const lead = i === 0;
  const prev = exiting ? targets.length - 1 : i - 1;
  const start = lead ? 0 : pass.hits[prev].at;
  const end = exiting ? start + 510 * pass.rate : pass.hits[i].at;
  // Keep the impact on the audio deadline. The short stop belongs AFTER
  // contact, so the nose is still moving when it reaches the coin or digit.
  const stop = lead ? 0 : 18 * pass.rate;
  const p = Math.max(0, Math.min(1, (elapsed - start - stop) / (end - start - stop)));
  const span = Math.min(w, h * 0.86);
  const turn = targets[0].x > w / 2 ? -1 : 1;
  const dock = { ...source, scale: source.scale ?? span * 0.14, roll: 0 };
  const from = lead ? dock : strike(targets[prev], span * 0.24, w, h, turn);
  const to = exiting ? dock : strike(targets[i], span * 0.24, w, h, turn);
  const surge = Math.sin(Math.PI * p);
  let x: number, y: number, roll: number, scale: number;
  if (lead) {
    // Pull the ship toward the camera, bank across the centre and dive.
    // Grow only as the wings clear the top of the cabinet.
    const open = smooth(0, 0.45, p);
    const dive = smooth(0.51, 1, p);
    const centre = w * (0.5 + turn * 0.066);
    x = mix(mix(from.x, centre, open), to.x, dive);
    y = mix(mix(from.y, h * 0.29, open), to.y, dive);
    scale = mix(mix(from.scale, span * 0.42, open), to.scale, dive);
    roll = to.roll * smooth(0.31, 0.96, p) - turn * 0.58 * Math.sin(Math.PI * open);
  } else {
    // Keep the whole ship on screen as it pulls back from the previous
    // strike. No disappearance or re-spawn between consecutive rewards.
    const t = smooth(0, 1, p);
    const bank = w * (from.x > w / 2 ? 0.37 : 0.63);
    const lift = Math.max(h * 0.22, (from.y + to.y) / 2 - span * 0.18);
    x = arc(from.x, bank, to.x, t);
    y = arc(from.y, lift, to.y, t);
    scale = mix(from.scale, to.scale, t) + span * 0.074 * surge;
    roll = mix(from.roll, to.roll, t) + turn * 0.42 * Math.sin(2 * Math.PI * t);
  }
  // Cock back along the incoming axis, accelerate into the target, then
  // spring away on the same axis. Even rapid chains keep separate impulses.
  const before = (end - elapsed) / pass.rate;
  const after = (elapsed - start) / pass.rate;
  const approach = exiting ? 0 : (1 - smooth(82, 155, before)) * (1 - Math.max(0, 1 - before / 82) ** 2);
  const recoil = lead ? 0 : smooth(18, 76, after) * (1 - smooth(76, 166, after));
  const pull = span * 0.064 * approach;
  const kick = span * 0.094 * recoil;
  const margin = scale * 0.57;
  return {
    x: x + Math.sin(to.roll) * pull + Math.sin(from.roll) * kick,
    y: Math.max(margin, y + Math.cos(to.roll) * pull + Math.cos(from.roll) * kick),
    pitch: 0.08 + 0.24 * surge + 0.19 * recoil,
    yaw: turn * 0.48 * Math.sin(2 * Math.PI * p),
    roll,
    scale,
    flash: lead ? 0 : 0.78 * (1 - smooth(0, 102, after)),
    visible: !exiting || p < 1,
  };
}
