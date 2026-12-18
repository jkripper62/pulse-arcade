import { memo, useId, type RefObject } from 'react';
import { orbitOptions, type OrbitColor } from './orbit';

function Paint({ id, colors, radial = false }: { id: string; colors: string[]; radial?: boolean }) {
  const stops = colors.map((color, i) => <stop key={i} offset={i / (colors.length - 1)} stopColor={color} />);
  return radial ? (
    <radialGradient id={id} cx=".5" cy=".5" r=".5">
      {stops}
    </radialGradient>
  ) : (
    <linearGradient id={id} x1="0%" x2="8%" y1="0%" y2="100%">
      {stops}
    </linearGradient>
  );
}

function Metal({ id }: { id: string }) {
  return (
    <>
      <Paint
        id={id + 'metal'}
        colors={[
          '#fffdf3',
          '#ffec37',
          '#ff9300',
          '#fff851',
          '#fffddd',
          '#ffc400',
          '#ed6200',
          '#fbb000',
          '#fff488',
        ]}
      />
      <Paint id={id + 'sun'} colors={['#fffdd3', '#fff24b', '#ffbe00', '#ff8b00', '#fff35c']} />
      <Paint
        id={id + 'rim'}
        colors={['#a33d04', '#fff257', '#ffb100', '#953400', '#a83700', '#ffae00', '#6d1608']}
      />
      <Paint id={id + 'cream'} colors={['#fff', '#fff', '#feffe4', '#ffed68', '#ffba00']} />
      <Paint id={id + 'ice'} colors={['#fff', '#91f9ff', '#0097ff', '#1233b7', '#08eaff']} />
      <Paint id={id + 'hull'} colors={['#fff', '#ddffff', '#97bcfc', '#435aca']} />
    </>
  );
}

// A hand-drawn launch badge shared by the wheel bearings and the minted coin fronts.
function Rocket({ id }: { id: string }) {
  const fill = (paint: string) => 'url(#' + id + paint + ')';
  return (
    <g transform="rotate(33)" stroke="#321141" strokeLinejoin="round" strokeWidth="4">
      <path d="M-10 20Q-18 35 0 55Q18 35 10 20Z" fill={fill('sun')} />
      <path d="M-5 22Q-8 33 0 42Q8 33 5 22Z" fill="#fff" stroke="none" />
      <path d="M-12 -4Q-37 2 -28 36Q0 18 28 36Q37 2 12 -4Z" fill={fill('accent')} />
      <path
        d="M-24 20Q-23 11 -16 7M24 20Q23 11 16 7"
        fill="none"
        stroke="#fff6a6"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
      <path d="M-12 13L-14 26Q0 32 14 26L12 13Z" fill={fill('metal')} />
      <path d="M0 -50Q-30 -29 -15 17Q0 24 15 17Q30 -29 0 -50Z" fill={fill('hull')} />
      <path d="M-15 -28Q0 -23 15 -28Q10 -42 0 -50Q-10 -42 -15 -28Z" fill={fill('accent')} />
      <path d="M-8 -34L-3 -40" fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="2.7" />
      <circle cy="-8" r="13" fill={fill('metal')} strokeWidth="2.8" />
      <circle cy="-8" r="9" fill={fill('ice')} strokeWidth="1.8" />
      <ellipse cx="-3" cy="-12" rx="4" ry="2.5" fill="#fff" stroke="none" />
      <path d="M0 9Q-6 19 0 36Q6 19 0 9Z" fill={fill('accent')} strokeWidth="2.7" />
    </g>
  );
}

const star = 'M0 -18Q2 -3 14 0Q2 3 0 18Q-2 3 -14 0Q-2 -3 0 -18Z';

