import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  GRAND_WHEEL_WEDGES,
  JACKPOT_MULTS,
  ROCKET_ALL_SYMBOLS,
  getBuyPassCost,
  type GrandWheelSpinResult,
  type RocketBuyPassTier,
  type RocketDirectorTrigger,
  type RocketId,
  type RocketVisualState,
} from '../triple-rocket/math';
import { wheelAngle, bonusBeat } from '../triple-rocket/presentation';
import { reduceMotion, now, wheelState, fmt, type Director } from './director';
import type { NovaSound } from './sound';
import type { NovaSession } from './session';
import type { TriadVault } from './triad';
import { crystalChance, type FusionVault } from './fusion';
import { sample } from './approved.json';
import { NOVA_CRYSTAL_CHANCE, NOVA_RULES } from './math';
import { FlightTitle } from './WinShow';
import './blastRewards.css';
import './fusionBase.css';

const chance = (100 * NOVA_CRYSTAL_CHANCE).toFixed(2) + '%';
const spinCount = sample.spins.toLocaleString('en-US');
const bonusInterval = Math.round(sample.spinsPerEntry);
const demoRtp = Math.round(sample.rtpPct);
const payRows = ROCKET_ALL_SYMBOLS.map((id) => ({ id, payouts: NOVA_RULES.paytable[id] })).filter(
  ({ payouts }) => payouts[3] > 0,
);

export type Panel = 'rules' | 'buy' | 'auto' | 'director' | 'funds';
export function Plaque({
  children,
  onClick,
  disabled,
  accent,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  accent?: boolean;
  label?: string;
}) {
  return (
    <button
      className={accent ? 'na-plaque na-bright' : 'na-plaque'}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
    >
      <i className="na-bezel" aria-hidden />
      <span>{children}</span>
    </button>
  );
}

export function Dialog({
  title,
  close,
  children,
  language,
}: {
  language?: ReactNode;
  title: string;
  close?: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="na-modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
    >
      <header>
        {language}
        <h2>{title}</h2>
        {close && (
          <button onClick={close} aria-label="Close">
            ×
          </button>
        )}
      </header>
      {children}
    </dialog>
  );
}

export const cues: [RocketDirectorTrigger, string][] = [
  ['STAGE_3_ALL', 'Full power'],
  ['POP_SINGLE_PURPLE', 'Launch Prism'],
  ['TRIPLE_POP', 'Triple Launch'],
  ['GRAND_WHEEL', 'Eclipse Wheel'],
  ['GRAND_15_OF_15', 'Grand · 15/15'],
];

export function BuyPass({
  bet,
  th,
  buy,
  fusion,
}: {
  bet: number;
  th: boolean;
  buy: (tier: RocketBuyPassTier) => void;
  fusion?: boolean;
}) {
  if (fusion) {
    return (
      <div className="na-buy na-fusion-buy">
        <p>
          {th
            ? 'เข้า Hold & Win ทันที ผลึกสะสมของยานทั้งสามยังอยู่ครบ'
            : 'Enter Hold & Win now. Keep all your saved crystals.'}
        </p>
        <section>
          <b>{th ? 'สุ่ม 1 พลัง · 80×' : 'ONE RANDOM POWER · 80×'}</b>
          <p>
            {th
              ? 'ยานทั้งสามมีโอกาสเท่ากัน เริ่มด้วย 1 เหรียญต่อกระดาน'
              : 'Each ship is equally likely. Start with one coin per board.'}
          </p>
          <Plaque accent onClick={() => buy('SINGLE_ROCKET')}>
            {th ? 'ซื้อ' : 'BUY'} {fmt(getBuyPassCost(bet, 'SINGLE_ROCKET'))}
          </Plaque>
        </section>
        <section>
          <b>{th ? 'ครบ 3 พลัง · 200×' : 'ALL THREE POWERS · 200×'}</b>
          <p>
            {th
              ? 'รับ 3 กระดานแน่นอน เริ่มกระดานละ 3 เหรียญและ 4 รีสปิน พร้อมพลังคูณเหรียญ'
              : 'Get three boards with coin boosts, three starting coins and four respins on each.'}
          </p>
          <Plaque accent onClick={() => buy('TRIPLE_POP')}>
            {th ? 'ซื้อ' : 'BUY'} {fmt(getBuyPassCost(bet, 'TRIPLE_POP'))}
          </Plaque>
        </section>
        <small>
          {th ? 'ราคาเป็นเครดิตทดลอง คิดจากเดิมพัน ' : 'Prices in demo credits at a bet of '}
          {fmt(bet)}
        </small>
      </div>
    );
  }
  return (
    <div className="na-buy">
      <p>
        {th
          ? 'ซื้อตั๋วเพื่อเข้า Hold & Win ทันที พลังที่สะสมไว้คงเดิม เหรียญเครดิตมูลค่าสูงมีโอกาสออกมากกว่าในโบนัสจากการหมุนปกติ'
          : 'Enter Hold & Win now and keep your saved ship stages. High-value cash coins are more common here than in bonuses from regular spins.'}
      </p>
      {(['SINGLE_ROCKET', 'TRIPLE_POP'] as const).map((tier, i) => (
        <section key={tier}>
          <b>{i ? 'TRIPLE LAUNCH · 200×' : th ? 'สุ่มหนึ่งพลัง · 80×' : 'ONE RANDOM POWER · 80×'}</b>
          <Plaque accent onClick={() => buy(tier)}>
            {th ? 'ซื้อ' : 'BUY'} {getBuyPassCost(bet, tier).toLocaleString()}
          </Plaque>
        </section>
      ))}
    </div>
  );
}

