import { BONUS_TIME } from './fusionTiming';
import { memo, useId, type CSSProperties } from 'react';
import type { FusionOutcome } from './fusion';
import { Booster } from './FusionArt';
import './fusionIntro.css';

type IntroProps = { round: FusionOutcome; th: boolean; turbo: boolean };
const flare = 'M0 -18Q2 -2 15 0Q2 2 0 18Q-2 2 -15 0Q-2 -2 0 -18';
const shipLabel = { purple: 'PRISM', red: 'VORTEX', green: 'ECHO' };

function Bands({ id, colors }: { id: string; colors: string[] }) {
  return (
    <linearGradient id={id} x2=".08" y2="1">
      {colors.map((color, i) => (
        <stop key={i} offset={i / (colors.length - 1)} stopColor={color} />
      ))}
    </linearGradient>
  );
}

function Medal() {
  const id = useId();
  const paint = (name: string) => 'url(#' + id + name + ')';
  return (
    <svg
      className="ni-medal"
      viewBox="-230 -118 460 236"
      stroke="#091447"
      strokeWidth="5"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <defs>
        <Bands
          id={id + 'gold'}
          colors={[
            '#f0ffff',
            '#78f1ff',
            '#288cfa',
            '#8df9ff',
            '#f5ffff',
            '#47c6ff',
            '#133acb',
            '#148fef',
            '#89faff',
          ]}
        />
        <Bands id={id + 'rim'} colors={['#aaffff', '#339bfc', '#06148c', '#0a3395', '#47cfff', '#070c5e']} />
        <Bands id={id + 'glass'} colors={['#3cfaff', '#0075ff', '#0c2ebf', '#080e52', '#004ed3']} />
        <Bands id={id + 'gem'} colors={['#ffb886', '#ff173c', '#b00005', '#ff6163']} />
        <radialGradient id={id + 'lamp'} cx=".38" cy=".39" r=".65">
          <stop stopColor="white" />
          <stop offset=".55" stopColor="#b4faff" />
          <stop offset="1" stopColor="#47baff" />
        </radialGradient>
        <g id={id + 'wing'}>
          <path
            d="M76 -63Q145 -53 218 -101Q212 -59 181 -32L204 -41Q195 -6 155 15L178 11Q158 45 99 62L125 62Q93 84 69 77Z"
            fill={paint('rim')}
          />
          <path
            d="M76 -68Q152 -58 218 -101Q211 -37 113 -10L103 -17Q149 -19 197 -38Q169 13 104 25L85 27Q129 25 166 13Q147 40 87 53L115 56L78 74Z"
            stroke="#863308"
            strokeWidth="3"
            fill={paint('gold')}
          />
          <path
            d="M94 -62Q151 -60 212 -94Q189 -64 94 -57ZM122 -9Q149 -13 189 -32Q167 -14 122 -7M106 29L155 18L110 33Z"
            stroke="none"
            fill="#eaffff"
          />
          <path
            d="M96 -33Q141 -34 181 -61Q167 -36 103 -24Z"
            fill={paint('glass')}
            stroke="#822e00"
            strokeWidth="2"
          />
          <path d={flare} transform="translate(191 -82)" stroke="none" fill="white" />
        </g>
      </defs>
      <g className="ni-wings">
        <use href={'#' + id + 'wing'} />
        <use href={'#' + id + 'wing'} transform="scale(-1 1)" />
      </g>
      <circle r="107" cy="4" fill={paint('rim')} />
      <circle r="106" fill={paint('gold')} stroke="#982900" strokeWidth="2" />
      <circle r="102" fill="none" stroke="#ebffff" strokeWidth="3" />
      <circle r="97" fill="#a73504" stroke="#fb8700" strokeWidth="2" />
      <g className="ni-lights">
        {Array.from({ length: 24 }, (_, i) => (
          <circle
            key={i}
            r="6"
            transform={'rotate(' + i * 15 + ') translate(0 -89)'}
            fill={paint('lamp')}
            stroke="#6bfbff"
            strokeWidth="1.6"
          />
        ))}
      </g>
      <circle r="78" fill={paint('glass')} stroke={paint('gold')} strokeWidth="7" />
      <path d="M-69 -15C-55 -90 43 -88 68 -20Q-8 -41 -69 -15" stroke="none" fill="white" opacity=".26" />
      <path d="M-31 -98L0 -115L31 -98L0 -74Z" fill={paint('gold')} strokeWidth="3" />
      <path d="M-19 -98L0 -109L19 -98L0 -83Z" fill={paint('gem')} strokeWidth="1.5" />
      <path d={flare} transform="translate(-10 -103) scale(.83)" fill="#fff" stroke="none" />
    </svg>
  );
}

