import { useId } from 'react';
import { art, fmt } from './director';

type Props = { lines: number; win: number; th: boolean; turbo: boolean };

// Render the same live glyphs for the face, bevel and dark outer keyline.
function Lettering({ id, gold = false }: { id: string; gold?: boolean }) {
  const ref = '#' + id;
  return (
    <g className={gold ? 'na-combo-money' : 'na-combo-title'}>
      <use href={ref} y="12" stroke="#020931" strokeWidth="29" fill="#020931" />
      <use href={ref} y="7" stroke="#146bff" strokeWidth="26" fill="#146bff" />
      <use href={ref} y="2" stroke="#070f49" strokeWidth="24" fill="#070f49" />
      <use href={ref} y="8" stroke={gold ? '#b52b03' : 'var(--rim)'} strokeWidth="7" />
      <use href={ref} y="4" stroke={gold ? '#ff8200' : 'var(--lip)'} strokeWidth="5" />
      <use href={ref} fill={`url(#${id}-face)`} stroke={gold ? '#fff87c' : 'white'} strokeWidth="2" />
      {gold && (
        <g clipPath={`url(#${id}-cut)`}>
          <path className="na-combo-glint" d="M0 110h43L-21 240h-43Zm57 0h11L4 240H-7Z" fill="white" />
        </g>
      )}
    </g>
  );
}

export function ComboBurst({ lines, win, th, turbo }: Props) {
  const id = useId();
  const amount = '+' + fmt(win);
  const headline = lines === 1 ? (th ? 'ชนะ 1 เส้น' : '1 LINE') : th ? 'คอมโบ ' : 'COMBO ';
  return (
    <svg
      className="na-combo"
      data-chain={Math.min(lines, 4)}
      data-turbo={turbo}
      viewBox="0 0 1000 196"
      strokeLinejoin="round"
      paintOrder="stroke fill"
      textAnchor="middle"
      aria-hidden="true"
    >
      <defs>
        <text
          id={id + '-title'}
          x="317"
          y="100"
          fontSize={lines === 1 ? 97 : 102}
          letterSpacing="4"
          textLength={lines === 1 ? 418 : 446}
          lengthAdjust="spacingAndGlyphs"
        >
          {headline}
          {lines > 1 && <tspan fontSize="136">{lines}</tspan>}
        </text>
        <text
          id={id + '-money'}
          x="315"
          y="228"
          fontSize="154"
          letterSpacing="6"
          textLength={amount.length >= 4 ? 488 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {amount}
        </text>
        <clipPath id={id + '-money-cut'}>
          <use href={'#' + id + '-money'} />
        </clipPath>
        <linearGradient id={id + '-title-face'} x2="0" y2="1">
          <stop offset=".36" stopColor="white" />
          <stop offset=".54" stopColor="var(--shine)" />
          <stop offset=".55" stopColor="var(--tint)" />
          <stop offset=".81" stopColor="white" />
        </linearGradient>
        <linearGradient id={id + '-money-face'} x2="0" y2="1">
          <stop offset=".18" stopColor="#fffff3" />
          <stop offset=".49" stopColor="#fff747" />
          <stop offset=".5" stopColor="#ffb000" />
          <stop offset=".78" stopColor="#ffe315" />
          <stop offset="1" stopColor="#fffbac" />
        </linearGradient>
        <g id={id + '-fin'}>
          <path
            d="M207 106 10 50l60 71-41-8 65 60-26-2 91 51 63-52Z"
            fill="#0628a1"
            stroke="#050936"
            strokeWidth="13"
          />
          <path
            d="m19 57 167 53-70 13-40-5Z M48 123l90 14-25 26Z M92 178l66-3-4 32Z"
            fill="#ff9e00"
            stroke="#fff383"
            strokeWidth="5"
          />
          <path d="m23 61 122 49-72-13Z M54 127l62 17-37 1Z" fill="#fffbd2" />
          <path d="M81 108 203 127 146 151Z M89 153l92 8-31 20Z" fill="#f52635" />
        </g>
        <g id={id + '-rays'} fill="#fff9bc" stroke="#ffaf00" strokeWidth="6">
          <path d="M241 122 68 -32 204 63 183 -38 293 114Z M195 147 -30 103 87 151 -12 201Z M232 189 57 278 153 203Z" />
        </g>
        <svg id={id + '-star'} width="90" height="90" viewBox="0 0 384 384">
          <image href={art('pops')} width="768" height="768" />
        </svg>
      </defs>
      <g transform="translate(0 2) scale(1.5625 .73)">
        <g className="na-combo-rays">
          <use href={'#' + id + '-rays'} />
          <use href={'#' + id + '-rays'} transform="translate(640) scale(-1 1)" />
        </g>
        {lines > 1 && (
          <g className="na-combo-wings">
            <use href={'#' + id + '-fin'} />
            <use href={'#' + id + '-fin'} transform="translate(640) scale(-1 1)" />
          </g>
        )}
        <g className="na-combo-stars">
          <use href={'#' + id + '-star'} transform="translate(-10 22) rotate(-17)" />
          <use href={'#' + id + '-star'} transform="translate(567 0) rotate(18)" />
          <path
            fill="white"
            stroke="#ffab00"
            strokeWidth="4"
            d="M88 167q2 38 30 42-28 4-30 42-3-38-30-42 27-4 30-42ZM549 160q2 36 28 39-26 4-28 39-3-35-28-39 25-3 28-39Z"
          />
        </g>
      </g>
      <g transform="translate(-9 37) scale(.9 .96)">
        <Lettering id={id + '-title'} />
      </g>
      <g transform="translate(471 -60) scale(.78 .88)">
        <Lettering id={id + '-money'} gold />
      </g>
    </svg>
  );
}
