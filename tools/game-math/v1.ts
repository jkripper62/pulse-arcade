import { createNovaRules, validateNova } from '../../src/games/nova-ascent/tuning';
import {
  createRocketMulberry32,
  PerceivedGrowthRocketStore,
  TripleRocketOutcomeProvider,
  roundRocketCurrency,
} from '../../src/games/triple-rocket/math';
import { blockSeed, counters, count, finish, type Block } from './comparison';

export function simulate({ params, spins, seed, bet, cursor }: Block) {
  const rules = createNovaRules(validateNova(params));
  const prior = cursor?.v1.draws ?? 0;
  const out = counters(),
    rng = createRocketMulberry32(blockSeed(seed, 0, prior));
  const engine = new TripleRocketOutcomeProvider(() => {
    out.draws++;
    return rng();
  }, rules);
  const store = new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb: rules.baseTriggerProb });
  if (cursor) store.setRocketsForBet(bet, cursor.v1.vault);
  for (let i = 0; i < spins; i++) {
    const round = engine.spinBase(bet, store);
    let hold = round.holdAndWinInit;
    if (hold)
      while (hold.active || hold.pendingWheelSpins) {
        hold = hold.pendingWheelSpins ? engine.spinWheel(hold).state : engine.stepHoldRespin(hold).state;
      }
    const baseCents = Math.round(round.baseWin * 100);
    const holdCents = Math.round(roundRocketCurrency(bet * (hold?.totalBonusMult ?? 0)) * 100);
    count(
      out,
      {
        baseCents,
        holdCents,
        totalCents: baseCents + holdCents,
        lines: round.winLines.length,
        purple: +round.triggeredRockets.includes('purple'),
        red: +round.triggeredRockets.includes('red'),
        green: +round.triggeredRockets.includes('green'),
        hold: hold ? 1 : 0,
        purpleCents: 0,
        redCents: 0,
        greenCents: 0,
        freeSpins: 0,
        boards: 0,
      },
      bet * 100,
    );
  }
  return finish(out, prior, store.getRocketsForBet(bet));
}
export { default as approved } from '../../src/games/nova-ascent/approved.json';
export * from './comparison';
