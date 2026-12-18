import { playFusion } from '../../../src/games/nova-ascent/fusion';
import { createRocketMulberry32, getBuyPassCost } from '../../../src/games/triple-rocket/math';
import { blockSeed, blockSize } from '../comparison';
import { observe, audit, emptyStats, type Checkpoint, type Mode } from './meter';
export { mergeStats, audit, emptyStats } from './meter';
export { blockSeed, blockSize } from '../comparison';

export interface Batch {
  mode: Mode;
  seed: number;
  bet: number;
  spins: number;
  cursor?: Checkpoint;
}
export function productionBatch(
  { mode, seed, bet, spins, cursor }: Batch,
  play = playFusion,
  unitCost?: number,
) {
  const previous = cursor?.draws ?? 0;
  const source = createRocketMulberry32(blockSeed(seed, 0, previous));
  const counts = emptyStats();
  const rng = () => {
    counts.draws++;
    return source();
  };
  let vault = cursor?.vault ?? { counts: [0, 0, 0], purple: [] };
  const buy = mode === 'base' ? undefined : mode;
  const cost = unitCost ?? Math.round(100 * (buy ? getBuyPassCost(bet, buy) : bet));
  for (let i = 0; i < spins; i++) {
    const r = play(bet, vault, rng, buy);
    observe(counts, r, cost);
    vault = r.after;
  }
  const draws = previous + counts.draws;
  if (draws > Math.floor(2 ** 32 / 10) || spins > blockSize) throw Error('RNG stream limit reached');
  return { counts: audit(counts), cursor: { draws, vault } };
}
