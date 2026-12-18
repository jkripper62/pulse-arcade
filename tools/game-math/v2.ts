import { createTriadRunner, triadDefaults, validateTriad } from '../../src/games/nova-ascent/triad';
import { createRocketMulberry32 } from '../../src/games/triple-rocket/math';
import { blockSeed, counters, count, finish, type Block } from './comparison';

export function simulate({ params, spins, seed, bet, cursor }: Block) {
  const prior = cursor?.v2.draws ?? 0;
  const out = counters(),
    rng = createRocketMulberry32(blockSeed(seed, 0, prior));
  const engine = createTriadRunner(
    validateTriad(params),
    bet,
    () => {
      out.draws++;
      return rng();
    },
    cursor?.v2.vault,
  );
  for (let i = 0; i < spins; i++) count(out, engine.spin(), bet * 100);
  return finish(out, prior, engine.vault);
}
export const approved = { params: triadDefaults };
export * from './comparison';
