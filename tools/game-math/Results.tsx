import { useState } from 'react';
import { rtp, type Comparison, type Result } from './model';

export function number(value: number, digits = 0) {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function delta(value: number) {
  const change = Math.round(value * 100) / 100;
  return (
    <span className={change > 0 ? 'up' : change < 0 ? 'down' : 'neutral'}>
      {change > 0 ? '+' : ''}
      {number(change, 2)}
    </span>
  );
}

const metrics = [
  ['paid', 'รอบที่ได้เครดิตคืน', 'เครดิตที่ได้มากกว่า 0 แม้จะต่ำกว่าเดิมพัน'],
  ['aboveBet', 'ชนะเกินเดิมพัน', 'ยอดคืนรวมโบนัสมากกว่าเดิมพัน'],
  ['combo', 'คอมโบ 2 เส้นขึ้นไป', 'ชนะพร้อมกันอย่างน้อย 2 เส้นในเกมหลัก'],
  ['fourPlus', 'คอมโบ 4 เส้นขึ้นไป', 'ชนะพร้อมกันอย่างน้อย 4 เส้นในเกมหลัก'],
  ['entries', 'ฟรีสปิน / Hold & Win', 'นับการเข้าโบนัสตามธรรมชาติครั้งเดียวต่อรอบ'],
  ['fiveBet', 'รางวัลตั้งแต่ 5 เท่า', 'ยอดคืนอย่างน้อย 5 เท่าของเดิมพัน รวมโบนัส'],
] as const;

function Rates({ baseline, trial }: Comparison) {
  return (
    <table className="rates">
      <thead>
        <tr>
          <th>ผลต่อรอบ</th>
          <th>ชุดเดิม</th>
          <th>ชุดทดลอง</th>
          <th>ต่าง (จุด %)</th>
        </tr>
      </thead>
      <tbody>
        {metrics.map(([key, label, hint]) => {
          const a = (100 * baseline[key]) / baseline.spins;
          const b = (100 * trial[key]) / trial.spins;
          return (
            <tr key={key} title={hint}>
              <th scope="row">
                {label}
                <div className="tracks" aria-hidden="true">
                  <i style={{ width: a + '%' }} />
                  <i style={{ width: b + '%' }} />
                </div>
              </th>
              <td title={number(baseline[key]) + ' รอบ'}>{number(a, 2)}%</td>
              <td title={number(trial[key]) + ' รอบ'}>{number(b, 2)}%</td>
              <td>{delta(b - a)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const bins = ['ไม่ได้รางวัล', 'ต่ำกว่า 1×', '1 ถึง <2×', '2 ถึง <5×', '5 ถึง <20×', '20× ขึ้นไป'];
function Distribution({ baseline, trial }: Comparison) {
  const max = Math.max(...baseline.histogram, ...trial.histogram);
  return (
    <div className="distribution">
      <div className="key">
        <span>ชุดเดิม</span>
        <span>ชุดทดลอง</span>
      </div>
      {bins.map((bin, i) => (
        <div className="barPair" key={bin}>
          <span>{bin}</span>
          <div className="tracks" aria-hidden="true">
            <i style={{ width: (100 * baseline.histogram[i]) / max + '%' }} />
            <i style={{ width: (100 * trial.histogram[i]) / max + '%' }} />
          </div>
          <strong>{number(trial.histogram[i])} รอบ</strong>
          <span>{number((trial.histogram[i] * 100) / trial.spins, 2)}%</span>
        </div>
      ))}
      <small>แต่ละรอบอยู่ในช่วงเดียวตามยอดคืนรวมเทียบกับเดิมพัน ตัวเลขแสดงชุดทดลอง</small>
    </div>
  );
}

function Credits({ baseline, trial }: Comparison) {
  const items: [string, (r: Result) => string][] = [
    ['เดิมพันรวม', (r) => number(r.spins * r.bet)],
    ['รางวัลเกมหลัก', (r) => number(r.basePayout, 2)],
    ['รางวัลโบนัส', (r) => number(r.bonusPayout, 2)],
    ['เครดิตคืนทั้งหมด', (r) => number(r.basePayout + r.bonusPayout, 2)],
    ['ยอดคืนเฉลี่ยต่อรอบ', (r) => number((r.basePayout + r.bonusPayout) / r.spins, 2)],
    ['ค่าเฉลี่ยต่อโบนัส', (r) => (r.entries ? number(r.bonusPayout / r.entries, 2) : '—')],
    ['รางวัลสูงสุดที่พบ', (r) => number(r.maxWin, 2)],
  ];
  return (
    <table className="credits">
      <thead>
        <tr>
          <th>เครดิตทดลอง</th>
          <th>ชุดเดิม</th>
          <th>ชุดทดลอง</th>
        </tr>
      </thead>
      <tbody>
        {items.map(([label, get]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{get(baseline)}</td>
            <td>{get(trial)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Results({
  comparison,
  stale,
  busy,
}: {
  comparison?: Comparison;
  stale: boolean;
  busy: boolean;
}) {
  const [tab, setTab] = useState(0);
  const { baseline, trial } = comparison ?? {};
  return (
    <section className="panel results" id="results" aria-busy={busy}>
      <div className="row">
        <h2>ผลจำลอง</h2>
        <span role="status" className={'status' + (stale ? ' changed' : '')}>
          {busy ? 'กำลังจำลอง…' : stale ? 'ค่าเปลี่ยนแล้ว กรุณาจำลองใหม่' : 'คำนวณแล้ว'}
        </span>
      </div>
      {comparison && baseline && trial ? (
        <>
          <div className="summary">
            <div>
              <span>อัตราจ่ายคืน (RTP)</span>
              <strong>{number(rtp(trial), 2)}%</strong>
              <small>เดิม {number(rtp(baseline), 2)}%</small>
            </div>
            <div>
              <span>เข้าโบนัสเฉลี่ย</span>
              <strong>
                {trial.entries ? (
                  <>
                    1 <em>ใน</em> {number(trial.spins / trial.entries, 1)}
                  </>
                ) : (
                  '—'
                )}
              </strong>
              <small>{number(trial.entries)} ครั้ง</small>
            </div>
            <div>
              <span>รางวัลสูงสุดที่พบ</span>
              <strong>{number(trial.maxWin / trial.bet, 1)}×</strong>
              <small>เท่าของเดิมพัน</small>
            </div>
          </div>
          <div className="tabs">
            {['อัตราชนะ', 'ช่วงรางวัล', 'ยอดจ่าย'].map((name, i) => (
              <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
                {name}
              </button>
            ))}
          </div>
          {tab === 0 ? (
            <Rates {...comparison} />
          ) : tab === 1 ? (
            <Distribution {...comparison} />
          ) : (
            <Credits {...comparison} />
          )}
          <div className="explain">
            <strong>{stale ? 'ผลก่อนแก้ไข' : 'เปรียบเทียบด้วยค่าเริ่มสุ่มเดียวกัน'}</strong>
            <span>
              {number(trial.spins)} รอบ · เดิมพัน {trial.bet} · Seed {trial.seed}
            </span>
          </div>
          <small>
            รวมรีสปินและวงล้อจนจบ ไม่รวม Buy Pass และ Director อัตราแต่ละแถวอาจซ้อนกัน ผลจริงแต่ละครั้งอาจต่างกัน
          </small>
        </>
      ) : (
        <p role="status">{busy ? 'กำลังประมวลผลชุดเดิม…' : 'เลือกจำนวนรอบและกดจำลองเพื่อดูผล'}</p>
      )}
    </section>
  );
}
