import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { reduceMotion } from './director';
import { Disc, Medal, Triumph } from './OrbitArt';
import {
  boardPrize,
  cometPosition,
  prize,
  wheelMotion,
  wheelProgress,
  wheelTick,
  type OrbitColor,
  type Point,
} from './orbit';
import './orbit.css';

export type OrbitCue =
  | 'prism'
  | 'flight'
  | 'impact'
  | 'redSpin'
  | 'greenSpin'
  | 'redTick'
  | 'greenTick'
  | 'wheelWin'
  | 'flip'
  | 'coin'
  | 'warp'
  | 'summary';

interface Cinematic {
  th: boolean;
  turbo: boolean;
  sfx: (cue: OrbitCue, value?: number) => void;
  onDone: () => void;
}

// The parent may redraw its live counters on every frame. Don't restart an animation or
// capture a stale session callback when a prop changes during that animation.
function useLatest<T>(value: T) {
  const current = useRef(value);
  useLayoutEffect(() => {
    current.current = value;
  });
  return current;
}

function useFinish(props: Cinematic) {
  const sent = useRef(false);
  return () => {
    if (sent.current) return;
    sent.current = true;
    props.onDone();
  };
}

function useEscape(skip: (() => void) | undefined) {
  const latest = useLatest(skip);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && latest.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        latest.current();
      }
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [latest]);
}

function buttonText(th: boolean) {
  return th ? 'ข้าม' : 'SKIP';
}

function Action({
  children,
  onClick,
  disabled = false,
  small = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <button className={'ob-action' + (small ? ' ob-quiet' : '')} onClick={onClick} disabled={disabled}>
      <span>{children}</span>
    </button>
  );
}

const indexStyle = (i: number): CSSProperties => ({ '--i': i }) as CSSProperties;
function Burst() {
  return (
    <div className="ob-burst" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <i key={i} style={indexStyle(i)} />
      ))}
    </div>
  );
}

function Cosmos() {
  return (
    <div className="ob-cosmos" aria-hidden="true">
      <div className="ob-rays">
        {Array.from({ length: 18 }, (_, i) => (
          <i key={i} style={indexStyle(i)} />
        ))}
      </div>
      <div className="ob-stars">
        {Array.from({ length: 23 }, (_, i) => (
          <i
            key={i}
            style={{
              ...indexStyle(i),
              left: ((i * 47) % 101) + '%',
              top: ((i * 121) % 97) + '%',
            }}
          />
        ))}
      </div>
    </div>
  );
}

function Banner({ name, title }: { name: string; title: string }) {
  return (
    <header className="ob-banner">
      <b>{name}</b>
      <h2>{title}</h2>
    </header>
  );
}

function center(target: Element | null, bounds: DOMRect, x: number, y: number) {
  const box = target?.getBoundingClientRect();
  // A positioned zero-size marker is a valid launch point on top of a 3D craft.
  if (!box || !target?.getClientRects().length) return { x: bounds.width * x, y: bounds.height * y };
  return { x: box.left + box.width / 2 - bounds.left, y: box.top + box.height / 2 - bounds.top };
}

// Positions the live glyph and the jewel trail in the same coordinate system. Re-measure
// moving endpoints on each flight frame (safe area, portrait changes, counter animation).
function trace(plane: HTMLElement, from: Point, to: Point, bend: Point, t: number) {
  const stopped = t >= 1;
  plane.style.visibility = 'visible';
  for (let i = 0; i < plane.children.length; i++) {
    const dot = plane.children[i] as HTMLElement;
    const time = Math.max(0, t - i * 0.017);
    const { x, y } = cometPosition(from, to, bend, time);
    const size = i ? (1 - i / 21) * (time > 0 && !stopped ? 1 : 0) : 1 + 0.35 * Math.sin(t * Math.PI);
    dot.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) scale(' + size + ')';
  }
}

function Sparks() {
  return Array.from({ length: 19 }, (_, i) => <i key={i} />);
}

interface PrismProps extends Cinematic {
  factor: number;
  before: number;
  after: number;
  fly: boolean;
  onWin: (cents: number) => void;
}

