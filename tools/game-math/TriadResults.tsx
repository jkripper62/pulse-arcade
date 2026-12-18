import { useState } from 'react';
import { number } from './Results';
import type { Counters } from './comparison';

const rates = [
  ['paid', 'ได้เครดิตคืน'],
  ['aboveBet', 'เกินเดิมพัน'],
  ['combo', 'คอมโบ 2+ เส้น'],
  ['fourPlus', 'คอมโบ 4+ เส้น'],
  ['fiveBet', 'จ่าย 5 เท่าขึ้นไป'],
  ['anyFeature', 'ได้สิทธิ์อย่างน้อยหนึ่งอย่าง'],
] as const;
const rewards = [
  ['purple', 'PRISM · ม่วง'],
  ['red', 'VORTEX · แดง'],
  ['green', 'ECHO · เขียว'],
  ['hold', 'Hold & Win'],
  ['boards', 'รวมกระดาน'],
  ['freeSpins', 'รวมฟรีสปิน'],
] as const;
const credits = [
  ['baseCents', 'สปินหลัก'],
  ['purpleCents', 'ส่วนเพิ่มจากม่วง'],
  ['redCents', 'กระดานแดง'],
  ['greenCents', 'ฟรีสปินเขียว'],
  ['holdCents', 'Hold & Win'],
  ['totalCents', 'รวมเครดิต'],
] as const;
const buckets = ['ไม่ได้รางวัล', 'ต่ำกว่า 1×', '1 ถึง <2×', '2 ถึง <5×', '5 ถึง <20×', '20× ขึ้นไป'];
const tabs = ['อัตรา', 'แยกสี', 'เครดิต', 'ช่วงรางวัล'];

export function TriadResults({ v1, v2, bet }: { v1: Counters; v2: Counters; bet: number }) {
  const [tab, setTab] = useState(0);
  const rounds = v1.spins;
  const pct = (n: number) => number((n * 100) / rounds, 3) + '%';
  const rtp = (cents: number) => number(cents / (bet * rounds), 3) + '%';
  function bars(left: number, right: number) {
    const width = (n: number) => (100 * n) / rounds + '%';
    return (
      <div className="tracks" aria-hidden="true">
        <i style={{ width: width(left) }} />
        <i style={{ width: width(right) }} />
      </div>
    );
  }
  function rateRow(label: string, a: number, b: number) {
    return (
      <tr key={label}>
        <th scope="row">
          {label}
          {bars(a, b)}
        </th>
        <td>
          {pct(a)}
          <small>{number(a)}</small>
        </td>
        <td>
          {pct(b)}
          <small>{number(b)}</small>
        </td>
      </tr>
    );
  }
  const delta = (v2.totalCents - v1.totalCents) / (bet * rounds);
  return (
    <>
      <div className="summary">
        <div>
          <span>RTP · V2</span>
          <strong>{rtp(v2.totalCents)}</strong>
        </div>
        <div>
          <span>RTP · V1</span>
          <strong>{rtp(v1.totalCents)}</strong>
        </div>
        <div>
          <span>ต่างกัน (จุด %)</span>
          <strong>
            {delta > 0 ? '+' : ''}
            {number(delta, 3)}
          </strong>
        </div>
      </div>
      <div className="tabs">
        {tabs.map((name, i) => (
          <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {name}
          </button>
        ))}
      </div>
      <table className="rates">
        <thead>
          <tr>
            <th>{['ต่อรอบปกติ', 'จำนวนครั้ง', 'เครดิต · RTP', 'เท่าของเดิมพัน'][tab]}</th>
            <th>V1 · เดิม</th>
            <th>V2 · สามสี</th>
          </tr>
        </thead>
        <tbody>
          {tab === 0 && rates.map(([key, label]) => rateRow(label, v1[key], v2[key]))}
          {tab === 1 &&
            rewards.map(([key, label]) => (
              <tr key={key}>
                <th scope="row" className={'reward-' + key}>
                  {label}
                </th>
                <td>{number(v1[key])}</td>
                <td>
                  {number(v2[key])}
                  {key === 'boards' && v2.red > 0 && <small>{number(v2.boards / v2.red, 2)} ต่อสิทธิ์</small>}
                  {key === 'freeSpins' && v2.green > 0 && (
                    <small>{number(v2.freeSpins / v2.green, 2)} ต่อสิทธิ์</small>
                  )}
                </td>
              </tr>
            ))}
          {tab === 2 &&
            credits.map(([key, label]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td>
                  {['purpleCents', 'redCents', 'greenCents'].includes(key) ? (
                    '—'
                  ) : (
                    <>
                      {number(v1[key] / 100, 2)}
                      <small>{rtp(v1[key])}</small>
                    </>
                  )}
                </td>
                <td>
                  {number(v2[key] / 100, 2)}
                  <small>{rtp(v2[key])}</small>
                </td>
              </tr>
            ))}
          {tab === 3 && buckets.map((label, i) => rateRow(label, v1.histogram[i], v2.histogram[i]))}
        </tbody>
      </table>
      <div className="explain">
        <small>
          {
            [
              'รวมโบนัสจนจบก่อนหารด้วยจำนวนรอบที่เสียเดิมพัน คอมโบนับเฉพาะเส้นในสปินหลัก',
              'V1 นับสีที่เปิด Hold & Win ร่วมกัน ส่วน V2 นับสิทธิ์ใหม่แต่ละสี รอบเดียวรับได้หลายสิทธิ์',
              'V1 รวมผลทุกสีใน Hold & Win ส่วน V2 แยกเฉพาะเครดิตเพิ่มจากตัวคูณม่วง รวมส่วนเพิ่มในฟรีสปินด้วย',
              'นับตามผลตอบแทนรวมโบนัสของแต่ละรอบ ช่วงที่เริ่ม 1× รวมรอบที่คืนทุนพอดี',
            ][tab]
          }
        </small>
      </div>
    </>
  );
}
