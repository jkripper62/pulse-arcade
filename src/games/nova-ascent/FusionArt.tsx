import { memo } from 'react';

// The ring travels faster than the angular shards. Both originate at the
// live digit/coin, below the number and the foreground ship.
export const StrikeBurst = memo(function StrikeBurst() {
  return (
    <svg className="nf-strike" viewBox="-100 -100 200 200" aria-hidden="true">
      <g className="nf-wave" fill="none">
        <circle r="76" stroke="var(--strike-rim)" strokeWidth="9" />
        <circle r="74" stroke="#fff" strokeWidth="4" />
        <circle r="61" stroke="var(--strike-light)" strokeWidth="3" strokeDasharray="68 28" />
      </g>
      <g className="nf-shards" strokeLinejoin="round">
        {[12, 49, 88, 130, 168, 209, 254, 296, 332].map((angle, i) => (
          <g key={angle} transform={`rotate(${angle}) scale(${i % 2 ? 0.78 : 1})`}>
            <path
              d="M-3-33-11-58-4-55 2-95 6-61 13-67 4-36Z"
              fill="var(--strike-rim)"
              stroke="#111149"
              strokeWidth="3"
            />
            <path d="M0-31-6-52-2-49 2-79 3-53 8-58Z" fill="#fffddd" />
            <path d="M19-70 23-61 17-53 14-63Z" fill="#ffce21" stroke="white" strokeWidth="2" />
          </g>
        ))}
      </g>
    </svg>
  );
});

// Enamel finishes for the shared coin faces.
const enamel = {
  purple: ['#ffcfff', '#e754ff', '#a900e8', '#46047e', '#aa24ff'],
  red: ['#ffe1b0', '#ff6567', '#fb0021', '#930125', '#ff4224'],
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
