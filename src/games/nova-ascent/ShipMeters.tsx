import { ROCKET_IDS } from '../triple-rocket/math';
import type { TriadVault } from './triad';
import { names } from './director';

function PowerIcon({ index }: { index: number }) {
  return (
    <svg className="na-power-icon" viewBox="0 0 36 36" aria-hidden="true">
      <g stroke="#37104f" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" fill="#ffeb47">
        {index === 0 ? (
          <path d="m4 10 7-6 7 8 8-8 6 6-8 8 8 8-6 6-8-8-8 8-6-6 8-8Z" />
        ) : index === 1 ? (
          <>
            <circle cx="18" cy="18" r="15" fill="#ffad0b" />
            <circle cx="18" cy="18" r="11" stroke="#fffba0" strokeWidth="2" />
            <path d="m18 8 2 6 7 1-5 5 2 6-6-4-6 4 2-6-5-5 7-1z" strokeWidth="1.4" />
          </>
        ) : (
          <path d="M31 3v15H16l6-6a8 8 0 1 0 3 10l8 1A16 16 0 1 1 27 6z" />
        )}
      </g>
    </svg>
  );
}
export function ShipMeters({
  vault,
  th,
  disabled,
  open,
}: {
  vault: TriadVault;
  th: boolean;
  disabled: boolean;
  open: () => void;
}) {
  const power = th
    ? ['ตัวคูณ ×2–×25', 'เหรียญ 1–3 กระดาน', 'ฟรีสปิน 10–20 ครั้ง']
    : ['BOOST ×2–×25', '1–3 BOARDS', '10–20 SPINS'];
  return (
    <div className="na-hangar na-triad">
      {ROCKET_IDS.map((id, i) => {
        const n = vault.counts[i],
          reserve = vault.reserve[i],
          star = vault.badges[i];
        const queued = i === 0 ? vault.purple[0]?.mult : 0;
        const text =
          n === 12
            ? th
              ? 'พร้อมรับโบนัส'
              : 'BONUS READY'
            : queued
              ? '×' + queued + (th ? ' พร้อมใช้' : ' READY')
              : power[i];
        return (
          <div key={id} data-engine={id} data-ready={n === 12} data-armed={n === 11} data-star={star}>
            {i === 0 && <i data-prism-origin />}
            <button
              type="button"
              onClick={open}
              aria-disabled={disabled}
              disabled={disabled}
              aria-label={
                names[i] +
                ' · ' +
                power[i] +
                ' · ' +
                n +
                '/12' +
                (star ? (th ? ' รับแล้ว' : ' collected') : '') +
                (reserve ? ' +' + reserve : '') +
                (queued ? ' ×' + queued : '')
              }
            >
              <b>
                <PowerIcon index={i} />
                {text}
              </b>
              <em key={n}>
                {star ? '★ ' : ''}
                {n}/12{reserve > 0 && <small> +{reserve}</small>}
              </em>
              <i className="na-cells" aria-hidden>
                {Array.from({ length: 12 }, (_, k) => (
                  <i key={k} data-on={k < n} />
                ))}
              </i>
            </button>
          </div>
        );
      })}
    </div>
  );
}
