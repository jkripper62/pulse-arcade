import { useId } from 'react';
import type { RocketId } from '../triple-rocket/math';

// The visible name and the longer, tappable explanation share the same translation.
export function roleCopy(id: RocketId, th: boolean, boards?: number) {
  const ranges = {
    purple: [
      'ตัวคูณเหรียญ',
      'COIN MULTI',
      '×2  ×3  ×4',
      'สิงโตม่วงคูณเหรียญเงินที่ล็อกไว้แล้ว ×2 ×3 หรือ ×4 คูณซ้ำได้ สูงสุด 500 เท่าของเดิมพันต่อเหรียญ',
      'Purple multiplies locked cash coins by ×2, ×3 or ×4. A coin can be boosted again, up to 500× your bet.',
    ],
    red: [
      'คูณกระดาน',
      'MULTI BOARD',
      (boards ?? '1–3') + (th ? ' กระดาน' : boards === 1 ? ' BOARD' : ' BOARDS'),
      'สิงโตแดงเปิด 1–3 กระดาน แต่ละกระดานเริ่มด้วยเหรียญชุดเดียวกัน แล้วเก็บรางวัลและนับรีสปินแยกกัน',
      'Red opens 1–3 boards with the same starting coins. Each board has its own prizes and respin counter.',
    ],
    green: [
      'เพิ่มรีสปิน',
      'RESPINS',
      th ? '4 รีสปิน' : '4 TURNS',
      'สิงโตเขียวเพิ่มรีสปินจาก 3 เป็น 4 ครั้ง เมื่อได้เหรียญใหม่จะเติมกลับเป็น 4 เฉพาะกระดานนั้น',
      'Green increases respins from 3 to 4. A new coin refills only its board to 4.',
    ],
  };
  const parts = ranges[id];
  return { title: parts[th ? 0 : 1], detail: parts[th ? 3 : 4], value: parts[2] };
}

// Hand-cut terminal strokes and a second, offset gold face for the festival signs.
const brush: Record<string, string> = {
  A: 'M0 30L7 3 5 1 20 0 24 30 15 29 15 24H10L9 29ZM11 18H15L14 8Z',
  B: 'M1 30L3 4 0 1 15 0Q27 0 20 14Q26 29 15 29ZM10 7V12H13Q17 7 13 7ZM10 18V23H13Q18 18 13 18Z',
  C: 'M22 0L20 10 17 7H12Q6 9 9 21Q11 24 22 20L19 29Q-1 33 1 14Q2 0 14 1Z',
  D: 'M1 30L3 4 0 1 13 0Q25 0 22 16Q21 29 10 29ZM10 7L9 23Q14 23 15 15Q16 6 10 7Z',
  E: 'M2 5L0 1 22 0 21 8 11 7 10 12 20 11 18 18H10L9 23 22 21 19 29 0 30Z',
  G: 'M23 0L21 9 18 7H13Q8 7 8 17Q8 24 14 23L15 18H11L12 13 23 12 21 29Q-1 34 1 16Q2 0 14 1Z',
  H: 'M0 1L11 0 10 12H14L15 1 24 0 21 29 13 30 14 19H9L8 29 0 30 3 4Z',
  I: 'M0 1L23 0 21 7H16L14 23 22 22 20 29 0 30 1 23H6L8 8H3Z',
  J: 'M3 1L23 0 20 6 19 20Q18 32 0 30L1 21Q10 26 11 19L12 7H4Z',
  L: 'M0 1L13 0 10 5 9 22 23 20 20 29 0 30 3 4Z',
  M: 'M1 30L3 5 0 1 10 0 13 10 17 1 24 0 22 29 15 30 17 12 11 24 8 14 7 29Z',
  N: 'M0 30L3 5 0 1 10 0 16 15 16 1 24 0 21 29 13 30 8 16 7 29Z',
  O: 'M1 14Q2 0 14 0Q25 0 22 16Q21 30 9 30Q-2 30 1 14ZM9 15Q7 25 11 23Q14 23 15 14Q16 6 13 7Q10 6 9 15Z',
  P: 'M0 30L3 4 0 1 14 0Q24 0 22 10Q21 21 9 20L8 29ZM10 7L9 14Q15 14 15 10Q16 6 10 7Z',
  R: 'M0 30L3 4 0 1 14 0Q25 0 22 10Q21 16 17 17L23 29 13 30 9 19 8 29ZM10 7L9 13Q15 13 15 9Q16 6 10 7Z',
  S: 'M22 0L21 9Q9 5 10 10Q10 11 17 13Q25 16 20 25Q17 31 0 30L1 21Q13 26 13 21Q14 20 6 17Q0 15 2 8Q4 0 15 1Z',
  T: 'M0 1L24 0 22 9 16 8 14 29 5 30 8 8 2 9Z',
  U: 'M0 1L11 0 9 20Q9 25 13 22L16 1 24 0 21 20Q19 30 10 30Q-1 30 1 20L3 4Z',
  V: 'M0 1L10 0 11 20 16 1 25 0 14 29 5 30 3 5Z',
  W: 'M0 1L8 0 8 16 12 5 16 15 18 1 25 0 20 29 13 30 11 20 8 29 2 30Z',
  X: 'M0 1L10 0 13 9 17 1 25 0 16 15 23 29 14 30 11 21 6 29 0 30 8 15Z',
};
export function Lettering({ text }: { text: string }) {
  const id = useId().replace(/:/g, '');
  let w = 0;
  const glyphs = [...text].map((c, i) => {
    const x = w;
    w += c === ' ' ? 10 : 25;
    return brush[c] && <path key={i} d={brush[c]} transform={'translate(' + x + ' 0)'} />;
  });
  return (
    <span className="rr-brush">
      <span className="rr-sr">{text}</span>
      <svg aria-hidden="true" viewBox={'-3 -3 ' + (w + 11) + ' 40'} preserveAspectRatio="none">
        <defs>
          <linearGradient id={id + 'metal'} x2="0" y2="1">
            <stop stopColor="#fffef1" />
            <stop offset=".45" stopColor="#fff6aa" />
            <stop offset=".53" stopColor="#ffce39" />
            <stop offset="1" stopColor="#fff478" />
          </linearGradient>
          <g id={id + 'word'} transform="translate(5 0) skewX(-9)" fillRule="evenodd">
            {glyphs}
          </g>
        </defs>
        <g strokeLinejoin="round">
          <use href={'#' + id + 'word'} y="3" stroke="#65131a" strokeWidth="5" />
          <use href={'#' + id + 'word'} y="2" fill="#ed7708" stroke="#75191b" strokeWidth="3" />
          <use href={'#' + id + 'word'} fill={'url(#' + id + 'metal)'} stroke="#fff6c1" strokeWidth=".52" />
        </g>
      </svg>
    </span>
  );
}