export function Triumph() {
  const id = useId();
  const fill = (key: string) => 'url(#' + id + key + ')';
  return (
    <svg
      className="ob-triumph"
      viewBox="-225 -46 450 92"
      aria-hidden="true"
      strokeLinejoin="round"
      stroke="#251042"
      strokeWidth="4"
    >
      <defs>
        <Metal id={id} />
      </defs>
      {[1, -1].map((direction) => (
        <g key={direction} transform={'scale(' + direction + ' 1)'}>
          <path
            d="M15 -12Q118 -4 198 -39Q191 -15 164 -8L181 -11Q174 5 144 7L158 8Q144 26 74 24L90 29Q48 37 22 26Z"
            fill={fill('metal')}
          />
          <path d="M33 -5Q129 -7 188 -32Q104 -5 33 -5" stroke="white" strokeWidth="3" />
          <path d="M50 5Q99 8 166 -9M60 15Q98 16 144 7" stroke="#ac3b06" strokeWidth="3" />
          <path d="M18 -6L70 0L52 25L23 22Z" fill={fill('ice')} />
          <path d={star} transform="translate(210 -16) scale(.77)" fill="white" stroke="none" />
        </g>
      ))}
      <path
        d="M0 -43L15 -16L47 -10L24 12L29 40L0 27L-29 40L-24 12L-47 -10L-15 -16Z"
        fill={fill('sun')}
        strokeWidth="6"
      />
      <path d="M0 -32L10 -10L33 -7L0 0L-18 26L-14 7L-33 -7L-10 -10Z" fill="#fff7a4" stroke="none" />
      <path d={star} fill="#fff" stroke="none" transform="translate(-13 -9) scale(1.2)" />
    </svg>
  );
}

export const Medal = memo(function Medal({
  open = false,
  color = 'red',
}: {
  open?: boolean;
  color?: OrbitColor;
}) {
  const id = useId();
  const fill = (paint: string) => 'url(#' + id + paint + ')';
  return (
    <svg className="ob-medal" viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <Metal id={id} />
        <Paint
          id={id + 'accent'}
          colors={
            color === 'red'
              ? ['#ff975b', '#ff3045', '#bf0000', '#ff7e00']
              : ['#a4ff28', '#00d552', '#028d76', '#02e6cd']
          }
        />
        <Paint
          id={id + 'stamp'}
          colors={
            open
              ? ['#380725', '#770628', '#d90e13', '#ff7400']
              : ['#fff9a3', '#ffce00', '#fa7d02', '#d45500', '#ffbe00']
          }
          radial
        />
      </defs>
      <circle cy="2" r="94" fill={fill('rim')} stroke="#3b0b34" strokeWidth="6" />
      <g transform="translate(0 -5)">
        <circle r="92" fill={fill('metal')} stroke="#ab4b00" strokeWidth="3" />
        <circle r="88" fill="none" stroke="#fff49c" strokeWidth="3" />
        <circle r="82" fill="none" stroke="#a04405" strokeWidth="7" strokeDasharray="2 9" opacity=".68" />
        <circle r="80" fill="none" stroke="#fffbd2" strokeWidth="4" strokeDasharray="2 9" />
        <circle r="75" fill={fill('stamp')} stroke="#9a3300" strokeWidth="4" />
        <circle r="72" fill="none" stroke={fill('metal')} strokeWidth="4" />
        {open ? (
          <>
            <path d="M-54 -38Q-5 -89 50 -40Q-18 -55 -54 -38Z" fill="#fff" opacity=".22" />
            <path d={star} transform="translate(0 44) scale(.8)" fill={fill('sun')} />
            <path d="M-22 -41L-8 -39L0 -53L8 -39L22 -41L15 -29H-15Z" fill={fill('metal')} />
          </>
        ) : (
          <>
            <Rocket id={id} />
            <path d={star} fill="#fff" transform="translate(-42 -15) scale(.78)" />
            <path d={star} fill="#fff" transform="translate(37 25) scale(.6)" />
            <path d={star} fill="#fff" transform="translate(-20 -47) scale(.42)" />
          </>
        )}
        <path d="M-84 -27Q-62 -86 6 -87" stroke="#fff" fill="none" strokeLinecap="round" strokeWidth="5" />
      </g>
    </svg>
  );
});

