import { fusionDefaults as live, type FusionRules } from '../../../src/games/nova-ascent/fusion';
import {
  ROCKET_ALL_SYMBOLS,
  ROCKET_IDS,
  BET_LEVELS,
  getBuyPassCost,
  isRocketTokenSymbol,
  type RocketReelStripWeights,
} from '../../../src/games/triple-rocket/math';
import { ApiError } from '../core';
import type { Params, Input } from '../model';
import type { Mode } from './meter';

export type Experiment = Input & { mode: Mode };
export const modes = ['base', 'SINGLE_ROCKET', 'TRIPLE_POP'] as const;
export const sizes = [10_000, 100_000, 500_000, 1_000_000, 10_000_000, 100_000_000];
export const choices = (mode: Mode) => (mode === 'base' ? sizes : sizes.slice(0, 4));

type Field = { key: string; min: number; max: number; integer: boolean };
type Group = {
  section: number;
  title: string;
  hint: string;
  columns: string[];
  rows: { name: string; fields: Field[] }[];
};
export const groups: Group[] = [];
export const defaults: Params = {};
function group(section: number, title: string, hint: string, ...columns: string[]) {
  const g: Group = { section, title, hint, columns, rows: [] };
  groups.push(g);
  return (name: string, ...fields: Field[]) => g.rows.push({ name, fields });
}
function field(key: string, value: number, max = 10000, min = 0, integer = false) {
  defaults[key] = value;
  return { key, min, max, integer };
}
function pct(key: string, value: number) {
  return field(key, value * 100, 100);
}
function n(key: string, value: number, max: number, min = 1) {
  return field(key, value, max, min, true);
}
const symbols = ROCKET_ALL_SYMBOLS.filter((s) => s !== 'WHEEL');
const paying = symbols.filter((s) => !isRocketTokenSymbol(s));
const tiers = ['SINGLE_ROCKET', 'TRIPLE_POP'] as const;
const price = [3, 4, 5] as const;
const scale = group(
  1,
  'ความถี่ไลน์และคอมโบ',
  '100% ใช้น้ำหนักเดิม ปรับโอกาสเกิดไลน์ผ่านสัญลักษณ์ทั้งห้ารีล คอมโบนับตั้งแต่สองไลน์ในสปินเดียวกัน',
  'สเกล (%)',
);
scale('WILD', field('wildScale', 100, 500));
scale('A · K · Q · J', field('rankScale', 100, 500));
const weights = group(
  1,
  'น้ำหนักสัญลักษณ์',
  'สุ่มตามสัดส่วนในแต่ละรีลก่อนคิดผลชนะ ตั้งศูนย์เพื่อปิดสัญลักษณ์นั้น',
  ...live.weights.map((_, i) => 'รีล ' + (i + 1)),
);
for (const s of symbols)
  weights(s.replace('ROCKET_', '◆ '), ...live.weights.map((w, i) => field('reel' + i + '_' + s, w[s])));
const pay = group(
  1,
  'ตารางจ่าย 25 ไลน์',
  'ตัวคูณต่อเดิมพันหนึ่งไลน์ (เดิมพันรวม ÷ 25) รวม WILD ที่จ่ายสูงสุดตามกติกาเกม',
  '3 ตัว',
  '4 ตัว',
  '5 ตัว',
);
for (const s of paying) pay(s, ...price.map((k) => field('pay' + k + '_' + s, live.paytable[s][k], 5000)));
const levels = group(
  2,
  'โอกาสปล่อยจรวดต่อผลึก',
  'สุ่มแยกตามสีหลังเก็บแต่ละชิ้น รีเซ็ตเฉพาะสีที่ทำงาน ระดับ 10 ใช้กับทุกชิ้นถัดไปจนเข้าโบนัส',
  'ม่วง %',
  'แดง %',
  'เขียว %',
);
for (let i = 0; i < 10; i++)
  levels(
    'ระดับ ' + (i + 1) + (i === 9 ? '+' : ''),
    ...ROCKET_IDS.map((id, j) => pct(id + (i + 1), live.chances[j][i])),
  );
