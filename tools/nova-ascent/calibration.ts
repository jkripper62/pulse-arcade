// Run with npx.cmd vite-node tools/nova-ascent/calibration.ts
// Natural entries only. A paid round includes every respin and wheel.
import { NOVA_RULES } from '../../src/games/nova-ascent/math';
import {
  DEFAULT_BET,
  PerceivedGrowthRocketStore,
  TripleRocketOutcomeProvider,
  createRocketMulberry32,
  roundRocketCurrency,
  type RocketBaseRules,
} from '../../src/games/triple-rocket/math';

const batchSize = 100_000;
const batchesPerSeed = 20;

// Long batches include the effect of persistent progress in the estimated error.
function summarize(values: number[]) {
  const n = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const squared = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  // Two-sided 95% t critical value for 60 batches.
  return { mean, margin95: 2.001 * Math.sqrt(squared / (n * (n - 1))) };
}

function simulate(label: string, rules?: RocketBaseRules) {
  const entryRates: number[] = [];
  const returns: number[] = [];
  const bonusMultipliers: number[] = [];
  // Galaxy Blast v1 used the original reels and payouts with a 1.60% trigger.
  const baseTriggerProb = rules?.baseTriggerProb ?? 0.016;
  let baseWin = 0,
    paid = 0,
    profit = 0,
    combo = 0,
    fourPlus = 0,
    fiveBet = 0;
  for (let stream = 0; stream < 3; stream++) {
    const seed = (20261230 + Math.imul(stream * 500_000_000, 0x6d2b79f5)) >>> 0;
    const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(seed), rules);
    const store = new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb });
    for (let batch = 0; batch < batchesPerSeed; batch++) {
      const before = bonusMultipliers.length;
      let payout = 0;
      for (let i = 0; i < batchSize; i++) {
        const round = engine.spinBase(DEFAULT_BET, store);
        baseWin += round.baseWin;
        if (round.winLines.length >= 2) combo++;
        if (round.winLines.length >= 4) fourPlus++;
        let hold = round.holdAndWinInit;
        if (hold) {
          while (hold.active || hold.pendingWheelSpins) {
            hold = hold.pendingWheelSpins ? engine.spinWheel(hold).state : engine.stepHoldRespin(hold).state;
          }
          bonusMultipliers.push(hold.totalBonusMult);
        }
        const total = roundRocketCurrency(round.baseWin + DEFAULT_BET * (hold?.totalBonusMult ?? 0));
        payout += total;
        if (total > 0) paid++;
        if (total > DEFAULT_BET) profit++;
        if (total >= 5 * DEFAULT_BET) fiveBet++;
      }
      entryRates.push((100 * (bonusMultipliers.length - before)) / batchSize);
      returns.push((100 * payout) / (batchSize * DEFAULT_BET));
    }
  }
  const spins = entryRates.length * batchSize;
  const pct = (n: number) => (100 * n) / spins;
  const entries = bonusMultipliers.length;
  bonusMultipliers.sort((a, b) => a - b);
  console.log({
    label,
    baseTriggerProb,
    spins,
    entries,
    spinsPerEntry: spins / entries,
    paidPct: pct(paid),
    aboveBetPct: pct(profit),
    fiveBetPct: pct(fiveBet),
    comboPct: pct(combo),
    fourPlusPct: pct(fourPlus),
    entryPct: summarize(entryRates),
    meanBonus: bonusMultipliers.reduce((sum, m) => sum + m, 0) / entries,
    medianBonus: (bonusMultipliers[(entries - 1) >> 1] + bonusMultipliers[entries >> 1]) / 2,
    baseRtpPct: pct(baseWin / DEFAULT_BET),
    rtpPct: summarize(returns),
  });
}

simulate('NOVA ASCENT', NOVA_RULES);
simulate('Previous release (72c4b27)');