export function PrismFlight(props: PrismProps) {
  const { th, turbo, factor, before, after, fly } = props;
  const latest = useLatest(props);
  const flight = useRef<HTMLDivElement>(null);
  const skip = useRef(false);
  const [hit, setHit] = useState(false);
  const ready = after === 0;
  const requestSkip = () => {
    skip.current = true;
  };
  useEscape(fly ? requestSkip : undefined);
  useEffect(() => {
    const id = requestAnimationFrame(() => latest.current.sfx('prism', factor));
    return () => cancelAnimationFrame(id);
  }, [latest, factor]);

  useLayoutEffect(() => {
    const trail = flight.current!;
    const cabinet = trail.closest('.na-page')!;
    const head = cabinet.querySelector('[data-prism-origin]');
    const rocket = head ?? cabinet.querySelector('.na-hangar [data-engine="purple"]');
    const win = cabinet.querySelector('[data-orbit-win]') ?? cabinet.querySelector('.na-stats b[aria-live]');
    const reduced = reduceMotion();
    const pause = turbo ? 150 : 290;
    const travel = reduced ? 0 : turbo ? 450 : 590;
    const count = reduced ? 0 : turbo ? 500 : 720;
    const read = turbo ? 600 : 1160;
    const start = performance.now();
    let frame = 0,
      last = before,
      launched = false,
      landed = false;
    const draw = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const bounds = trail.getBoundingClientRect();
      const from = center(rocket, bounds, 0.185, 0.2);
      if (!head && rocket) from.y -= bounds.height * 0.17;
      if (!head) from.x = Math.max(bounds.width * 0.16, from.x);
      const to = center(win, bounds, 0.84, 0.86);
      const t =
        fly && !ready && (elapsed >= pause || skip.current)
          ? !travel || skip.current
            ? 1
            : Math.min(1, (elapsed - pause) / travel)
          : 0;
      if (t > 0 && !launched) {
        launched = true;
        if (t < 1) latest.current.sfx('flight', factor);
      }
      trace(trail, from, to, { x: -bounds.width * 0.28, y: bounds.height * 0.13 }, t * t);
      if (fly && ready && (skip.current || elapsed >= read)) {
        latest.current.onDone();
        return;
      }
      if (fly && !ready && t === 1) {
        if (!landed) {
          landed = true;
          setHit(true);
          latest.current.sfx('impact', factor);
        }
        const age = elapsed - pause - travel;
        const progress = !count || skip.current ? 1 : Math.min(1, Math.max(0, (age - 90) / count));
        const value = Math.round(before + (after - before) * (1 - (1 - progress) ** 3));
        if (last !== value) {
          latest.current.onWin(value);
          last = value;
        }
        if (age >= count + read || (skip.current && elapsed >= 190)) {
          latest.current.onDone();
          return;
        }
      }
      if (fly) frame = requestAnimationFrame(draw);
    };
    draw(start);
    // While the reels run only the static source matters. Leave the frame budget to WebGL.
    if (!fly) window.addEventListener('resize', redraw);
    function redraw() {
      draw(performance.now());
    }
    return () => {
      window.removeEventListener('resize', redraw);
      cancelAnimationFrame(frame);
    };
  }, [fly, latest, before, after, factor, ready, turbo]);

  const equation = prize(before) + ' × ' + factor + ' = ' + prize(after);
  return (
    <div className={'ob-layer ob-prism' + (fly ? ' is-flying' : '') + (hit ? ' is-hit' : '')}>
      <div className="ob-stage">
        <div ref={flight} className="ob-trace">
          <div className="ob-orb">
            {hit ? (
              <Burst />
            ) : (
              <>
                <strong>×{factor}</strong>
                {ready && fly && <small>{th ? 'พร้อมใช้' : 'READY'}</small>}
              </>
            )}
          </div>
          <Sparks />
        </div>
        {hit && (
          <output className="ob-equation" style={{ fontSize: Math.min(8.2, 148 / equation.length) + 'cqw' }}>
            {equation}
          </output>
        )}
        {fly && (
          <button className="ob-skip" onClick={requestSkip}>
            {buttonText(th)}
          </button>
        )}
      </div>
    </div>
  );
}

interface WheelProps extends Cinematic {
  color: OrbitColor;
  value: number;
}

