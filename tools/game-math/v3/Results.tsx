import { useState } from 'react';
import type { Stats } from './meter';
import type { Experiment } from './settings';

export const num = (n: number, d = 0) =>
  Number.isFinite(n)
    ? n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
    : '—';
type Metric = [string, (s: Stats) => number, string?, number?];
const pct = (v: number, total: number) => (v * 100) / total;
const rtp = (s: Stats) => pct(s.totalCents, s.costCents);
const vol = (s: Stats) => Math.sqrt(Math.max(0, s.sumSquaredX / s.spins - (rtp(s) / 100) ** 2));
const overview: Metric[] = [
  ['RTP รวม', rtp, '%'],
  ['ผลตอบแทนสุทธิ (ROI)', (s) => rtp(s) - 100, '%'],
  ['RTP ไลน์', (s) => pct(s.baseCents, s.costCents), '%'],
  ['RTP โบนัส', (s) => pct(s.bonusCents, s.costCents), '%'],
  ['ได้รางวัล', (s) => pct(s.paid, s.spins), '%'],
  ['ได้มากกว่าต้นทุน', (s) => pct(s.above, s.spins), '%'],
  ['เท่าทุน', (s) => pct(s.equal, s.spins), '%'],
  ['ชนะอย่างน้อย 5 เท่า', (s) => pct(s.fiveBet, s.spins), '%'],
  ['ได้รางวัลจากไลน์', (s) => pct(s.lineHit, s.spins), '%'],
  ['คอมโบ 2 ไลน์ขึ้นไป', (s) => pct(s.combo, s.spins), '%'],
  ['คอมโบ 4 ไลน์ขึ้นไป', (s) => pct(s.fourPlus, s.spins), '%'],
  ['เข้าโบนัส', (s) => pct(s.entries, s.spins), '%', 4],
  ['รอบต่อโบนัส', (s) => s.spins / s.entries, ' รอบ', 2],
  ['โบนัสทั้งหมด', (s) => s.entries],
  ['สีเดียว', (s) => s.masks[1] + s.masks[2] + s.masks[4]],
  ['สองสีพร้อมกัน', (s) => s.masks[3] + s.masks[5] + s.masks[6]],
  ['สามสีพร้อมกัน', (s) => s.masks[7]],
  ['กระดานต่อโบนัส', (s) => s.boards / s.entries, '', 3],
  ['รีสปินต่อกระดาน', (s) => s.turns / s.boards, '', 2],
  ['ผันผวน (SD)', vol, '×'],
  ['รางวัลสูงสุดที่พบ', (s) => (s.maxCents * s.spins) / s.costCents, '×'],
];
const colors = ['', 'ม่วง', 'แดง', 'ม่วง + แดง', 'เขียว', 'ม่วง + เขียว', 'แดง + เขียว', 'สามสี'];
const rockets: Metric[] = [
  ...['PRISM', 'VORTEX', 'ECHO'].flatMap((name, i): Metric[] => [
    ['ผลึก ' + name, (s) => s.crystals[i]],
    ['เปิด ' + name + ' ทุกชุดสี', (s) => s.masks.reduce((v, x, k) => v + (k & (1 << i) ? x : 0), 0)],
  ]),
  ...colors.slice(1).flatMap((name, i): Metric[] => [
    [name + ' · จำนวนครั้ง', (s) => s.masks[i + 1]],
    [name + ' · สัดส่วนโบนัส', (s) => pct(s.masks[i + 1], s.entries), '%', 4],
    [name + ' · RTP', (s) => pct(s.maskCents[i + 1], s.costCents), '%', 4],
  ]),
];
const boards: Metric[] = [
  ...[1, 2, 3].flatMap((n, i): Metric[] => [
    [n + ' กระดาน · ครั้ง', (s) => s.boardCounts[i]],
    [n + ' กระดาน · สัดส่วน', (s) => pct(s.boardCounts[i], s.entries), '%'],
  ]),
  ['รีสปินทั้งหมด (แยกกระดาน)', (s) => s.turns],
  ['เติมรีสปินเมื่อมี ECHO', (s) => s.echoRefills],
  ['PRISM ยิงสำเร็จ', (s) => s.sparks],
  ['เหรียญที่คูณ · ครั้ง', (s) => s.boosted],
  ...[2, 3, 4].map((n, i): Metric => ['เหรียญ ×' + n, (s) => s.boostCounts[i]]),
  ['RTP ส่วนเพิ่มจาก PRISM', (s) => pct(s.prismCents, s.costCents), '%'],
  ['RTP กระดานที่ 2–3', (s) => pct(s.extraBoardCents, s.costCents), '%'],
];
const jackpots: Metric[] = [
  ...['MINI', 'MINOR', 'MAJOR'].flatMap((name, i): Metric[] => [
    [name + ' · จำนวนเหรียญ', (s) => s.jackpots[i]],
    [name + ' · RTP', (s) => pct(s.jackpotCents[i], s.costCents), '%', 4],
  ]),
  ['GRAND · กระดานเต็ม', (s) => s.full],
  ['GRAND · RTP', (s) => pct(s.grandCents, s.costCents), '%', 4],
  ['GRAND · รอบต่อรางวัล', (s) => s.spins / s.full, '', 2],
  ...[1, 2, 3].map((n): Metric => ['เต็ม ' + n + ' กระดานในโบนัสเดียว', (s) => s.grandCounts[n]]),
];
const amounts: Metric[] = [
  ['ต้นทุนต่อครั้ง', (s) => s.costCents / 100 / s.spins, '', 2],
  ['ต้นทุนรวม', (s) => s.costCents / 100, '', 2],
  ['จ่ายคืนรวม', (s) => s.totalCents / 100, '', 2],
  ['สุทธิผู้เล่น', (s) => (s.totalCents - s.costCents) / 100, '', 2],
  ['จ่ายคืนเฉลี่ยต่อครั้ง', (s) => s.totalCents / 100 / s.spins, '', 2],
  ['ไลน์รวม', (s) => s.baseCents / 100, '', 2],
  ['โบนัสรวม', (s) => s.bonusCents / 100, '', 2],
  ['เฉลี่ยต่อโบนัส', (s) => s.bonusCents / 100 / s.entries, '', 2],
  ['มูลค่าเพิ่มจาก PRISM', (s) => s.prismCents / 100, '', 2],
  ['GRAND รวม', (s) => s.grandCents / 100, '', 2],
  ['สูงสุดที่พบ', (s) => s.maxCents / 100, '', 2],
  ...[3, 4, 5].flatMap((n, i): Metric[] => [
    [n + ' ตัว · จำนวนไลน์', (s) => s.lineCounts[i]],
    [n + ' ตัว · จ่ายรวม', (s) => s.lineCents[i] / 100, '', 2],
  ]),
];
const bins = ['ไม่ได้รางวัล', 'ต่ำกว่า 1×', '1 ถึง <2×', '2 ถึง <5×', '5 ถึง <20×', '20 ถึง <100×', '100× ขึ้นไป'];
const distribution = bins.flatMap((label, i): Metric[] => [
  [label, (s) => pct(s.histogram[i], s.spins), '%', 4],
  [label + ' · ครั้ง', (s) => s.histogram[i]],
]);