const prism = group(
  3,
  'PRISM · เหรียญที่ล็อกแล้ว',
  'สุ่มทุกรีสปินที่มีสีม่วง รวมถึงรอบที่ไม่มีเหรียญใหม่ เลือกเหรียญเงินเดิมหนึ่งเป้าหมายหลัก แล้วสุ่มเหรียญอื่นแยกกัน',
  'ค่าทดลอง',
);
prism('โอกาสยิงต่อกระดาน (%)', pct('spark', live.spark));
prism('โอกาสเพิ่มต่อเหรียญ (%)', pct('secondary', live.secondary));
prism('เป้าหมายสูงสุดต่อครั้ง', n('targets', live.targets, 15));
prism('เพดานต่อเหรียญ (× เดิมพัน)', n('cap', live.cap, 5000));
group(
  3,
  'น้ำหนักตัวคูณ',
  'สุ่มใหม่แยกต่อเหรียญที่ถูกเลือก แจ็กพอตไม่รับตัวคูณ',
  '×2',
  '×3',
  '×4',
)('น้ำหนัก', ...live.boostWeights.map((v, i) => field('boost' + i, v)));
group(
  4,
  'VORTEX · จำนวนกระดาน',
  'ใช้เมื่อสีแดงทำงาน ทุกกระดานเริ่มด้วยผลึกชุดเดียวกันแล้วสุ่มรีสปินแยกกัน',
  '1 กระดาน',
  '2 กระดาน',
  '3 กระดาน',
)('น้ำหนัก', ...live.boardWeights.map((v, i) => field('board' + i, v)));
const echo = group(
  5,
  'ECHO · รีสปิน',
  'จำนวนครั้งใช้ทั้งตอนเริ่มและตอนเติมกลับ เงื่อนไขนับเหรียญใหม่ภายในหนึ่งรีสปินของกระดานนั้น',
  'ค่าทดลอง',
);
echo('เริ่มเมื่อไม่มีสีเขียว (ครั้ง)', n('turns', live.turns, 10));
echo('เริ่มเมื่อมีสีเขียว (ครั้ง)', n('echo', live.echo, 10));
echo('โอกาสลงต่อช่องว่าง (%)', pct('land', live.land));
echo('เหรียญใหม่ขั้นต่ำเพื่อเติมกลับ', n('resetAt', live.resetAt, 15));
group(
  6,
  'โอกาสลงเมื่อใกล้เต็ม',
  'เปอร์เซ็นต์ของโอกาสลงต่อช่องที่ตั้งใน ECHO เมื่อเหลือ 5 ช่องขึ้นไปใช้ 100%',
  '1 ช่อง %',
  '2 ช่อง %',
  '3–4 ช่อง %',
)('เหลือช่องว่าง', ...live.taper.map((v, i) => pct('taper' + i, v)));
const coins = group(
  6,
  'มูลค่าและน้ำหนักเหรียญ',
  'คอลัมน์มูลค่าคิดเป็นเท่าของเดิมพัน น้ำหนักสปินปกติและซื้อโบนัสแยกกัน',
  'ปกติ ×',
  'น้ำหนัก',
  'ซื้อ ×',
  'น้ำหนักซื้อ',
);
live.coins.forEach((c, i) => {
  const b = live.buyCoins[i];
  if (c.kind !== b.kind) throw Error('Coin table mismatch');
  const max = c.kind === 'cash' ? 500 : 10000;
  coins(
    c.kind === 'cash' ? 'เหรียญ ' + (i + 1) : c.kind.toUpperCase(),
    field('coin' + i, c.mult, max, 0.01),
    field('weight' + i, c.weight),
    field('buyCoin' + i, b.mult, max, 0.01),
    field('buyWeight' + i, b.weight),
  );
});
group(
  6,
  'GRAND · ครบ 15 ช่อง',
  'จ่ายเพิ่มต่อกระดานที่เต็ม นับครบทุกกระดานแม้เต็มพร้อมกัน',
  '× เดิมพัน',
)('มูลค่ารางวัล', n('grand', live.grand, 50000, 0));
tiers.forEach((tier, i) => {
  const pass = live.passes[tier];
  const buy = group(
    7,
    i ? 'Triple Pop' : 'Single Rocket',
    'กระดาน 0 ใช้กติกา VORTEX จำนวนผลึกต้องไม่น้อยกว่าจำนวนจรวด ค่าซื้อใช้เป็นต้นทุนเฉพาะโหมดนี้',
    'ค่าทดลอง',
  );
  buy('ราคา (× เดิมพัน)', n(tier + 'Cost', getBuyPassCost(1, tier), 5000));
  buy('จรวดที่ทำงาน (สี)', n(tier + 'Ships', pass.ships, 3));
  buy('ผลึกเริ่มต้นต่อกระดาน', n(tier + 'Seeds', pass.seeds, 15));
  buy('จำนวนกระดานกำหนดเอง', n(tier + 'Boards', pass.boards, 3, 0));
});