function Warp() {
  return (
    <div className="ni-warp" aria-hidden="true">
      <div className="ni-planet" />
      <svg viewBox="-100 -100 200 200" className="ni-rays">
        {Array.from({ length: 22 }, (_, i) => (
          <path
            key={i}
            transform={'rotate(' + (i * 360) / 22 + ')'}
            d="M0 0L-10 -100H6Z"
            fill="white"
            opacity={i % 2 ? 0.13 : 0.24}
          />
        ))}
      </svg>
      <div className="ni-corona" />
      {Array.from({ length: 32 }, (_, i) => (
        <i
          key={i}
          className="ni-streak"
          style={{ rotate: i * 11.25 + 'deg', animationDelay: -0.035 * BONUS_TIME * ((i * 13) % 19) + 's' }}
        />
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <i
          key={i}
          className="ni-spark"
          style={{ rotate: (i * 360) / 14 + 'deg', '--range': 42 + ((i * 7) % 28) + 'cqw' } as CSSProperties}
        />
      ))}
      <i className="ni-cloud" />
      <i className="ni-cloud" />
    </div>
  );
}

// The strip is decorative. It always runs into the saved count. Direct triple
// purchases bypass the draw altogether, as do entries without VORTEX.
export const FusionIntro = memo(function FusionIntro({ round, th, turbo }: IntroProps) {
  const { active } = round;
  const count = round.frames[0].length;
  const draw = active.includes('red') && round.buy !== 'TRIPLE_POP';
  const boards = th ? 'กระดาน' : count === 1 ? 'BOARD' : 'BOARDS';
  const details = {
    purple: '×2 ×3 ×4',
    red: draw ? (th ? 'สุ่ม 1–3' : '1–3 BOARDS') : th ? '3 กระดาน' : '3 BOARDS',
    green: th ? '4 รีสปิน' : '4 RESPINS',
  };
  const title = ['', 'HOLD & WIN', 'DUAL LAUNCH', 'TRIPLE LAUNCH'][active.length];
  return (
    <div
      className="ni-scene"
      data-fast={turbo}
      data-crew={active.length}
      role="status"
      aria-label={count + ' ' + boards}
    >
      <Warp />
      <div className="ni-lineup" aria-hidden="true">
        {active.map((id, i) => {
          const side = Math.sign(i - (active.length - 1) / 2);
          return (
            <div
              key={id}
              className="ni-ship"
              data-power={id}
              style={{ '--side': side, '--i': i } as CSSProperties}
            >
              <svg viewBox="-50 0 100 220" className="ni-tail">
                <path d="M-26 0L-18 106L-10 81L0 214L12 89L18 110L26 0Z" fill="currentColor" />
                <path d="M-19 0L-14 70L-8 51L0 176L10 58L14 74L19 0Z" fill="#ffee52" />
                <path d="M-12 0L-5 52L0 114L12 0Z" fill="white" />
              </svg>
              <Booster id={id} />
            </div>
          );
        })}
      </div>
      <strong className="ni-title" aria-hidden="true">
        {title}
      </strong>
      <div className="ni-award" aria-hidden="true">
        <Medal />
        <div className="ni-slot">
          <div className="ni-strip" data-draw={draw}>
            {draw && [1, 2, 3, 1, 2, 3, 1, 2, count === 3 ? 1 : 3].map((digit, i) => <b key={i}>{digit}</b>)}
            <b>{count}</b>
          </div>
        </div>
        <div className="ni-ribbon">{boards}</div>
      </div>
      <div className="ni-powers">
        {active.map((id) => (
          <div key={id} data-power={id}>
            <b>{shipLabel[id]}</b>
            <span>{details[id]}</span>
          </div>
        ))}
      </div>
    </div>
  );
});
