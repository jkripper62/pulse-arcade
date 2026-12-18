import { memo, useId } from 'react';
import type { RocketId } from '../triple-rocket/math';

// The launch badges echo the canopy, turbine and broad wings of the Galaxy Blast fleet.
const enamel = {
  purple: ['#ffcfff', '#e754ff', '#a900e8', '#46047e', '#aa24ff'],
  red: ['#ffe1b0', '#ff6567', '#fb0021', '#930125', '#ff4224'],
  green: ['#f8ff72', '#7eff0e', '#06c828', '#006342', '#00eb87'],
};
const gold = ['#fffdbb', '#ffe01e', '#f38505', '#ffffab', '#ffcd00', '#cb4c00', '#ffe433'];
const glass = ['#75fbff', '#0699ff', '#003ae2', '#021662', '#081035'];
const glint = 'M0 -10Q1 -1 9 0Q1 1 0 10Q-1 1 -9 0Q-1 -1 0 -10';

function Paint({ id, stops, radial }: { id: string; stops: string[]; radial?: boolean }) {
  const bands = stops.map((value, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={value} />);
  return radial ? (
    <radialGradient id={id} cx=".34" cy=".3" r=".75">
      {bands}
    </radialGradient>
  ) : (
    <linearGradient id={id} x2=".1" y2="1">
      {bands}
    </linearGradient>
  );
}

export const Booster = memo(function Booster({ id }: { id: RocketId }) {
  const key = useId();
  const color = (name: string) => 'url(#' + key + name + ')';
  return (
    <svg
      viewBox="-84 -69 168 169"
      className="nf-booster"
      aria-hidden="true"
      stroke="#1e1041"
      strokeWidth="2.6"
      strokeLinejoin="round"
    >
      <defs>
        <Paint id={key + 'hull'} stops={enamel[id]} radial />
        <Paint id={key + 'visor'} stops={glass} />
        <Paint id={key + 'gold'} stops={gold} />
        <Paint id={key + 'jet'} stops={['#fff', '#ffff99', '#ffae00', '#ff6211']} />
        <Paint id={key + 'ring'} stops={['#ffffd7', '#ffda14', '#bd4100', '#622102', '#ffa305']} radial />
        <path id={key + 'wing'} d="M30 -9Q76 4 79 57Q57 31 31 36Z" />
      </defs>
      <g className="nf-jet" stroke="none">
        <path d="M-21 49Q-25 70 -8 84L-8 74L0 99L9 74L10 83Q25 64 21 49Z" fill={color('jet')} />
        <path d="M-13 51Q-13 66 0 84Q14 68 13 51Z" fill="white" />
      </g>
      {[1, -1].map((sign) => (
        <g key={sign} transform={'scale(' + sign + ' 1)'}>
          <use href={'#' + key + 'wing'} fill={color('hull')} />
          <path d="M40 8Q59 10 74 33L72 26Q60 7 40 1Z" fill="white" stroke="none" />
          <path d="M37 33Q55 31 77 53" stroke={color('gold')} strokeWidth="4" fill="none" />
        </g>
      ))}
      <path d="M0 -64C-23 -56 -57 -7 -36 33Q-2 53 36 33C57 -7 23 -56 0 -64Z" fill={color('hull')} />
      <path d="M-38 -12Q-11 -6 38 -12L39 -1Q1 5 -39 -1Z" fill="#fff" stroke="none" />
      <path
        d="M-28 -16Q-25 -44 0 -52Q25 -44 28 -16Q0 -21 -28 -16Z"
        stroke={color('gold')}
        strokeWidth="6.5"
        fill={color('visor')}
      />
      <path d="M-22 -27Q-8 -22 23 -30M-15 -50L-7 -57" stroke="#fffdc9" strokeWidth="1.5" fill="none" />
      <ellipse cx="7" cy="-37" rx="6" ry="4" transform="rotate(40 7 -37)" fill="white" stroke="none" />
      <path d="M-23 33L-27 53Q0 62 27 53L23 33Z" fill={color('gold')} />
      <g transform="translate(0 22)">
        <circle r="28" fill={color('gold')} />
        <circle r="22" fill={color('ring')} />
        <g className="nf-turbine" stroke="none">
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              d="M0 0Q-7 -15 -1 -21L9 -19Q1 -16 0 0Z"
              fill={color('gold')}
              transform={'rotate(' + 36 * i + ')'}
            />
          ))}
        </g>
        <circle r="8" fill={color('ring')} strokeWidth="1.5" />
        <path d={glint} transform="translate(-18 -19)" stroke="none" fill="#fff" />
      </g>
    </svg>
  );
});

// One shared set of die-cut coin faces keeps a full 45-cell scene inexpensive.
export const Mint = memo(function Mint({ prefix }: { prefix: string }) {
  return (
    <svg aria-hidden="true" width="0" height="0" className="nf-mint">
      <defs>
        <Paint id={prefix + 'gold'} stops={gold} />
        <Paint id={prefix + 'cash'} stops={glass} />
        <Paint id={prefix + 'charged'} stops={enamel.purple} />
        <Paint id={prefix + 'prize'} stops={enamel.red} />
        {['cash', 'charged', 'prize'].map((type) => (
          <symbol
            key={type}
            id={prefix + 'coin-' + type}
            viewBox="-55 -54 110 110"
            preserveAspectRatio="none"
          >
            <circle cy="3" r="50" fill="#c34b00" stroke="#160638" strokeWidth="3" />
            <circle r="50" fill={'url(#' + prefix + 'gold)'} stroke="#8e3000" strokeWidth="1.5" />
            <circle r="46" fill="none" stroke="#fffdb1" strokeWidth="3" />
            <circle r="43" fill="none" stroke="#ad4d00" strokeWidth="4" strokeDasharray="1.5 7.51" />
            <circle r="39" fill={'url(#' + prefix + type + ')'} stroke="#932900" strokeWidth="2" />
            <circle r="37" fill="none" stroke="#fff76d" strokeWidth="1.1" />
            <path d="M-29 -16Q-5 -49 23 -24L31 -14Q-4 -23 -29 -10Z" fill="white" opacity=".24" />
            <path d={glint} transform="translate(-31 -31) scale(1.65)" fill="white" />
            <path d={glint} transform="translate(27 35) scale(.8)" fill="white" />
          </symbol>
        ))}
      </defs>
    </svg>
  );
});
