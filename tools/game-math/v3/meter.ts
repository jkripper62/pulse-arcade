import type { FusionOutcome, FusionVault } from '../../../src/games/nova-ascent/fusion';
import type { RocketBuyPassTier } from '../../../src/games/triple-rocket/math';

export type Mode = 'base' | RocketBuyPassTier;
export type Checkpoint = { draws: number; vault: FusionVault };
const bins = (n: number): number[] => Array(n).fill(0);
export function emptyStats() {
  return {
    spins: 0,
    draws: 0,
    costCents: 0,
    totalCents: 0,
    baseCents: 0,
    bonusCents: 0,
    extraBoardCents: 0,
    prismCents: 0,
    grandCents: 0,
    maxCents: 0,
    sumSquaredX: 0,
    paid: 0,
    above: 0,
    equal: 0,
    lineHit: 0,
    combo: 0,
    fourPlus: 0,
    fiveBet: 0,
    entries: 0,
    boards: 0,
    full: 0,
    turns: 0,
    echoRefills: 0,
    sparks: 0,
    boosted: 0,
    masks: bins(8),
    maskCents: bins(8),
    boardCounts: bins(3),
    grandCounts: bins(4),
    boostCounts: bins(3),
    jackpots: bins(3),
    jackpotCents: bins(3),
    lineCounts: bins(3),
    lineCents: bins(3),
    crystals: bins(3),
    histogram: bins(7),
  };
}
export type Stats = ReturnType<typeof emptyStats>;
const colors = { purple: 0, red: 1, green: 2 };
const tiers = { mini: 0, minor: 1, major: 2 };

// One paid game or purchase per observation, including every automatic or manual reveal.
// Final board snapshots include GRAND. Only the increase on a locked coin belongs to PRISM.
export function observe(out: Stats, result: FusionOutcome, cost: number) {
  const win = result.totalCents;
  const lines = result.winLines.length;
  out.spins++;
  out.costCents += cost;
  out.totalCents += win;
  out.baseCents += result.baseCents;
  out.sumSquaredX += (win / cost) ** 2;
  if (win > out.maxCents) out.maxCents = win;
  if (win) out.paid++;
  if (win > cost) out.above++;
  if (win === cost) out.equal++;
  if (win >= cost * 5) out.fiveBet++;
  if (lines) out.lineHit++;
  if (lines >= 2) out.combo++;
  if (lines >= 4) out.fourPlus++;
  for (const line of result.winLines) {
    out.lineCounts[line.count - 3]++;
    out.lineCents[line.count - 3] += Math.round(line.payout * 100);
  }
  for (const c of result.flyEvents) out.crystals[colors[c.id]]++;
  out.histogram[
    win === 0
      ? 0
      : win < cost
        ? 1
        : win < cost * 2
          ? 2
          : win < cost * 5
            ? 3
            : win < cost * 20
              ? 4
              : win < cost * 100
                ? 5
                : 6
  ]++;
  if (!result.frames.length) return;
  let mask = 0;
  for (const id of result.active) mask |= 1 << colors[id];
  out.entries++;
  out.masks[mask]++;
  const bonus = win - result.baseCents;
  out.maskCents[mask] += bonus;
  out.bonusCents += bonus;
  const final = result.frames[result.frames.length - 1];
  out.boardCounts[final.length - 1]++;
  out.boards += final.length;
  let grands = 0;
  for (let i = 0; i < final.length; i++) {
    const b = final[i];
    if (i > 0) out.extraBoardCents += b.totalCents;
    let sum = 0;
    for (const c of b.cells)
      if (c) {
        sum += c.cents;
        if (c.kind !== 'cash') {
          out.jackpots[tiers[c.kind]]++;
          out.jackpotCents[tiers[c.kind]] += c.cents;
        }
      }
    if (b.grand) {
      grands++;
      out.grandCents += b.totalCents - sum;
    } else if (sum !== b.totalCents) throw Error('Invalid board total');
  }
  out.full += grands;
  out.grandCounts[grands]++;
  for (let f = 1; f < result.frames.length; f++) {
    for (let i = 0; i < final.length; i++) {
      const prev = result.frames[f - 1][i],
        next = result.frames[f][i];
      if (!prev.left) continue;
      out.turns++;
      if (mask & 4 && next.newCells.length && next.left >= prev.left) out.echoRefills++;
      if (next.boosts.length) out.sparks++;
      for (const hit of next.boosts) {
        out.boosted++;
        out.boostCounts[hit.mult - 2]++;
        out.prismCents += next.cells[hit.index]!.cents - prev.cells[hit.index]!.cents;
      }
    }
  }
}
export function mergeStats(out: Stats, part: Stats) {
  for (const key of Object.keys(out) as (keyof Stats)[]) {
    const target = out[key],
      src = part[key];
    if (Array.isArray(target) && Array.isArray(src)) {
      src.forEach((n, i) => (target[i] += n));
    } else if (typeof target === 'number' && typeof src === 'number') {
      Object.assign(out, { [key]: key === 'maxCents' ? Math.max(target, src) : target + src });
    }
  }
  return out;
}
export function audit(out: Stats) {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  if (
    !Number.isSafeInteger(out.totalCents) ||
    !Number.isSafeInteger(out.costCents) ||
    out.totalCents !== out.baseCents + out.bonusCents ||
    out.bonusCents !== sum(out.maskCents) ||
    sum(out.histogram) !== out.spins ||
    out.histogram[0] + out.paid !== out.spins ||
    out.entries !== sum(out.masks) ||
    out.entries !== sum(out.boardCounts) ||
    out.entries !== sum(out.grandCounts) ||
    out.boosted !== sum(out.boostCounts) ||
    out.full !== out.grandCounts.reduce((s, n, i) => s + n * i, 0) ||
    out.baseCents !== sum(out.lineCents) ||
    out.grandCents + out.prismCents + sum(out.jackpotCents) > out.bonusCents ||
    !Number.isFinite(out.sumSquaredX)
  )
    throw Error('Invalid Fusion totals');
  return out;
}