const fields = groups.flatMap((g) => g.rows.flatMap((r) => r.fields));
const bad = (message: string): never => {
  throw new ApiError(400, message);
};
export function validate(data: unknown): Experiment {
  if (!data || typeof data !== 'object' || Object.keys(data).sort().join() !== 'bet,mode,params,seed,spins')
    return bad('ข้อมูลการทดลองไม่ครบหรือมีข้อมูลส่วนเกิน');
  const { mode, params, spins, seed, bet } = data as Experiment;
  if (
    !modes.includes(mode) ||
    !choices(mode).includes(spins) ||
    !BET_LEVELS.some((b) => b === bet) ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    return bad('ตรวจสอบโหมด จำนวนรอบ เดิมพัน และค่า Seed');
  if (
    !params ||
    typeof params !== 'object' ||
    Array.isArray(params) ||
    Object.keys(params).length !== fields.length
  )
    return bad('กรุณาโหลดชุดตัวแปรล่าสุด');
  for (const { key, min, max, integer } of fields) {
    const v = params[key];
    if (
      !Object.hasOwn(params, key) ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (integer && !Number.isInteger(v))
    )
      return bad('ตรวจค่า ' + key + ' ให้อยู่ในช่วง ' + min + ' ถึง ' + max);
  }
  const rules = toRules(params);
  if (rules.weights.some((w) => !symbols.some((s) => w[s] > 0))) return bad('ทุกรีลต้องมีน้ำหนักสัญลักษณ์มากกว่าศูนย์');
  if (!rules.boostWeights.some(Boolean) || !rules.boardWeights.some(Boolean))
    return bad('ตัวคูณและจำนวนกระดานต้องมีน้ำหนักรวมมากกว่าศูนย์');
  for (const table of [rules.coins, rules.buyCoins]) {
    if (!table.some((c) => c.weight > 0)) return bad('น้ำหนักรวมของเหรียญแต่ละโหมดต้องมากกว่าศูนย์');
    if (table.some((c) => c.kind === 'cash' && c.weight && c.mult > rules.cap))
      return bad('เพดาน PRISM ต่ำกว่ามูลค่าเหรียญเงินเริ่มต้น');
  }
  for (const tier of tiers)
    if (rules.passes[tier].ships > rules.passes[tier].seeds)
      return bad('จำนวนผลึกต้องไม่น้อยกว่าจำนวนสีของจรวดที่ทำงาน');
  return { mode, params, spins, seed, bet };
}

// Convert UI percentages once per batch. Keep untouched fractional weights
// and probabilities at their original precision even in a partial trial.
export function toRules(p: Params): FusionRules {
  const prob = (key: string, value: number) => (p[key] === defaults[key] ? value : p[key] / 100);
  const weights = live.weights.map((column, i) => {
    const w = { ...column };
    for (const s of symbols) {
      const scale = s === 'WILD' ? p.wildScale : ['A', 'K', 'Q', 'J'].includes(s) ? p.rankScale : 100;
      w[s] = p['reel' + i + '_' + s] * (scale / 100);
    }
    return w;
  }) as unknown as RocketReelStripWeights;
  const paytable = { ...live.paytable };
  for (const s of paying) paytable[s] = { 3: p['pay3_' + s], 4: p['pay4_' + s], 5: p['pay5_' + s] };
  const pass = (tier: (typeof tiers)[number]) => ({
    ships: p[tier + 'Ships'],
    seeds: p[tier + 'Seeds'],
    boards: p[tier + 'Boards'],
  });
  return {
    weights,
    paytable,
    chances: live.chances.map((levels, j) => levels.map((v, i) => prob(ROCKET_IDS[j] + (i + 1), v))),
    coins: live.coins.map((c, i) => ({ ...c, mult: p['coin' + i], weight: p['weight' + i] })),
    buyCoins: live.buyCoins.map((c, i) => ({ ...c, mult: p['buyCoin' + i], weight: p['buyWeight' + i] })),
    spark: prob('spark', live.spark),
    secondary: prob('secondary', live.secondary),
    cap: p.cap,
    targets: p.targets,
    boostWeights: live.boostWeights.map((_, i) => p['boost' + i]),
    boardWeights: live.boardWeights.map((_, i) => p['board' + i]),
    turns: p.turns,
    echo: p.echo,
    resetAt: p.resetAt,
    land: prob('land', live.land),
    taper: live.taper.map((v, i) => prob('taper' + i, v)),
    grand: p.grand,
    passes: { SINGLE_ROCKET: pass('SINGLE_ROCKET'), TRIPLE_POP: pass('TRIPLE_POP') },
  };
}
