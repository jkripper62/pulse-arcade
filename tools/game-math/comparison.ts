import type { Params } from './model';
import type { PerceivedGrowthRocketStore } from '../../src/games/triple-rocket/math';
import type { TriadVault } from '../../src/games/nova-ascent/triad';

export const checkpoint = 100_000;
export const blockSize = 10_000_000;
export const maxSpins = 100_000_000;
export const blockCount = (n: number) => Math.ceil(n / blockSize);

// Space disjoint Mulberry32 streams around the full period. Check the actual
// draw count so a longer bonus cannot silently collide with the next stream.
const spacing = Math.floor(2 ** 32 / blockCount(maxSpins));
export function blockSeed(seed: number, index: number, draws = 0) {
  return (seed + Math.imul(index * spacing + draws, 0x6d2b79f5)) >>> 0;
}

export interface Sample {
  baseCents: number;
  purpleCents: number;
  redCents: number;
  greenCents: number;
  holdCents: number;
  totalCents: number;
  purple: number;
  red: number;
  green: number;
  hold: number;
  freeSpins: number;
  boards: number;
  lines: number;
}
export type Cursor<T> = { draws: number; vault: T };
export type OriginalVault = ReturnType<PerceivedGrowthRocketStore['getRocketsForBet']>;
export type Continuation = { v1: Cursor<OriginalVault>; v2: Cursor<TriadVault> };
export type Block = { spins: number; bet: number; seed: number; params: Params; cursor?: Continuation };
export function counters() {
  return {
    spins: 0,
    paid: 0,
    aboveBet: 0,
    combo: 0,
    fourPlus: 0,
    fiveBet: 0,
    anyFeature: 0,
    maxCents: 0,
    baseCents: 0,
    purpleCents: 0,
    redCents: 0,
    greenCents: 0,
    holdCents: 0,
    totalCents: 0,
    purple: 0,
    red: 0,
    green: 0,
    hold: 0,
    freeSpins: 0,
    boards: 0,
    draws: 0,
    maxDraws: 0,
    histogram: [0, 0, 0, 0, 0, 0],
  };
}
export type Counters = ReturnType<typeof counters>;
export function count(out: Counters, s: Sample, stake: number) {
  out.spins++;
  const win = s.totalCents;
  if (win > 0) out.paid++;
  if (win > stake) out.aboveBet++;
  if (s.lines >= 2) out.combo++;
  if (s.lines >= 4) out.fourPlus++;
  if (win >= stake * 5) out.fiveBet++;
  if (s.purple || s.red || s.green || s.hold) out.anyFeature++;
  if (win > out.maxCents) out.maxCents = win;
  out.baseCents += s.baseCents;
  out.purpleCents += s.purpleCents;
  out.redCents += s.redCents;
  out.greenCents += s.greenCents;
  out.holdCents += s.holdCents;
  out.totalCents += win;
  out.purple += s.purple;
  out.red += s.red;
  out.green += s.green;
  out.hold += s.hold;
  out.freeSpins += s.freeSpins;
  out.boards += s.boards;
  out.histogram[
    win === 0 ? 0 : win < stake ? 1 : win < stake * 2 ? 2 : win < stake * 5 ? 3 : win < stake * 20 ? 4 : 5
  ]++;
}
export function finish<T>(out: Counters, prior: number, vault: T) {
  out.maxDraws = prior + out.draws;
  if (
    out.maxDraws > spacing ||
    out.totalCents !== out.baseCents + out.purpleCents + out.redCents + out.greenCents + out.holdCents ||
    !Number.isSafeInteger(out.totalCents)
  )
    throw Error('Invalid batch totals');
  return { counts: out, cursor: { draws: out.maxDraws, vault } };
}
export function combine(out: Counters, part: Counters) {
  const { histogram, maxCents, maxDraws, ...counts } = part;
  for (const key of Object.keys(counts) as (keyof typeof counts)[]) out[key] += counts[key];
  histogram.forEach((n, i) => {
    out.histogram[i] += n;
  });
  out.maxCents = Math.max(out.maxCents, maxCents);
  out.maxDraws = Math.max(out.maxDraws, maxDraws);
  if (!Number.isSafeInteger(out.totalCents)) throw Error('Unsafe aggregate payout');
  return out;
}
