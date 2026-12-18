import {
  createNovaRules,
  novaLimits,
  validateNova,
  type NovaParams,
} from '../../src/games/nova-ascent/tuning';
import {
  BET_LEVELS,
  PerceivedGrowthRocketStore,
  TripleRocketOutcomeProvider,
  createRocketMulberry32,
  roundRocketCurrency,
} from '../../src/games/triple-rocket/math';
import type { Result } from './model';

export { novaDefaults, validateNova, type NovaParams } from '../../src/games/nova-ascent/tuning';

function field(key: keyof NovaParams, label: string, hint: string) {
  return { key, label, hint, unit: '%', ...novaLimits[key] };
}

export const novaFields = [
  field('rankPct', 'ความถี่การแตก', 'ปรับน้ำหนัก A K Q J เทียบกับสัญลักษณ์พรีเมียม'),
  field('wildPct', 'คอมโบหลายเส้น', 'เพิ่ม WILD ให้ลุ้นชนะหลายเส้นในรอบเดียว'),
  field('threePayPct', 'รางวัล 3 ตัว', 'เพิ่มค่าจ่าย A K Q J เพื่อให้ยอดรวมมีโอกาสเกินเดิมพัน'),
  field('crystalPct', 'โอกาสเข้าโบนัสต่อผลึก', 'เปอร์เซ็นต์เริ่มต้นของ Hold & Win ต่อผลึกสีเดียวกัน 1 ชิ้น'),
  field('longPayPct', 'รางวัล 4–5 ตัว', 'ปรับค่าจ่ายทุกสัญลักษณ์ที่เรียงติดกัน 4 หรือ 5 ตัว'),
  field('bonusPct', 'เหรียญโบนัสมูลค่าสูง', 'ปรับโอกาสได้เหรียญ 4–15 เท่า โดยคงโอกาสแจ็กพอต'),
];

export function simulateNova(input: unknown, spins: number, seed: number, bet: number): Result {
  const run = simulateNovaBatches(input, spins, seed, bet, spins);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}

// Pause only between complete paid rounds. One RNG and growth store carry
// crystal streaks, pity and simultaneous launches across all batches.
export function* simulateNovaBatches(
  input: unknown,
  spins: number,
  seed: number,
  bet: number,
  batchSize: number,
): Generator<void, Result, void> {
  if (!Number.isInteger(spins) || spins < 1 || spins > 6_000_000) throw new RangeError('Invalid spins');
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new RangeError('Invalid batch size');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid seed');
  if (!BET_LEVELS.some((value) => value === bet)) throw new RangeError('Invalid NOVA ASCENT bet');

  const rules = createNovaRules(validateNova(input));
  const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(seed), rules);
  const store = new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb: rules.baseTriggerProb });
  const histogram = [0, 0, 0, 0, 0, 0];
  const stake = bet * 100;
  let paid = 0,
    aboveBet = 0,
    combo = 0,
    fourPlus = 0,
    fiveBet = 0,
    entries = 0;
  let baseCents = 0,
    bonusCents = 0,
    maxCents = 0;

  for (let i = 0; i < spins; i++) {
    if (i > 0 && i % batchSize === 0) yield;
    const round = engine.spinBase(bet, store);
    if (round.winLines.length >= 2) combo++;
    if (round.winLines.length >= 4) fourPlus++;
    let hold = round.holdAndWinInit;
    if (hold) {
      entries++;
      while (hold.active || hold.pendingWheelSpins) {
        hold = hold.pendingWheelSpins ? engine.spinWheel(hold).state : engine.stepHoldRespin(hold).state;
      }
    }

    // Mirror RocketSession settlement, then sum in cents to avoid drift.
    const base = Math.round(round.baseWin * 100);
    const bonus = Math.round(roundRocketCurrency(bet * (hold?.totalBonusMult ?? 0)) * 100);
    const total = base + bonus;
    baseCents += base;
    bonusCents += bonus;
    maxCents = Math.max(maxCents, total);
    if (total > 0) paid++;
    if (total > stake) aboveBet++;
    if (total >= 5 * stake) fiveBet++;

    const multiple = total / stake;
    const bin =
      multiple === 0 ? 0 : multiple < 1 ? 1 : multiple < 2 ? 2 : multiple < 5 ? 3 : multiple < 20 ? 4 : 5;
    histogram[bin]++;
  }

  return {
    spins,
    seed,
    bet,
    paid,
    aboveBet,
    combo,
    fourPlus,
    fiveBet,
    entries,
    basePayout: baseCents / 100,
    bonusPayout: bonusCents / 100,
    maxWin: maxCents / 100,
    histogram,
  };
}