function LinePayouts({ th }: { th: boolean }) {
  return (
    <>
      <h3>To The Moon · 5×3</h3>
      <p>
        {th
          ? '25 เส้นจ่ายจากซ้าย คูณตามเดิมพันต่อเส้น (เดิมพันรวม ÷ 25) WILD แทนตัวจ่ายปกติ'
          : '25 lines pay from the left. Multiply each payout by the line bet (total bet ÷ 25). WILD substitutes for paying symbols.'}
      </p>
      <table>
        <thead>
          <tr>
            <th>{th ? 'สัญลักษณ์' : 'Symbol'}</th>
            <th>3</th>
            <th>4</th>
            <th>5</th>
          </tr>
        </thead>
        <tbody>
          {payRows.map(({ id, payouts }) => (
            <tr key={id}>
              <td>
                <SymbolName id={id} th={th} />
              </td>
              <td>{payouts[3]}</td>
              <td>{payouts[4]}</td>
              <td>{payouts[5]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {th
          ? 'เลขคอมโบคือจำนวนเส้นที่ชนะ ยอดที่แสดงเป็นรางวัลรวมก่อนหักเดิมพัน'
          : 'The combo count shows how many lines paid. The amount is their total before subtracting the bet.'}
      </p>
    </>
  );
}

type FusionProgress = Pick<FusionVault, 'counts'> & Partial<Pick<FusionVault, 'purple'>>;

function FusionGuide({ th, fusion }: { th: boolean; fusion: FusionProgress }) {
  const powers = [
    {
      name: 'PRISM',
      text: th
        ? 'ทุกรีสปินมีโอกาสคูณเหรียญเงินหลายช่องด้วย ×2, ×3 หรือ ×4 คูณซ้ำได้ถึง 500 เท่าของเดิมพันต่อเหรียญ ยกเว้นแจ็กพอต'
        : 'Each respin may boost several cash coins by ×2, ×3 or ×4. Repeat boosts can reach 500× the bet per coin. Jackpots are excluded.',
    },
    {
      name: 'VORTEX',
      text: th
        ? 'สุ่มจำนวนกระดานครั้งเดียว มีโอกาสได้ 1 กระดาน 20%, 2 กระดาน 50% และ 3 กระดาน 30% หากแดงไม่ทำงานจะมี 1 กระดาน'
        : 'Roll once for one board (20%), two (50%) or three (30%). Without Vortex, play one board.',
    },
    {
      name: 'ECHO',
      text: th
        ? 'เพิ่มรีสปินจาก 3 เป็น 4 ครั้งต่อกระดาน ทั้งตอนเริ่มและเมื่อได้เหรียญใหม่'
        : 'Start with four respins per board instead of three. Each new lock restores all four on that board.',
    },
  ];
  return (
    <div className="na-rules na-fusion-guide">
      <h3>{th ? 'ลุ้นปล่อยยานอย่างไร' : 'How ships launch'}</h3>
      <p>
        {th
          ? 'ผลึกแต่ละชิ้นมีโอกาสปล่อยยานสีเดียวกัน สะสมแยกตามสีและยอดเดิมพัน ยานออกได้ทุกระดับและออกพร้อมกันได้ทั้ง 3 ลำ'
          : 'Each crystal rolls for its own ship. Progress is separate for each color and bet. Any level can launch, and all three ships can launch together.'}
      </p>
      <p className="na-max-rule">
        <strong>{th ? 'MAX ไม่การันตีปล่อยยาน' : 'MAX does not guarantee a launch'}</strong>
        {th
          ? 'โอกาสเริ่มที่ 1% สำหรับผลึกชิ้นแรก เพิ่มตามจำนวนที่สะสมจนถึง MAX ที่ 10 ชิ้นขึ้นไป โอกาสสูงสุดคือ 3% ต่อชิ้น รีเซ็ตเฉพาะสีที่ปล่อยยาน'
          : 'The first crystal has a 1% chance, rising to 3% per matching crystal from the tenth onward. Only launched colors reset.'}
      </p>
      <h3>{th ? 'ผลึกสะสมที่เดิมพันนี้' : 'Crystals at this bet'}</h3>
      <p>
        {th
          ? 'จำนวนผลึกและโอกาสปล่อยยานเมื่อได้ผลึกสีเดียวกันชิ้นถัดไป'
          : 'Crystals collected and launch chance on the next matching crystal.'}
      </p>
      <div className="na-fusion-charge">
        {powers.map(({ name }, i) => (
          <div key={name}>
            <i className="na-prize-tile" aria-hidden />
            <b>{name}</b>
            <strong>{fmt(fusion.counts[i])}</strong>
            <span>{(100 * crystalChance(fusion.counts[i] + 1)).toFixed(2)}%</span>
          </div>
        ))}
      </div>
      {fusion.purple && fusion.purple.length > 0 && (
        <p>
          {th ? 'ตัวคูณเส้นจ่ายเดิมที่ยังเหลือ ' : 'Remaining legacy line multipliers '}
          {fusion.purple.map((p) => '×' + p.mult).join(' → ')}
        </p>
      )}
      <h3>{th ? 'พลังของยานแต่ละสี' : 'Ship powers'}</h3>
      <dl>
        {powers.map(({ name, text }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <h3>{th ? 'โบนัสล็อกเหรียญ' : 'HOLD & WIN'}</h3>
      <p>
        {th
          ? 'มูลค่าบนผลึกจ่ายเมื่อเข้าโบนัสเท่านั้น ผลึกทุกชิ้นในสปินที่เข้าโบนัสจะกลายเป็นเหรียญตำแหน่งและมูลค่าเดียวกันทุกกระดาน เริ่มที่ 3 รีสปิน หรือ 4 เมื่อ ECHO ทำงาน'
          : 'Crystal amounts pay only in the bonus. Crystals on the triggering spin become matching coins on every board. Start with 3 respins, or 4 with ECHO.'}
      </p>
      <p>
        {th
          ? 'กด SPIN หมุนทุกกระดานที่ยังเล่นอยู่พร้อมกัน หรือเลือก AUTO เหรียญใหม่ล็อกช่องและคืนรีสปินเต็มเฉพาะกระดานนั้น ถ้าไม่มีเหรียญใหม่จะลด 1 ครั้ง แม้ได้ตัวคูณ กระดานหยุดเมื่อหมดรอบหรือเต็ม 15 ช่อง'
          : 'Tap SPIN for all active boards or choose AUTO. A new coin locks in place and refills that board’s respins. Without a new coin, lose one respin even if a boost lands. Each board stops at zero respins or 15 locked coins.'}
      </p>
      <p>
        {th
          ? 'เมื่อทุกกระดานจบ รับมูลค่าเหรียญทั้งหมดพร้อม GRAND เพิ่ม 5,000 เท่าของเดิมพันต่อกระดานที่เต็ม'
          : 'When all boards finish, collect every coin plus an extra 5,000× the bet for each full board.'}
      </p>
      <div className="na-fusion-jackpots">
        {(['MINI', 'MINOR', 'MAJOR', 'GRAND'] as const).map((id) => (
          <b key={id}>
            {id}
            <span>{fmt(JACKPOT_MULTS[id])}×</span>
          </b>
        ))}
      </div>
      <h3>{th ? 'ซื้อบัตร' : 'BUY PASS'}</h3>
      <p>
        {th
          ? '80× สุ่มยาน 1 ลำ โอกาสเท่ากัน เริ่มกระดานละ 1 เหรียญ ส่วน 200× เปิดทั้งสามพลังและ 3 กระดาน เริ่มกระดานละ 3 เหรียญ ทั้งสองแบบเก็บผลึกสะสมไว้ครบ'
          : '80× selects one random ship with equal odds and one coin per board. 200× gives all powers, three boards and three coins per board. Both passes keep your saved crystals.'}
      </p>
      <LinePayouts th={th} />
      <p>{th ? 'เกมนี้ใช้เครดิตทดลอง' : 'This game uses demo credits.'}</p>
    </div>
  );
}

export function Rules({
  th,
  growth,
  vault,
  fusion,
}: {
  th: boolean;
  growth: Record<RocketId, RocketVisualState>;
  vault?: TriadVault;
  fusion?: FusionProgress;
}) {
  if (fusion) return <FusionGuide th={th} fusion={fusion} />;
  return (
    <div className="na-rules">
      <LinePayouts th={th} />
      {vault ? (
        <>
          <h3>{th ? 'ผลึกของยาน · เดิมพันนี้' : 'SHIP CRYSTALS · THIS BET'}</h3>
          <div className="na-key">
            {['PRISM', 'VORTEX', 'ECHO'].map((name, i) => (
              <b key={name}>
                {name} {vault.counts[i]}/12{vault.badges[i] ? ' ★' : ''}
                {vault.reserve[i] ? ' +' + vault.reserve[i] : ''}
              </b>
            ))}
          </div>
          <p>
            {th
              ? 'สะสมตามสีและเดิมพัน ไอพ่นเต็มที่ 10 ชิ้น พร้อมทะยานที่ 11 และรับรางวัลแน่นอนที่ 12 ชิ้น ยานที่รับไปแล้วติดดาว เก็บผลึกเพิ่มไว้ใช้เมื่อครบสามดาว'
              : 'At each bet, 10 crystals give full thrust, 11 arm the ship and 12 award its power. A star marks a collected ship. Extra crystals carry over when all three have stars.'}
          </p>
          <p>
            {th
              ? 'ม่วง · คูณรางวัลเส้นจ่ายของสปินเดียว ×2–×25 ถ้าไม่ชนะ เก็บตัวคูณไว้ใช้ครั้งละหนึ่งสิทธิ์ตามลำดับ รวมถึงฟรีสปิน'
              : 'Purple · ×2–×25 on one spin’s line wins. When there is no win, save the multiplier for the next winning spin, including free spins. Oldest first, one at a time.'}
          </p>
          {vault.purple.length > 0 && (
            <p>
              {th ? 'พร้อมใช้ ' : 'Ready '}
              {vault.purple.map((p) => '×' + p.mult).join(' → ')}
            </p>
          )}
          <p>
            {th
              ? 'แดง · หมุนหาจำนวนกระดาน 1–3 ครั้งเดียว เลือกพลิกเหรียญครบทั้ง 9 เหรียญต่อกระดาน หรือเปิดทั้งหมดในกระดานนี้'
              : 'Red · Spin once for 1–3 boards. Flip all nine coins in any order or open all remaining coins on this board.'}
          </p>
          <p>
            {th
              ? 'เขียว · หมุนรับฟรีสปิน 10–20 ครั้ง ไม่หักเครดิต เก็บผลึกได้ตามเดิม รับโบนัสที่สะสมครบเมื่อจบชุด'
              : 'Green · Spin for 10–20 free spins at no charge. Keep collecting crystals and receive any new rewards after the series.'}
          </p>
          <p>
            {th
              ? 'รับรางวัลตามลำดับม่วง แดง เขียว แล้วจึงเข้า Hold & Win หากได้สัญลักษณ์วงล้ออย่างน้อย 3 ตัว ซื้อบัตรเข้า Hold & Win ได้โดยไม่ใช้ผลึก'
              : 'Resolve purple, red, then green. Three or more wheel symbols enter Hold & Win last. Buy Pass enters it directly without spending crystals.'}
          </p>
          <h3>HOLD & WIN</h3>
        </>
      ) : (
        <>
          <h3>TRIPLE LAUNCH</h3>
          <p>{th ? 'ผลึกที่บันทึกไว้สำหรับเดิมพันนี้' : 'Crystals saved at this bet'}</p>
          <div className="na-key">
            <b>PRISM · {growth.purple.streak}</b>
            <b>VORTEX · {growth.red.streak}</b>
            <b>ECHO · {growth.green.streak}</b>
          </div>
          <p>
            {th
              ? 'ผลึกสีเดียวกัน 0–1 ชิ้น ยานอยู่ระดับ 1 ไม่มีไฟ ระดับ 2–9 ไอพ่นแรงขึ้นทีละขั้น ตั้งแต่ 10 ชิ้นขึ้นไปไอพ่นเต็มกำลัง ยานออกตัวได้ทุกระดับ และ MAX ไม่รับประกันโบนัสในรอบถัดไป'
              : 'At 0–1 matching crystals the engine is cold. Levels 2–9 increase thrust. From 10 crystals the flame stays at MAX. Ships can launch at any level. MAX does not guarantee a bonus on the next spin.'}
          </p>
          <p>
            {th
              ? `แยกผลึกตามสีและเดิมพัน โอกาสเริ่ม ${chance} ต่อผลึก เพิ่มหลังพลาด 99 ชิ้นสีเดียวกัน เปิดแน่นอนที่ชิ้นที่ 137 หากยังไม่เปิด รีเซ็ตเฉพาะสีที่เปิด ยอดเครดิตและการเสียไม่ส่งผลต่อการสุ่ม`
              : `Per color and bet, odds start at ${chance} per crystal, rise after 99 misses and reach 100% on crystal 137. Only triggered colors reset. Balance and losses never affect odds.`}
          </p>
          <p>
            {th
              ? 'เมื่อสีหนึ่งเปิด สีอื่นที่ลงพร้อมกันและยังไม่เปิดมีโอกาสเพิ่มอีก 24% ต่อสี รวมพลังได้ทั้งสามสี กงล้อ 3 ตัวขึ้นไปเปิดพลังสีแดงด้วย'
              : 'When a color activates, other landed colors still inactive get one extra 24% chance each. All three can combine. Three or more wheels also activate red.'}
          </p>
          <p>
            {th
              ? 'ม่วงเพิ่มมูลค่า ×2 หรือ ×3 · แดงดูดเหรียญและเปิดกงล้อ · เขียวคืน 4 รีสปิน'
              : 'Purple boosts ×2 or ×3 · Red unlocks Collector and Eclipse Wheel · Green restores four respins.'}
          </p>
          <h3>HOLD & WIN</h3>
        </>
      )}
      <p>
        {th
          ? 'กด SPIN เองทุกครั้ง หรือเลือก AUTO เหรียญที่ลงจะล็อกและคืนสิทธิ์ 3 ครั้ง (เขียว 4) เต็ม 15 ช่องได้ GRAND 5,000× เพิ่ม กงล้อต้องกดเองทุกครั้ง ช่อง ×2 เพิ่มเหรียญเงินและบูสต์ รวม Collector เฉพาะเมื่อครบสามสี จำกัด 500× ต่อเหรียญ'
          : 'Tap SPIN for each respin or opt into AUTO. Each new lock restores 3 respins (4 with green). Fill 15 cells for an extra 5,000× GRAND. Tap each wheel manually. ×2 doubles cash and boost coins, plus collectors in Triple Launch, capped at 500× per coin.'}
      </p>
      <p>
        {vault
          ? th
            ? 'พรีวิว · เครดิตทดลอง · ใช้น้ำหนักรางวัลชุดทดสอบ'
            : 'Preview · Demo credits · Trial prize weights'
          : th
            ? `เครดิตทดลอง · ความผันผวนสูง · จำลองการหมุนปกติ ${spinCount} รอบ เดิมพันรอบละ ${sample.bet} เครดิต รวมรีสปินและวงล้อ ไม่รวมการซื้อโบนัส เข้าโบนัสเฉลี่ย 1 ใน ${bonusInterval} รอบ อัตราจ่ายคืน (RTP) ประมาณ ${demoRtp}% ผลแต่ละครั้งอาจต่างกัน`
            : `Demo credits · High volatility · In ${spinCount} simulated base spins with a bet of ${sample.bet}, bonuses averaged once every ${bonusInterval} spins and RTP was about ${demoRtp}%. Includes respins and wheels. Excludes Buy Pass. Individual results vary.`}
      </p>
    </div>
  );
}

const captions: Record<string, [string, string]> = {
  DRUM: ['Crown', 'มงกุฎ'],
  FAN: ['Hourglass', 'นาฬิกาทราย'],
  FROG: ['Compass', 'เข็มทิศ'],
  ENVELOPE: ['Ruby', 'ทับทิม'],
};
// Coordinates use the centres of the pay faces in the same atlas as the reels.
const symbolPositions: Record<string, string> = {
  A: '1% 2%',
  DRUM: '26% 2%',
  ENVELOPE: '50% 2%',
  K: '74.5% 2%',
  FAN: '99% 2%',
  FROG: '26% 50%',
  WILD: '50% 50%',
  Q: '1% 98%',
  J: '50% 98%',
};
function SymbolName({ id, th }: { id: string; th: boolean }) {
  return (
    <b>
      <i className="na-prize-tile" style={{ backgroundPosition: symbolPositions[id] }} aria-hidden />
      {captions[id]?.[th ? 1 : 0] ?? id}
    </b>
  );
}

export function Wheel({
  session,
  th,
  dir,
  sound,
  count,
  collect,
  onError,
}: {
  session: Pick<NovaSession, 'demo' | 'wheel'>;
  th: boolean;
  dir: Director;
  sound: NovaSound;
  count: number;
  collect: (total: number, state: GrandWheelSpinResult['state']) => void;
  onError: () => void;
}) {
  const [won, setWon] = useState<GrandWheelSpinResult>();
  const [turning, setTurning] = useState(false);
  const total = useRef(0),
    frame = useRef(0),
    skip = useRef(false),
    busy = useRef(false),
    collected = useRef(false);
  useEffect(() => {
    const display = wheelState();
    dir.wheel = display;
    sound.voice('wheel');
    return () => {
      cancelAnimationFrame(frame.current);
      if (dir.wheel === display) dir.wheel = undefined;
    };
  }, [dir, sound]);
  async function spin() {
    const dial = dir.wheel;
    if (!dial || busy.current) return;
    busy.current = true;
    setTurning(true);
    sound.start();
    sound.wheelLaunch();
    const settled = await session.wheel();
    if (dir.wheel !== dial) return;
    total.current = settled.total;
    const { result } = settled;
    const start = now(),
      duration = 8 * bonusBeat,
      still = reduceMotion();
    const n = GRAND_WHEEL_WEDGES.length;
    let last = 0;
    const tick = () => {
      if (dir.wheel !== dial) return;
      const t = now();
      const elapsed = skip.current || still ? duration : Math.min(duration, Math.max(0, t - start));
      dial.angle = wheelAngle(elapsed, result.wedgeIndex, n);
      if (elapsed >= duration) {
        dial.won = result.wedgeIndex;
        dir.pulse = t;
        sound.wheelResult(result.wedge.tier, result.addedMult);
        if (result.wedge.tier === 'GRAND') dir.storm = t;
        setWon(result);
        return;
      }
      const part = Math.floor((dial.angle * n) / 360 + 0.5);
      if (part !== last) {
        last = part;
        dial.tick = t;
        sound.tick(elapsed / duration);
      }
      frame.current = requestAnimationFrame(tick);
    };
    tick();
  }
  const label = won
    ? th
      ? 'รับรางวัล'
      : 'COLLECT'
    : turning
      ? th
        ? 'ดูผล'
        : 'REVEAL'
      : th
        ? 'หมุนวงล้อ'
        : 'SPIN WHEEL';
  function action() {
    if (won) {
      if (!collected.current) {
        collected.current = true;
        collect(total.current, won.state);
      }
    } else if (turning) skip.current = true;
    else void spin().catch(onError);
  }
  return (
    <section className="na-wheel" role="dialog" aria-label="Eclipse Wheel" data-result={!!won}>
      <header>
        <small>
          {session.demo ? 'DEMO · ' : ''}
          {th ? 'เหลือ ' + count + ' ครั้ง' : count + (count === 1 ? ' SPIN LEFT' : ' SPINS LEFT')}
        </small>
        <h2>
          <FlightTitle text="ECLIPSE WHEEL" />
        </h2>
      </header>
      <button type="button" aria-label={label} className="na-wheel-hit" onClick={action} tabIndex={-1} />
      <footer>
        <strong role="status">
          {won && (
            <>
              <span>
                {won.wedge.kind === 'upgrade_all'
                  ? th
                    ? 'บูสต์ ×2'
                    : '×2 BOOST'
                  : th
                    ? won.wedge.labelTh
                    : won.wedge.labelEn}
              </span>
              <b>+{fmt(won.addedMult * won.state.bet)}</b>
            </>
          )}
        </strong>
        <Plaque accent onClick={action}>
          {label}
        </Plaque>
      </footer>
    </section>
  );
}
