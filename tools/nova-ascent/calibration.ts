// Run with npx.cmd vite-node tools/nova-ascent/calibration.ts
// Compare natural entries only. One paid round includes every respin and wheel.
import { NOVA_CRYSTAL_CHANCE } from '../../src/games/nova-ascent/session';
import {
  DEFAULT_BET,
  PerceivedGrowthRocketStore,
  ROCKET_TRIGGER_CONFIG,
  TripleRocketOutcomeProvider,
  createRocketMulberry32,
} from '../../src/games/triple-rocket/math';

const batchSize = 100_000;
const batchesPerSeed = 40;

// Each batch is long compared with the per-ship streak, so the estimated error
// includes the effect of persistent progress instead of assuming iid spins.
function summarize(values: number[]) {
  const n = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const squared = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return { mean, se: Math.sqrt(squared / (n * (n - 1))) };
}

function simulate(baseTriggerProb: number, firstStream: number) {
  const entryRates: number[] = [];
  const returns: number[] = [];
  let entries = 0;
  let baseWin = 0;
  for (let stream = firstStream; stream < firstStream + 3; stream++) {
    // Advance Mulberry32 by 500 million draws between independent runs.
    const seed = (20261218 + Math.imul(stream * 500_000_000, 0x6d2b79f5)) >>> 0;
    const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(seed));
    const store = new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb });
    for (let batch = 0; batch < batchesPerSeed; batch++) {
      const before = entries;
      let payout = 0;
      for (let i = 0; i < batchSize; i++) {
        const round = engine.spinBase(DEFAULT_BET, store);
        payout += round.baseWin;
        baseWin += round.baseWin;
        let hold = round.holdAndWinInit;
        if (!hold) continue;
        entries++;
        while (hold.active || hold.pendingWheelSpins) {
          hold = hold.pendingWheelSpins ? engine.spinWheel(hold).state : engine.stepHoldRespin(hold).state;
        }
        payout += DEFAULT_BET * hold.totalBonusMult;
      }
      entryRates.push(100 * (entries - before) / batchSize);
      returns.push(100 * payout / (batchSize * DEFAULT_BET));
    }
  }
  const spins = entryRates.length * batchSize;
  const rate = summarize(entryRates);
  const rtp = summarize(returns);
  // 1.98 is the two-sided 95% t critical value for 120 batches.
  console.log({
    baseTriggerProb, spins, entries, spinsPerEntry: spins / entries,
    entryPct: rate.mean, entryMargin95: 1.98 * rate.se,
    baseRtpPct: 100 * baseWin / (spins * DEFAULT_BET),
    rtpPct: rtp.mean, rtpMargin95: 1.98 * rtp.se,
  });
  return rate;
}

const baseline = simulate(ROCKET_TRIGGER_CONFIG.baseTriggerProb, 0);
const nova = simulate(NOVA_CRYSTAL_CHANCE, 3);
const ratio = nova.mean / baseline.mean;
const relativeError = Math.hypot(nova.se / nova.mean, baseline.se / baseline.mean);
console.log({ increasePct: 100 * (ratio - 1), margin95: 100 * 1.98 * ratio * relativeError });
