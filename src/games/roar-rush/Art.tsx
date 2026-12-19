import type { CSSProperties } from 'react';
import { ROCKET_IDS, type RocketId, type RocketSymbolId } from '../triple-rocket/math';
import { Lettering, Plaque, roleCopy } from './FestivalArt';
import { colors } from './motion';

export function vars(values: Record<string, string | number>) {
  return values as CSSProperties;
}
export const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

// Per-icon bounds in the original transparent 1448×1086 atlas.
const icons: Record<Exclude<RocketSymbolId, 'WHEEL'>, number[]> = {
  WILD: [30, 8, 360],
  DRUM: [387, 10, 341],
  FROG: [728, 26, 340],
  FAN: [1070, 4, 361],
  A: [35, 368, 350],
  K: [388, 366, 337],
  Q: [720, 369, 340],
  J: [1067, 368, 351],
  ROCKET_PURPLE: [13, 699, 362],
  ROCKET_RED: [370, 700, 348],
  ROCKET_GREEN: [717, 701, 347],
  ENVELOPE: [1066, 700, 354],
};
export function Icon({ id }: { id: RocketSymbolId }) {
  if (id === 'WHEEL') return null;
  const [x, y, size] = icons[id];
  return (
    <span
      aria-hidden="true"
      className={'rr-icon' + (id.length === 1 ? ' initial' : '')}
      style={{
        backgroundSize: 144800 / size + '% ' + 108600 / size + '%',
        backgroundPosition: (100 * x) / (1448 - size) + '% ' + (100 * y) / (1086 - size) + '%',
      }}
    />
  );
}

export function Lion({ id }: { id: RocketId }) {
  return (
    <span className={'rr-lion ' + id} aria-hidden="true">
      <i className="rr-body" />
      <i className="rr-head" />
      <i className="rr-paws" />
    </span>
  );
}

export function Actor({ id }: { id: RocketId }) {
  return (
    <div className="rr-actor" data-actor={id} hidden>
      <Lion id={id} />
      <svg className="rr-paw" viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <radialGradient id={'fur' + id} cx=".38" cy=".34" r=".68">
            <stop stopColor="#fff" />
            <stop offset=".72" stopColor="#fff1cd" />
            <stop offset="1" stopColor="#dc8241" />
          </radialGradient>
          <linearGradient id={'pad' + id} x2=".3" y2="1">
            <stop stopColor="#ffafb0" />
            <stop offset=".41" stopColor="#ff7294" />
            <stop offset="1" stopColor="#b31050" />
          </linearGradient>
        </defs>
        <path
          d="M16 75 Q-1 49 17 29 Q21 16 38 19 Q56 -5 76 15 Q96 10 102 30 Q126 57 104 77 Q96 114 58 113 Q19 110 16 75Z"
          fill={'url(#fur' + id + ')'}
          stroke="#8f4429"
          strokeWidth="3"
        />
        <g fill={'url(#pad' + id + ')'} stroke="#bc4c5b" strokeWidth="1.5">
          <ellipse cx="30" cy="48" rx="10" ry="13" transform="rotate(-24 30 48)" />
          <ellipse cx="50" cy="32" rx="10" ry="13" />
          <ellipse cx="73" cy="32" rx="10" ry="13" />
          <ellipse cx="92" cy="50" rx="10" ry="13" transform="rotate(20 92 50)" />
          <path d="M33 79 C34 69 47 54 61 54 S92 75 87 87 C82 101 69 92 59 92 C45 92 27 102 33 79" />
        </g>
      </svg>
    </div>
  );
}

export function Trio({
  counts,
  boards,
  onInfo,
  locked,
  levels,
  active,
  bonus,
  th,
}: {
  counts: number[];
  boards?: number;
  locked: boolean;
  onInfo: (id: RocketId) => void;
  levels: number[];
  active: RocketId[];
  bonus: boolean;
  th: boolean;
}) {
  return (
    <div className="rr-trio">
      {ROCKET_IDS.map((id, i) => {
        const copy = roleCopy(id, th, id === 'red' && active.includes('red') && bonus ? boards : undefined);
        const level = levels[i],
          power = (level - 1) / 9;
        return (
          <div
            key={id}
            className={'rr-unit ' + id + (active.includes(id) ? ' awake' : '') + (level === 10 ? ' max' : '')}
            style={vars({ '--power': power, '--flare': colors[id], '--offset': -i * 0.48 + 's' })}
          >
            {!bonus && <div className="rr-drum" />}
            {!bonus && level > 1 && (
              <div className="rr-wind">
                <i />
                <i />
                <i />
                <svg viewBox="0 0 120 122" fill="none">
                  <path
                    d="M46 119Q-8 96 59 78C143 56 124 33 78 3C156 41 117 69 63 84Q9 98 46 119"
                    fill="currentColor"
                  />
                  <path
                    d="M60 120Q-8 103 65 81T84 8M35 111Q-22 94 77 66"
                    stroke="#fffed2"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            )}
            <div
              className="rr-beast"
              role="img"
              aria-label={id + ' · ' + counts[i] + (th ? ' กระดิ่ง' : ' bells')}
              data-lion={id}
            >
              <Lion id={id} />
            </div>
            <button
              className="rr-role"
              disabled={locked}
              onClick={() => onInfo(id)}
              aria-label={copy.title + ' · ' + (bonus ? copy.value : 'LV ' + level) + ' · ' + copy.detail}
            >
              <Plaque max={!bonus && level === 10} />
              <span>{copy.title}</span>
              <strong key={level}>
                {bonus ? (
                  copy.value
                ) : level === 10 ? (
                  <>
                    10 <Lettering text="MAX" />
                  </>
                ) : (
                  <>LV {level}</>
                )}
              </strong>
              {!bonus && (
                <i className="rr-gauge" aria-hidden="true">
                  <i style={{ width: Math.min(100, counts[i] * 10) + '%' }} />
                </i>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ControlIcon({ name }: { name: 'back' | 'history' | 'mute' | 'sound' | 'bolt' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === 'back' ? (
        <path d="M11 4 3 12l8 8M4 12h17" />
      ) : name === 'history' ? (
        <path d="M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v6l4 2" />
      ) : name === 'bolt' ? (
        <path d="M15 2 4 14h7l-2 8 11-13h-7Z" fill="currentColor" />
      ) : (
        <>
          <path d="M3 9h4l6-5v16l-6-5H3Z" fill="currentColor" />
          <path d={name === 'sound' ? 'M16 8q4 4 0 8m3-11q6 7 0 14' : 'M17 10l5 5m0-5-5 5'} />
        </>
      )}
    </svg>
  );
}