export function Plaque({ max = false }: { max?: boolean }) {
  const d = max
    ? 'M3 31L12 13 38 9Q48 2 80 5Q112 2 122 9L148 13 157 31 147 51 116 51 108 57H52L44 51 13 51Z'
    : 'M3 30L17 6Q80 2 143 6L157 30 143 53Q80 57 17 53Z';
  return (
    <svg className="rr-plaque" aria-hidden="true" viewBox="0 0 160 60" preserveAspectRatio="none">
      <path d={d} fill="url(#rr-frame)" stroke="#65150b" strokeWidth="2.6" strokeLinejoin="round" />
      <path
        d={d}
        transform="translate(5 4) scale(.9375 .86)"
        fill="var(--shade)"
        stroke="#752606"
        strokeWidth="2"
      />
      <path
        d={d}
        transform="translate(7 6) scale(.9125 .8)"
        fill="url(#rr-polish)"
        stroke="var(--base)"
        strokeWidth="2"
      />
      {[false, true].map((flip) => (
        <g key={+flip} transform={flip ? 'translate(160 0) scale(-1 1)' : undefined}>
          <path d="M5 31L17 8 43 7 21 11Z" fill="#fff9bc" />
          <path d="M6 30L12 22 17 30 12 38Z" fill="url(#rr-frame)" stroke="#862601" strokeWidth=".9" />
          {max && (
            <g fill="url(#rr-frame)" stroke="#842501" strokeWidth="1.3">
              <path d="M17 27Q-2 27 2 6Q10 15 27 13L12 18Q5 16 10 22Q20 17 17 27Z" />
              <path d="M6 36Q22 28 20 42Q15 48 10 41L26 53Q7 53 6 36Z" />
            </g>
          )}
        </g>
      ))}
      {max && (
        <g fill="url(#rr-frame)" stroke="#872205" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M58 8L51 -8 70 0 80 -14 90 0 109 -8 102 8Q80 5 58 8Z" />
          <path d="M54 7Q65 -3 77 5Q70 13 54 7M106 7Q95 -3 83 5Q90 13 106 7Z" />
          <path d="M80 -9L86 0 80 8 74 0Z" fill="var(--base)" />
          <path d="M80 -6L82 -2 78 1Z" fill="#fff" />
        </g>
      )}
    </svg>
  );
}
export function Paint() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="rr-defs">
      <defs>
        <linearGradient id="rr-frame" x2=".1" y2="1">
          {['#fffbd1', '#fff27d', '#ffb109', '#fff9c6', '#ffba19', '#a34807', '#ffe359'].map(
            (stopColor, i) => (
              <stop key={i} offset={i / 6} stopColor={stopColor} />
            ),
          )}
        </linearGradient>
        <linearGradient id="rr-polish" x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".65" />
          <stop offset=".16" stopColor="#fff" stopOpacity=".25" />
          <stop offset=".49" stopOpacity="0" />
          <stop offset=".53" stopOpacity=".22" />
          <stop offset=".84" stopOpacity=".12" />
          <stop offset="1" stopColor="#fff" stopOpacity=".2" />
        </linearGradient>
      </defs>
    </svg>
  );
}