function slice(degrees: number) {
  const angle = (degrees * Math.PI) / 360;
  const x = 240 * Math.sin(angle),
    y = -240 * Math.cos(angle);
  return 'M0 0L' + -x + ' ' + y + 'A240 240 0 0 1 ' + x + ' ' + y + 'Z';
}

const hot = [
  ['#ffc238', '#ff4e12', '#db071b', '#79052d'],
  ['#ff9659', '#f32552', '#bc003e', '#560349'],
  ['#ff8d00', '#ff202b', '#b90810', '#740438'],
];
const cool = [
  ['#98ff6d', '#18de60', '#039a50', '#03575a'],
  ['#3efaff', '#05bab3', '#026d9f', '#012d84'],
  ['#9dffb3', '#19edae', '#048482', '#032d62'],
];

export const Disc = memo(function Disc({
  color,
  landed,
  rotor,
  pointer,
}: {
  color: OrbitColor;
  landed?: number;
  rotor: RefObject<SVGGElement | null>;
  pointer: RefObject<SVGGElement | null>;
}) {
  const id = useId();
  const fill = (paint: string) => 'url(#' + id + paint + ')';
  const red = color === 'red';
  const values = orbitOptions[color];
  const step = 360 / values.length;
  const segment = slice(step);
  const tint = red ? '#750332' : '#004d61';
  const neon = red ? '#ff6a38' : '#1affb4';
  return (
    <svg className="ob-disc" viewBox="-300 -300 600 600" aria-hidden="true" strokeLinejoin="round">
      <defs>
        <Metal id={id} />
        {(red ? hot : cool).map((colors, i) => (
          <Paint key={i} id={id + i} colors={colors} />
        ))}
        <Paint id={id + 'accent'} colors={red ? hot[2] : cool[0]} />
        <Paint id={id + 'lamp'} radial colors={['#fff', '#fffcd4', '#ffe721', '#f60']} />
        <path id={id + 'wing'} d="M9 -16Q54 -12 91 -34Q85 -4 48 1L70 0Q54 20 36 19L46 21Q30 32 10 20Z" />
        <g id={id + 'stack'}>
          <path
            d="M-33 -2L-32 9C-28 24 29 24 32 9L33 -2Z"
            fill={fill('rim')}
            stroke="#730f17"
            strokeWidth="3"
          />
          <ellipse cy="-3" rx="33" ry="12" stroke="#8c3514" strokeWidth="3" fill={fill('metal')} />
          <ellipse cy="-4" rx="24" ry="7" stroke="#fff483" strokeWidth="2" fill={fill('sun')} />
          <path d="M-9 -4H9M-5 -6L5 -2" stroke="#ff9d00" strokeWidth="3" />
        </g>
      </defs>
      <circle r="285" cy="8" fill={fill('rim')} stroke="#07103c" strokeWidth="13" />
      <circle r="284" stroke="#903000" strokeWidth="4" fill={fill('metal')} />
      <circle r="279" stroke="#fffca2" strokeWidth="5" fill="none" />
      <circle r="270" fill={tint} stroke="#832a08" strokeWidth="4" />
      <circle r="261" stroke={neon} strokeWidth="3" fill="#111257" />
      <circle r="245" stroke={fill('metal')} strokeWidth="10" fill="#230332" />
      <g ref={rotor}>
        {values.map((n, i) => {
          const lit = landed === n;
          const paint = red ? i : i === values.length - 1 ? 2 : i % 2;
          return (
            <g
              key={n}
              transform={'rotate(' + step * i + ')'}
              className={lit ? 'ob-winning-wedge' : undefined}
            >
              <path d={segment} stroke="#592135" strokeWidth="7" fill={fill(lit ? 'sun' : String(paint))} />
              <path d={segment} stroke={lit ? '#fff' : fill('metal')} strokeWidth={lit ? 7 : 4} fill="none" />
              <path
                d={segment}
                stroke="#fff"
                strokeWidth="1.5"
                transform="scale(.957)"
                opacity=".6"
                fill="none"
              />
              {red ? (
                <g transform="translate(0 -180)">
                  {Array.from({ length: n }, (_, k) => (
                    <use key={k} href={'#' + id + 'stack'} y={-14 * k} x={k % 2 ? 4 : 0} />
                  ))}
                  <path d={star} transform="translate(-57 -2) scale(.75)" fill="#fff" />
                  <path d={star} transform="translate(57 -9) scale(.5)" fill="#fff" />
                </g>
              ) : (
                <path
                  d="M-18 -111L0 -127L18 -111L0 -118Z"
                  fill={fill('metal')}
                  stroke="#044b52"
                  strokeWidth="2"
                />
              )}
              <g
                transform={red ? 'translate(0 -79)' : 'translate(0 -160)'}
                fontSize={red ? 102 : 61}
                className="ob-numeral"
                textAnchor="middle"
                paintOrder="stroke"
              >
                <text y={red ? 7 : 4} fill="#20103b" stroke="#200839" strokeWidth={red ? 16 : 10}>
                  {n}
                </text>
                <text
                  fill={lit ? tint : fill('cream')}
                  stroke={lit ? '#fff' : '#26133f'}
                  strokeWidth={red ? 9 : 5}
                >
                  {n}
                </text>
              </g>
            </g>
          );
        })}
      </g>
      <g pointerEvents="none">
        {Array.from({ length: 40 }, (_, i) => (
          <g key={i} transform={'rotate(' + i * 9 + ') translate(0 -260)'}>
            {i % 5 === 0 ? (
              <>
                <path
                  d="M0 -23L9 -8L23 0L9 8L0 23L-9 8L-23 0L-9 -8Z"
                  fill={fill('metal')}
                  stroke="#723200"
                  strokeWidth="3"
                />
                <path d={star} fill={fill('accent')} stroke={tint} strokeWidth="2" transform="scale(.75)" />
              </>
            ) : (
              <circle
                r="8"
                fill={fill('lamp')}
                className={'ob-light ob-light-' + (i % 3)}
                stroke="#6a2900"
                strokeWidth="2"
              />
            )}
          </g>
        ))}
        <circle r="68" fill={fill('metal')} stroke="#2e0a3a" strokeWidth="6" />
        <circle r="57" fill={fill('accent')} stroke="#983714" strokeWidth="5" />
        <circle r="52" fill="none" stroke={neon} strokeWidth="3" />
        <g transform="scale(.90)">
          <Rocket id={id} />
        </g>
        <g transform="translate(0 -282)">
          {[1, -1].map((sign) => (
            <use
              key={sign}
              href={'#' + id + 'wing'}
              transform={'scale(' + sign + ' 1)'}
              fill={fill('metal')}
              stroke="#572034"
              strokeWidth="5"
            />
          ))}
          <g ref={pointer}>
            <path d="M-34 4L0 61L34 4L0 -27Z" stroke="#2d0737" strokeWidth="9" fill={fill('metal')} />
            <path d="M-22 7L0 46L22 7Z" fill={fill('accent')} stroke="#760e31" strokeWidth="3" />
            <path
              d="M0 -40L13 -16L39 -12L20 8L23 33L0 21L-23 33L-20 8L-39 -12L-13 -16Z"
              fill={fill('sun')}
              stroke="#5a1832"
              strokeWidth="5"
            />
            <path d="M-27 -9L-9 -12L0 -31L6 -15Z" fill="white" />
          </g>
        </g>
        <path d={star} transform="translate(-197 -198) scale(1.55)" fill="white" />
        <path d={star} transform="translate(212 176)" fill="white" />
      </g>
    </svg>
  );
});