export function OrbitWheel(props: WheelProps) {
  const { th, turbo, color, value } = props;
  const red = color === 'red';
  const title = red ? (th ? 'หมุนหาจำนวนกระดาน' : 'COIN BOARDS') : th ? 'หมุนหาจำนวนฟรีสปิน' : 'FREE SPINS';
  const unit = red ? (th ? 'กระดาน' : value === 1 ? 'BOARD' : 'BOARDS') : th ? 'ฟรีสปิน' : 'FREE SPINS';
  const rotor = useRef<SVGGElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const trail = useRef<HTMLDivElement>(null);
  const skip = useRef(false);
  const [phase, setPhase] = useState<'wait' | 'spin' | 'won' | 'exit'>('wait');
  const latest = useLatest(props);
  const requestSkip = () => {
    skip.current = true;
  };
  useEscape(phase === 'spin' ? requestSkip : undefined);

  useEffect(() => {
    if (phase === 'wait') return;
    const reduced = reduceMotion();
    const { step, target } = wheelMotion(color, value);
    const duration = reduced ? 0 : turbo ? 1660 : 3320;
    const start = performance.now();
    let frame = 0,
      tick = 0,
      started = false;
    const advance = (now: number) => {
      const elapsed = Math.max(0, now - start);
      if (phase === 'spin') {
        if (!started && !reduced) {
          latest.current.sfx(red ? 'redSpin' : 'greenSpin');
          started = true;
        }
        const t = skip.current || !duration ? 1 : Math.min(1, elapsed / duration);
        const angle = target * wheelProgress(t);
        const next = wheelTick(angle, step);
        rotor.current?.setAttribute('transform', 'rotate(' + angle + ')');
        if (t === 1) {
          pointer.current?.removeAttribute('transform');
          latest.current.sfx('wheelWin', value);
          setPhase('won');
          return;
        }
        if (tick !== next) {
          tick = next;
          latest.current.sfx(red ? 'redTick' : 'greenTick', tick);
        }
        const offset = Math.max(0, 1 - (angle / step - tick + 0.5) * 6);
        pointer.current?.setAttribute('transform', 'rotate(' + -offset * 11 + ')');
      } else if (phase === 'won') {
        if (elapsed >= (turbo ? 700 : 850)) {
          latest.current.sfx(red ? 'flip' : 'warp', value);
          setPhase('exit');
          return;
        }
      } else {
        const t = reduced ? 1 : Math.min(1, elapsed / (red ? 510 : 640));
        if (!red && trail.current) {
          const layer = trail.current;
          const cabinet = layer.closest('.na-page')!;
          const bounds = layer.getBoundingClientRect();
          const from = center(cabinet.querySelector('.ob-winning-wedge text'), bounds, 0.5, 0.36);
          const to = center(cabinet.querySelector('[data-orbit-free]'), bounds, 0.5, 0.12);
          trace(layer, from, to, { x: bounds.width * 0.2, y: 0 }, t * t);
        }
        if (t === 1) {
          if (!red) latest.current.sfx('impact', value);
          latest.current.onDone();
          return;
        }
      }
      frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [phase, red, color, turbo, value, latest]);

  const won = phase === 'won' || phase === 'exit';
  return (
    <div
      className={'ob-layer ob-wheel ob-' + color + ' ob-' + phase}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="ob-stage">
        <Cosmos />
        <Banner name={red ? 'VORTEX' : 'ECHO'} title={title} />
        <div className="ob-dial">
          <Disc color={color} rotor={rotor} pointer={pointer} landed={won ? value : undefined} />
          {phase === 'won' && <Burst />}
          {phase === 'exit' && red && (
            <div className="ob-morph">
              <Medal />
            </div>
          )}
        </div>
        <footer className="ob-footer" aria-live="polite">
          {won ? (
            <strong className="ob-result">
              {th ? 'ได้รับ' : 'YOU WON'} {value} {unit}
            </strong>
          ) : (
            <Action
              onClick={phase === 'wait' ? () => setPhase('spin') : requestSkip}
              small={phase === 'spin'}
            >
              {phase === 'wait' ? (th ? 'หมุนวงล้อ' : 'SPIN WHEEL') : buttonText(th)}
            </Action>
          )}
        </footer>
        {phase === 'exit' && !red && (
          <>
            <div className="ob-warp" aria-hidden="true">
              <Burst />
            </div>
            <div className="ob-trace" ref={trail}>
              <div className="ob-orb">
                <strong>{value}</strong>
              </div>
              <Sparks />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface BoardProps extends Cinematic {
  board: number;
  boards: number;
  values: readonly number[];
  revealed: readonly number[];
  previous: number;
  onReveal: (index: number) => Promise<void>;
}

function CoinTrail({ index, land, turbo }: { index: number; land: () => void; turbo: boolean }) {
  const trail = useRef<HTMLDivElement>(null);
  const latest = useLatest(land);
  useLayoutEffect(() => {
    const plane = trail.current!;
    const cabinet = plane.closest('.ob-vault')!;
    const coin = cabinet.querySelector('[data-coin="' + index + '"]');
    const start = performance.now();
    const delay = turbo ? 210 : 365;
    let frame = 0;
    const draw = (now: number) => {
      const t = Math.min(1, (now - start - delay) / (turbo ? 220 : 375));
      if (t >= 1) {
        latest.current();
        return;
      }
      if (t > 0) {
        const bounds = plane.getBoundingClientRect();
        const from = center(coin, bounds, 0.5, 0.5),
          to = center(cabinet.querySelector('[data-coin-total]'), bounds, 0.75, 0.2);
        trace(
          plane,
          from,
          to,
          {
            x: from.x > bounds.width * 0.6 ? bounds.width * 0.09 : -bounds.width * 0.1,
            y: -bounds.height * 0.045,
          },
          t,
        );
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [index, latest, turbo]);
  return (
    <div ref={trail} className="ob-trace ob-coin-trail" aria-hidden="true">
      <div className="ob-chit">
        <Medal />
      </div>
      <Sparks />
    </div>
  );
}

export function OrbitCoins(props: BoardProps) {
  const { board, boards, values, revealed, previous, th, turbo } = props;
  const title = th ? 'พลิกเหรียญรับรางวัล' : 'FLIP THE COINS';
  const finish = useFinish(props);
  const latest = useLatest(props);
  const [flying, setFlying] = useState<number[]>([]);
  const [auto, setAuto] = useState(false);
  const [pending, setPending] = useState(false);
  const [fast, setFast] = useState(false);
  const speed = useRef(reduceMotion());
  const queue = useRef<number[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const locked = useRef(new Set(revealed));
  const all = useRef(false);
  const side = Math.sqrt(values.length);
  const landed = revealed.filter((i) => !flying.includes(i));
  const subtotal = boardPrize(values, landed);
  const total = previous + subtotal;
  const last = board === boards;
  const complete = !pending && landed.length === values.length;
  const amount = last ? total : subtotal;
  const skip = () => {
    speed.current = true;
    setFast(true);
    setFlying([]);
  };
  useEscape(auto && !complete ? skip : undefined);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Reserve on pointer activation, then serialize commits. Opening the remainder must
  // coexist with an in-flight individual tap and a storage write that may be asynchronous.
  async function reveal(indices: number[]) {
    if (all.current) return;
    for (const i of indices)
      if (!locked.current.has(i) && !latest.current.revealed.includes(i)) {
        locked.current.add(i);
        queue.current.push(i);
      }
    if (indices.length > 1) {
      all.current = true;
      setAuto(true);
    }
    if (running.current || !queue.current.length) return;
    running.current = true;
    setPending(true);
    while (queue.current.length && alive.current) {
      const i = queue.current.shift()!;
      if (!speed.current) latest.current.sfx('flip', i);
      try {
        await latest.current.onReveal(i);
      } catch {
        // A rejected commit is never shown as a prize. The session reports the failure.
        for (const k of [i, ...queue.current]) locked.current.delete(k);
        queue.current = [];
        all.current = false;
        if (alive.current) setAuto(false);
        break;
      }
      if (!alive.current) return;
      if (!speed.current) setFlying((keys) => [...keys, i]);
      else if (!queue.current.length) latest.current.sfx('coin', i);
      if (all.current && !speed.current && queue.current.length)
        await new Promise((resolve) => window.setTimeout(resolve, turbo ? 72 : 115));
    }
    running.current = false;
    if (alive.current) setPending(false);
  }
  const action = complete
    ? last
      ? th
        ? 'รับรางวัล'
        : 'COLLECT'
      : th
        ? 'กระดานถัดไป'
        : 'NEXT BOARD'
    : auto
      ? buttonText(th)
      : th
        ? 'เปิดทั้งหมด'
        : 'OPEN ALL';
  return (
    <div
      className={
        'ob-layer ob-vault ob-red' +
        (complete ? ' is-complete' : '') +
        (turbo ? ' is-turbo' : '') +
        (fast ? ' is-fast' : '')
      }
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="ob-stage">
        <Cosmos />
        <Banner
          name={'VORTEX  ·  ' + (th ? 'กระดาน' : 'BOARD') + '  ' + board + '/' + boards}
          title={title}
        />
        <div className="ob-meter">
          <div>
            {th ? 'กระดานนี้' : 'THIS BOARD'}
            <b>{prize(subtotal)}</b>
          </div>
          <div>
            {th ? 'ยอดรวมทุกกระดาน' : 'ALL BOARDS'}
            <b key={total} data-coin-total="" aria-live="polite">
              {prize(total)}
            </b>
          </div>
        </div>
        <div className="ob-tray" style={{ '--side': side } as CSSProperties}>
          {values.map((value, i) => {
            const open = revealed.includes(i);
            const row = Math.floor(i / side);
            const offset = (side - 1) / 2;
            const css = {
              '--dx': (offset - (i % side)) * 105 + '%',
              '--dy': (offset - row) * 105 + '%',
              '--i': i,
              '--width': Math.min(23, 136 / prize(value).length) + 'cqw',
            } as CSSProperties;
            return (
              <button
                key={i}
                data-coin={i}
                className={'ob-coin' + (open ? ' is-open' : '') + (flying.includes(i) ? ' is-turning' : '')}
                style={css}
                disabled={open || auto}
                aria-label={(th ? 'เหรียญที่ ' : 'Coin ') + (i + 1) + (open ? ' ' + prize(value) : '')}
                onClick={() => void reveal([i])}
              >
                <span className="ob-edge">
                  <span className="ob-face">
                    <Medal />
                  </span>
                  <span className="ob-face ob-other">
                    <Medal open />
                    {open && <b>{prize(value)}</b>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="ob-progress" aria-live="polite">
          {complete ? (
            <>
              <span>
                {last
                  ? th
                    ? 'รางวัลรวมจากการพลิกเหรียญ'
                    : 'COIN FLIP TOTAL'
                  : th
                    ? 'รางวัลกระดานนี้'
                    : 'BOARD COMPLETE'}
              </span>
              <strong>{prize(amount)}</strong>
            </>
          ) : (
            <>
              <span>
                {th ? 'แตะเหรียญเพื่อเปิด' : 'TAP A COIN'}　{revealed.length}/{values.length}
              </span>
              <div aria-hidden="true">
                {values.map((_, i) => (
                  <i key={i} data-lit={i < revealed.length} />
                ))}
              </div>
            </>
          )}
        </div>
        {complete && <Burst />}
        {flying.map((i) => (
          <CoinTrail
            key={i}
            index={i}
            turbo={turbo}
            land={() => {
              latest.current.sfx('coin', i);
              setFlying((keys) => keys.filter((k) => k !== i));
            }}
          />
        ))}
        <footer className="ob-footer">
          <Action
            onClick={complete ? finish : auto ? skip : () => void reveal(values.map((_, i) => i))}
            disabled={!complete && fast}
            small={!complete && auto}
          >
            {action}
          </Action>
        </footer>
      </div>
    </div>
  );
}

interface SummaryProps extends Cinematic {
  base: number;
  coins: number;
  free: number;
  spins: number;
  hold: number;
  jackpot: number;
  total: number;
}

export function OrbitSummary(props: SummaryProps) {
  const { th, turbo, base, coins, free, spins, hold, jackpot, total } = props;
  const finish = useFinish(props);
  const latest = useLatest(props);
  const title = th ? 'รางวัลรวม' : 'TOTAL WIN';
  const [count, setCount] = useState(0);
  const skip = useRef(false);
  useEscape(() => {
    skip.current = true;
  });
  useEffect(() => {
    const start = performance.now();
    const duration = reduceMotion() ? 0 : turbo ? 520 : 1120;
    let frame = 0,
      played = false;
    const draw = (now: number) => {
      if (!played) {
        played = true;
        latest.current.sfx('summary', total);
      }
      const t = duration && !skip.current ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      setCount(Math.round(total * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [total, turbo, latest]);
  const rows: [string, number, string][] = [[th ? 'เกมหลัก' : 'BASE GAME', base, 'purple']];
  if (coins > 0) rows.push([th ? 'พลิกเหรียญ' : 'COIN FLIP', coins, 'red']);
  if (spins > 0 || free > 0)
    rows.push([th ? 'ฟรีสปิน ' + spins + ' ครั้ง' : spins + ' FREE SPINS', free, 'green']);
  if (hold > 0) rows.push(['HOLD & WIN', hold, 'blue']);
  if (jackpot > 0) rows.push([th ? 'แจ็กพอต' : 'JACKPOT', jackpot, 'gold']);
  return (
    <div className="ob-layer ob-summary" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ob-stage">
        <Cosmos />
        <Banner name="To The Moon" title={title} />
        <button
          className="ob-sum"
          onClick={() => {
            skip.current = true;
          }}
          aria-label={title + ' ' + prize(total)}
          style={{ fontSize: Math.min(18, 156 / prize(total).length) + 'cqw' }}
        >
          {prize(count)}
        </button>
        <Triumph />
        <dl className="ob-ledger" style={{ '--rows': rows.length } as CSSProperties}>
          {rows.map(([label, n, hue], i) => (
            <div className={'ob-' + hue} key={hue} style={indexStyle(i)}>
              <dt>{label}</dt>
              <dd>{prize(n)}</dd>
            </div>
          ))}
        </dl>
        <Burst />
        <footer className="ob-footer">
          <Action onClick={finish}>{th ? 'รับรางวัล' : 'COLLECT'}</Action>
        </footer>
      </div>
    </div>
  );
}
