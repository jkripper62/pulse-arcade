import { BONUS_TIME } from './fusionTiming';
import { JACKPOT_MULTS } from '../triple-rocket/math';
import { useEffect, useId, useRef, useState } from 'react';
import { countAmount, prizeCues, type Award } from '../triple-rocket/presentation';
import { fmt, reduceMotion } from './director';
import type { NovaSound } from './sound';
import type { FusionOutcome } from './fusion';

const labels: Record<Award, string> = {
  big: 'BIG WIN',
  mega: 'MEGA WIN',
  euphoria: 'STELLAR WIN',
  grand: 'GRAND',
  total: 'TOTAL WIN',
};

// One lettering plate for both the wheel and the podium. Reuse the same
// glyphs for each bevel so the edges stay registered at all screen sizes.
export function FlightTitle({ text }: { text: string }) {
  const id = useId();
  const letters = `#${id}-type`;
  const width = text.length > 8 ? 800 : 600;
  return (
    <svg
      className="na-flight-title"
      role="img"
      aria-label={text}
      viewBox={`0 0 ${width} 148`}
      strokeLinejoin="round"
      paintOrder="stroke fill"
    >
      <defs>
        <text
          id={id + '-type'}
          fontStyle="italic"
          fontWeight="900"
          fontSize="144"
          letterSpacing="9"
          textAnchor="middle"
          x={width / 2}
          y="108"
          textLength={width - 54}
          lengthAdjust="spacingAndGlyphs"
        >
          {text}
        </text>
        <linearGradient id={id + '-foil'} x2="0" y2="1">
          <stop stopColor="#fffdee" />
          <stop offset=".28" stopColor="#e4ffff" />
          <stop offset=".53" stopColor="#b4f5ff" />
          <stop offset=".54" stopColor="#30adff" />
          <stop offset=".83" stopColor="#69ebff" />
          <stop offset="1" stopColor="#fff68c" />
        </linearGradient>
        <clipPath id={id + '-cut'}>
          <use href={letters} />
        </clipPath>
      </defs>
      <use href={letters} y="12" fill="#030a32" stroke="#030a32" strokeWidth="26" />
      <use href={letters} y="8" fill="#1051bb" stroke="#1051bb" strokeWidth="24" />
      <use href={letters} y="3" fill="#0a0d39" stroke="#0a0d39" strokeWidth="23" />
      <use href={letters} y="7" fill="#0c419e" stroke="#0c419e" strokeWidth="7" />
      <use href={letters} y="4" fill="#168ffd" stroke="#168ffd" strokeWidth="5" />
      <use href={letters} fill={`url(#${id}-foil)`} stroke="#cbffff" strokeWidth="3" />
      <g clipPath={`url(#${id}-cut)`}>
        <path className="na-title-flash" d="M0 0h42L-8 118h-42zM54 0h10L14 118H4Z" fill="#fff" />
      </g>
    </svg>
  );
}

export function WinShow({
  award,
  bet,
  win,
  demo,
  sound,
  dismiss,
  th,
  count,
  summary,
}: {
  award: Award;
  bet: number;
  win: number;
  demo: boolean;
  sound: NovaSound;
  dismiss: () => void;
  th: boolean;
  count?: number;
  summary?: Pick<FusionOutcome, 'baseCents' | 'frames'>;
}) {
  const amount = useRef<HTMLSpanElement>(null);
  const skip = useRef(false);
  const [done, setDone] = useState(false);
  const grand = award === 'grand';
  const boards = summary?.frames.at(-1);
  const grands = boards?.filter((b) => b.grand).length ?? 0;
  const total = fmt(win);
  const headline = grand ? JACKPOT_MULTS.GRAND * bet : win;
  // Leave room for decimal cents while a fractional win rolls up.
  const places = fmt(Math.floor(headline)).length + (Number.isInteger(headline) ? 0 : 3);
  const hint = done ? (th ? 'แตะเพื่อเล่นต่อ' : 'TAP TO CONTINUE') : th ? 'แตะเพื่อดูยอดรวม' : 'TAP TO REVEAL';
  useEffect(() => {
    const { duration: baseDuration, major, quiet } = prizeCues(grands ? 'grand' : award, win, bet);
    const duration = baseDuration * (summary ? BONUS_TIME : 1);
    const start = performance.now(),
      still = reduceMotion();
    let frame = 0;
    function tick(t: number) {
      const p = skip.current || still ? 1 : Math.min(1, Math.max(0, (t - start) / duration));
      if (amount.current) amount.current.textContent = fmt(countAmount(headline, p));
      if (p < 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      if (!quiet) sound.finishCount(major);
      setDone(true);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [award, bet, win, sound, headline, grands, summary]);
  return (
    <button
      aria-label={labels[award] + ' ' + total + ' · ' + hint}
      className={'na-win' + (done ? ' is-settled' : '') + (grand ? ' na-grand' : '')}
      onClick={() => {
        if (done) dismiss();
        else skip.current = true;
      }}
    >
      <span className="na-win-body">
        {demo && <small>DEMO</small>}
        <strong className="na-win-name">
          <FlightTitle text={labels[award]} />
        </strong>
        {grand && <b>JACKPOT</b>}
        <span
          ref={amount}
          className="na-number"
          style={{ fontSize: `min(${Math.min(20, 131 / places)}cqw, ${grand ? 10.5 : 13}dvh)` }}
        >
          0
        </span>
      </span>
      {grand && <span className="na-grand-box" />}
      {boards && summary && (
        <span className="na-board-receipt">
          {grands > 0 && (
            <strong>
              {['', 'GRAND', 'DOUBLE GRAND', 'TRIPLE GRAND'][grands]} · {fmt(5000 * bet * grands)}
            </strong>
          )}
          <span>
            {boards.map((board, i) => (
              <span key={i}>
                <b>
                  {'ABC'[i]}
                  {board.grand && ' ★'}
                </b>{' '}
                {fmt(board.totalCents / 100)}
              </span>
            ))}
          </span>
          {summary.baseCents > 0 && (
            <em>
              + {th ? 'เส้นจ่าย' : 'LINES'} {fmt(summary.baseCents / 100)}
            </em>
          )}
        </span>
      )}
      <span className="na-win-footer">
        {count !== undefined && (
          <strong>
            {count} / 15
            {grand && (
              <span>
                {th ? 'รวมทั้งรอบ' : 'TOTAL WIN'} · {total}
              </span>
            )}
          </strong>
        )}
        <small>{hint}</small>
      </span>
    </button>
  );
}