const tabs: [string, Metric[], string][] = [
  [
    'ภาพรวม',
    overview,
    'นับหนึ่งผลต่อหนึ่งสปินหรือหนึ่งครั้งที่ซื้อ รวมรางวัลของทุกกระดานจนจบ เท่าทุนและรางวัลสูงสุดเทียบกับต้นทุนจริงของโหมดนั้น',
  ],
  ['จรวดสามสี', rockets, 'แต่ละชุดสีนับครั้งเดียว สัดส่วนคิดจากโบนัสทั้งหมด ส่วน RTP คิดจากต้นทุนทั้งหมด'],
  ['กระดานและตัวคูณ', boards, 'มูลค่าจาก PRISM บนกระดานที่ 2–3 รวมอยู่ทั้งสองแถว จึงห้ามบวกสองแถวนี้เข้าด้วยกัน'],
  ['แจ็กพอต', jackpots, 'นับเหรียญแจ็กพอตที่ล็อกในแต่ละกระดาน รวมเหรียญตั้งต้นที่คัดลอกไปด้วย GRAND จ่ายเพิ่มทุกกระดานที่เต็ม'],
  ['ช่วงรางวัล', distribution, 'จัดกลุ่มตามยอดจ่ายรวมต่อต้นทุนหนึ่งครั้ง แยกครั้งที่ไม่มีรางวัลออกจากรางวัลที่ต่ำกว่าทุน'],
  ['เครดิต', amounts, 'หน่วยเป็นเครดิตทดลอง ส่วนเพิ่มจาก PRISM และ GRAND อยู่ในยอดโบนัสรวมแล้ว'],
];
function value(n: number, u: string, d: number) {
  return Number.isFinite(n) ? num(n, d) + u : '—';
}
function breakdown(label: string, s: Stats) {
  const a = pct(s.baseCents, s.costCents),
    b = pct(s.bonusCents, s.costCents);
  return (
    <div className="v3-break" key={label}>
      <div>
        <strong>{label}</strong>
        <span>ไลน์ {num(a, 2)}%</span>
        <span>โบนัส {num(b, 2)}%</span>
      </div>
      <div className="v3-stack" aria-hidden="true">
        {s.totalCents > 0 && (
          <>
            <i style={{ width: pct(s.baseCents, s.totalCents) + '%' }} />
            <i style={{ width: pct(s.bonusCents, s.totalCents) + '%' }} />
          </>
        )}
      </div>
    </div>
  );
}
export function Results({
  current,
  trial,
  config,
  blockSize,
  revision,
  engineHash,
}: {
  current: Stats;
  trial?: Stats;
  config: Experiment;
  blockSize: number;
  revision: string;
  engineHash: string;
}) {
  const [tab, setTab] = useState(0);
  const [, metrics, description] = tabs[tab];
  const shown = trial ?? current;
  const buy = config.mode !== 'base';
  const highlights: Metric[] = [
    ['RTP รวม', rtp, '%'],
    ['ได้รางวัล', (s) => pct(s.paid, s.spins), '%'],
    ['มากกว่าทุน', (s) => pct(s.above, s.spins), '%'],
    buy
      ? ['เฉลี่ยต่อครั้ง', (s) => s.totalCents / s.spins / 100, '', 2]
      : ['รอบต่อโบนัส', (s) => s.spins / s.entries, '', 2],
  ];
  function download() {
    const blob = new Blob(
      [JSON.stringify({ revision, engineHash, ...config, blockSize, current, trial }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nova-fusion-' + config.mode + '-' + shown.spins + '-' + config.seed + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
  if (!shown.spins) return <p role="status">กำลังประมวลผลชุดแรก…</p>;
  return (
    <>
      <div className="v3-measures">
        {highlights.map(([label, f, u = '', d = 2]) => (
          <div key={label}>
            <span>
              {label}
              {buy && label === 'เฉลี่ยต่อครั้ง' ? ' (เครดิต)' : ''}
            </span>
            <strong>{value(f(shown), u, d)}</strong>
            {trial && <small>เดิม {value(f(current), u, d)}</small>}
          </div>
        ))}
      </div>
      {breakdown(trial ? 'ค่าทดลอง' : 'สัดส่วน RTP', shown)}
      {trial && breakdown('ค่าปัจจุบัน', current)}
      {rtp(shown) > 100 && (
        <p className="v3-advisory">ยอดจ่ายเฉลี่ยสูงกว่าต้นทุน {num(rtp(shown) - 100, 2)}% ในตัวอย่างนี้</p>
      )}
      <div className="v3-tabs" role="group" aria-label="ตัวชี้วัด">
        {tabs.map(([name], i) => (
          <button key={name} aria-pressed={i === tab} onClick={() => setTab(i)}>
            {name}
          </button>
        ))}
      </div>
      <small>{description}</small>
      {metrics === distribution && trial && <small>แท่งบนแสดงค่าปัจจุบัน แท่งล่างแสดงค่าทดลอง</small>}
      {metrics === distribution && (
        <div className="v3-chart">
          {bins.map((name, i) => (
            <div key={name}>
              <span>{name}</span>
              <div>
                <i style={{ width: pct(current.histogram[i], current.spins) + '%' }} />
                {trial && <i style={{ width: pct(trial.histogram[i], trial.spins) + '%' }} />}
              </div>
              <b>{num(pct(shown.histogram[i], shown.spins), 2)}%</b>
            </div>
          ))}
        </div>
      )}
      <div className="v3-scroll">
        <table className="v3-stats">
          <thead>
            <tr>
              <th>ตัวชี้วัด</th>
              <th>ค่าปัจจุบัน</th>
              {trial && (
                <>
                  <th>ค่าทดลอง</th>
                  <th>ผลต่าง</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {metrics.map(([name, f, u = '', d = u ? 2 : 0]) => {
              const x = f(current),
                y = f(shown),
                delta =
                  Number.isFinite(y) && Number.isFinite(x) ? Math.round((y - x) * 10 ** d) / 10 ** d : NaN;
              return (
                <tr key={name}>
                  <th>{name}</th>
                  <td>{value(x, u, d)}</td>
                  {trial && (
                    <>
                      <td>{value(y, u, d)}</td>
                      <td className={delta > 0 ? 'up' : delta < 0 ? 'down' : ''}>
                        {delta > 0 ? '+' : ''}
                        {value(delta, u === '%' ? ' จุด' : u, d)}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details>
        <summary>วิธีคำนวณและที่มาของผล</summary>
        <p>
          ใช้ playFusion ของ To The Moon โดยเริ่มแต่ละชุดด้วยผลึก 0 ชิ้น ไม่มีรางวัลค้างจากรุ่นก่อน แต่ละชุดมีไม่เกิน{' '}
          {num(blockSize)} รอบ เก็บยอดผลึกต่อเนื่องภายในชุดและเริ่มสุ่มด้วย Mulberry32 จาก Seed {config.seed}{' '}
          แยกช่วงสุ่มแต่ละชุด
        </p>
        <p>
          RTP = ยอดจ่ายรวม ÷ ต้นทุนรวม คิดตามราคาซื้อจริงในโหมดซื้อโบนัส ROI คือ RTP หัก 100% ส่วน SD
          คือส่วนเบี่ยงเบนมาตรฐานของยอดจ่ายต่อต้นทุนต่อครั้ง ค่า “—” แสดงเมื่อไม่มีตัวหาร ผลต่างเปอร์เซ็นต์แสดงเป็นจุดเปอร์เซ็นต์
        </p>
        <p>ผลเป็นค่าจากการจำลองเครดิตทดลอง แต่ละรอบจริงอาจให้ผลต่างกัน</p>
        <small>
          ต้นฉบับเกม {revision.slice(0, 12)} · เครื่องคำนวณ {engineHash.slice(0, 12)} · สุ่ม {num(shown.draws)} ครั้ง
        </small>
      </details>
      <button className="outline" onClick={download}>
        ดาวน์โหลดผลและค่าที่ใช้ (.json)
      </button>
    </>
  );
}
