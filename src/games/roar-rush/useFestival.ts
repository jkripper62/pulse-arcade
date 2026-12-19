import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { WalletProvider } from '../../core/contracts';
import { InsufficientFundsError } from '../../core/wallet';
import { BET_LEVELS, ROCKET_IDS, type RocketGrid, type RocketWinLine } from '../triple-rocket/math';
import { FusionSession, type FusionRequest } from '../nova-ascent/fusionSession';
import type { FusionFrame } from '../nova-ascent/fusion';
import { respinMs } from '../nova-ascent/fusionTiming';
import { clearPartialTurn, hasPartialTurn, turnEffects, visibleBoards, type Impact } from './reveal';
import { stage, footfalls, drumsMs, entranceMs, burst, Clock, collect, pounce } from './motion';
import { dancePhase, gateBeats, gatePhase } from './gateTiming';
import { FestivalSound } from './sound';

type Round = NonNullable<FusionSession['pending']>;
export type Phase =
  | 'idle'
  | 'spin'
  | 'collect'
  | 'launch'
  | 'intro'
  | 'opening'
  | 'boards'
  | 'respin'
  | 'strike'
  | 'tally'
  | 'total';
// The rehearsal vault in FusionSession starts at the three reference levels.
const rehearsal = [1, 5, 10];
const initial: RocketGrid = [
  ['A', 'FAN', 'Q'],
  ['DRUM', 'ROCKET_PURPLE', 'ROCKET_RED'],
  ['FROG', 'WILD', 'K'],
  ['K', 'ROCKET_GREEN', 'DRUM'],
  ['ENVELOPE', 'J', 'FROG'],
];
const amount = (r: Round, frame: FusionFrame) =>
  r.baseCents + frame.reduce((sum, b) => sum + b.totalCents, 0);

export function useFestival(wallet: WalletProvider, th: boolean) {
  const root = useRef<HTMLDivElement>(null);
  const [session] = useState(() => new FusionSession(wallet, 'roar-rush'));
  const [audio] = useState(() => new FestivalSound());
  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(() =>
    Number(
      session.pending?.bet ?? BET_LEVELS.find((n) => n === Number(localStorage.getItem('rr_stake'))) ?? 10,
    ),
  );
  const [balance, setBalance] = useState(wallet.getSnapshot?.().balance ?? 0);
  const [round, setRound] = useState<Round | null>(null);
  const [grid, setGrid] = useState(initial);
  const [stops, setStops] = useState(5);
  const [combo, setCombo] = useState(0);
  const [lines, setLines] = useState<RocketWinLine[]>([]);
  const [win, setWin] = useState(0);
  const [auto, setAuto] = useState(0);
  const [autoBonus, setAutoBonus] = useState(false);
  const [fast, setFast] = useState(false);
  const [mute, setMute] = useState(false);
  const [busy, setBusy] = useState(true);
  const [frame, setFrame] = useState<FusionFrame>();
  const [impact, setImpact] = useState<Impact>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const [arrived, setArrived] = useState([0, 0, 0]);
  const [growth, setGrowth] = useState(0);
  const [boardCount, setBoardCount] = useState(1);
  useEffect(() => {
    if (!growth || growth === 10) return;
    const timer = setTimeout(() => {
      setGrowth(growth + 1);
      audio.chime(growth);
      audio.drum(0.4 + 0.05 * growth, 0.8 + 0.04 * growth);
      if (growth === 9) audio.fanfare();
    }, 810);
    return () => clearTimeout(timer);
  }, [growth, audio]);
  const lock = useRef(true);
  const anim = useRef<Clock | null>(null);
  const autoOn = frame ? autoBonus : auto > 0;
  const bonusMusic = !!frame || phase === 'intro';
  useEffect(() => {
    audio.bonus(bonusMusic);
  }, [audio, bonusMusic]);
  const skip = () => {
    if (anim.current) anim.current.skip = true;
    audio.silenceVoice();
  };
  const setStake = (n: number) => {
    setBet(n);
    localStorage.setItem('rr_stake', String(n));
    setWin(0);
    setRound(null);
    setLines([]);
    setGrid(initial);
    setPreview(false);
    setGrowth(0);
  };
  const toggleMute = () => {
    audio.mute(!mute);
    setMute(!mute);
  };

  // Exactly one cursor advance for the entire set of boards. On entry this
  // places the seed coins. On SPIN it settles one turn of every live board.
  async function revealTurn(previous: Round, clock: Clock) {
    const opening = previous.cursor < 0;
    if (!opening) {
      flushSync(() => {
        setImpact(undefined);
        setPhase('respin');
      });
      const ms = respinMs(fast);
      if (!clock.short) void audio.spin(ms);
      await clock.wait(clock.reduced ? 80 : ms);
      audio.stopSpin();
      if (clock.closed) return previous;
    }
    const r = await session.advance(previous);
    if (clock.closed) return r;
    const updated = r.frames[r.cursor];
    const { passes, impacts } = turnEffects(r, fast);
    const waiting = new Set(impacts.keys());
    const show = (key?: string) => {
      if (key) waiting.delete(key);
      const view = visibleBoards(r, waiting);
      flushSync(() => {
        setRound(r);
        setPhase(opening && !key ? 'opening' : 'strike');
        setImpact(key ? impacts.get(key) : undefined);
        setFrame(view);
        setWin(amount(r, view));
      });
    };
    show();
    if (opening) {
      await openBoards(clock);
      if (clock.closed) return r;
      setPhase('strike');
    } else if (!clock.short) {
      if (updated.some((b) => b.newCells.length)) audio.landed();
      else audio.stop(0);
    }
    for (const pass of passes) {
      if (clock.short || !root.current) break;
      await pounce(root.current, pass, clock, audio, show);
    }
    if (clock.closed) return r;
    // Skip, reduced motion and an unavailable rendering target all resolve
    // the already saved frame, without triggering another spin or payout.
    if (waiting.size) {
      setFrame(visibleBoards(r));
      setWin(amount(r, updated));
      setImpact(undefined);
    }
    const grand = updated.some((b, i) => b.grand && !r.frames[r.cursor - 1]?.[i].grand);
    if (grand) {
      setNotice('GRAND!');
      if (!clock.short) audio.fanfare();
    }
    await clock.wait(clock.reduced ? 130 : (grand ? 1150 : passes.length ? 240 : 640) * (fast ? 0.54 : 1));
    setNotice('');
    return r;
  }

  async function openBoards(clock: Clock) {
    const panels = root.current?.querySelectorAll<HTMLElement>('.rr-board');
    if (!panels || clock.short) return;
    const animations = [...panels].map((node, index) =>
      node.animate(
        [
          { transform: 'translateY(-14%) rotateX(58deg)', opacity: 0 },
          { transform: 'translateY(3%) rotateX(-4deg)', opacity: 1, offset: 0.72 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: fast ? 230 : 400, delay: index * (fast ? 130 : 275), fill: 'backwards' },
      ),
    );
    for (const [i] of animations.entries()) {
      if (i) await clock.wait(fast ? 130 : 275);
      if (clock.short) break;
      audio.drum(0.76, 0.9 + i * 0.13);
      audio.chime(i + 4);
    }
    await clock.wait(fast ? 230 : 415);
    animations.forEach((a) => a.cancel());
  }

  async function revealBase(r: Round, clock: Clock) {
    const normal = fast ? 0.48 : 1;
    setRound(r);
    setWin(0);
    setLines([]);
    setGrid(r.grid);
    setStops(0);
    setPhase('spin');
    if (!clock.short) audio.rush();
    await clock.wait(clock.reduced ? 75 : 300 * normal);
    for (let i = 0; i < 5 && !clock.short; i++) {
      if (i === 4 && (r.active.length || r.baseCents >= 1000 * r.bet) && !fast) {
        const rise = audio.riser();
        setNotice(th ? 'ลุ้นรีลสุดท้าย' : 'FINAL REEL');
        await clock.wait(860);
        rise.stop();
        setNotice('');
      }
      if (!clock.short) audio.stop(i);
      setStops(i + 1);
      await clock.wait(123 * normal);
    }
    setStops(5);
    setArrived([0, 0, 0]);
    setPhase('collect');
    if (!clock.short && r.flyEvents.length) {
      await clock.wait(195 * normal);
      // Each muzzle owns one queue. Different colors can catch together.
      await Promise.all(
        ROCKET_IDS.map(async (id, slot) => {
          const events = r.flyEvents.filter((e) => e.id === id);
          if (!events.length) return;
          await clock.wait(slot * 108 * normal);
          for (const [i, event] of events.entries()) {
            if (!root.current || clock.short) return;
            await collect(root.current, clock, id, event.row * 5 + event.col, fast, audio, events.length > 1);
            if (clock.short) return;
            if (!r.buy) setArrived((previous) => previous.map((v, k) => v + Number(k === slot)));
            audio.chime(3 + ((slot + i) % 6));
            if (i + 1 < events.length) await clock.wait(115 * normal);
          }
        }),
      );
    }
    if (!r.buy) setArrived(ROCKET_IDS.map((id) => r.flyEvents.filter((e) => e.id === id).length));
    if (r.flyEvents.length && !clock.short) {
      const cap =
        !r.buy &&
        ROCKET_IDS.some((id, i) => {
          const start = r.demo ? rehearsal[i] : session.vault(r.bet).counts[i];
          return start < 10 && start + r.flyEvents.filter((e) => e.id === id).length >= 10;
        });
      if (cap) audio.fanfare();
      await clock.wait(normal * (cap ? 845 : 340));
    }
    let cents = 0;
    for (const [i, line] of r.winLines.entries()) {
      if (clock.short) break;
      cents += Math.round(line.payout * 100);
      setCombo(i + 1);
      setLines([line]);
      setWin(cents);
      audio.chime(3 + (i % 7));
      await clock.wait(Math.max(140, 415 - r.winLines.length * 26) * normal);
    }
    setCombo(r.winLines.length);
    setLines(r.winLines);
    setWin(r.baseCents);
    if (r.baseCents) {
      if (!clock.short) {
        if (r.baseCents >= r.bet * 500) audio.fanfare();
        else audio.chime(8);
      }
      await clock.wait(clock.reduced ? 200 : 830 * normal);
    }
    setLines([]);
  }

  async function launch(r: Round, clock: Clock) {
    const count = r.frames[0].length;
    setBoardCount(clock.reduced ? count : 1);
    const stageAt = (p: number) => {
      const live = root.current && stage.get(root.current);
      if (live) {
        live.scene = p;
        live.paint();
      }
    };
    setNotice('');
    if (clock.short) {
      if (clock.reduced && !clock.skip && !clock.closed) {
        flushSync(() => setPhase('intro'));
        stageAt(1);
        await clock.wait(770);
      }
      return;
    }
    const live = root.current && stage.get(root.current);
    if (live) live.scene = 0;
    flushSync(() => setPhase('launch'));
    let n = 0;
    const drums = [0, 0.14, ...footfalls, 0.741, 0.807];
    await clock.run(drumsMs(fast), (_, p) => {
      while (n < drums.length && p >= drums[n]) {
        if (n >= 2 && n < 6) audio.foot(n - 2);
        else audio.drum(0.5 + n * 0.07, 0.91 + n * 0.082);
        if (n === 7) audio.sweep();
        n++;
      }
      stageAt(p);
    });
    if (clock.short) return;
    if (live) live.scene = 0;
    flushSync(() => setPhase('intro'));
    const cues: [number, () => void][] = [
      [0.03, () => audio.chime(4)],
      [0.17, () => audio.sweep()],
      [
        0.36,
        () => {
          audio.impact('red');
          audio.roar();
          audio.announce();
          const el = root.current;
          if (el) burst(el, { x: el.clientWidth * 0.5, y: el.clientHeight * 0.47 }, 'red', 1.69);
        },
      ],
      [0.46, () => audio.chime(8)],
    ];
    for (let i = 0; i < count; i++)
      cues.push([
        0.549 + i * 0.097,
        () => {
          setBoardCount(i + 1);
          audio.impact('red');
          audio.chime(i + 4);
          const el = root.current;
          if (el) burst(el, { x: el.clientWidth * 0.5, y: el.clientHeight * 0.593 }, 'red', 0.72);
        },
      ]);
    cues.push([0.84, () => audio.chime(9)], [0.887, () => audio.sweep()]);
    n = 0;
    const duration = entranceMs(fast);
    const pageant = root.current?.querySelector('.rr-pageant');
    // Retain the lanterns' continuous drift. All other layers, including
    // the two doors, follow the same pearl hit as the lion rig and score.
    const layers = (pageant?.getAnimations({ subtree: true }) ?? []).filter(
      (layer) => layer instanceof CSSAnimation && layer.animationName !== 'rr-lantern',
    );
    for (const layer of layers) layer.pause();
    let beat = 0;
    await clock.run(duration, (_, fraction) => {
      const p = gatePhase(fraction);
      for (const layer of layers) layer.currentTime = duration * p;
      while (beat < gateBeats.length && dancePhase(p) >= gateBeats[beat]) {
        audio.drum(0.66 + beat * 0.084, 0.92 + beat * 0.09);
        audio.chime([3, 5, 7, 8][beat]);
        if (beat === gateBeats.length - 1) audio.sweep();
        beat++;
      }
      while (n < cues.length && p >= cues[n][0]) cues[n++][1]();
      stageAt(p);
    });
  }

  async function finish(r: Round, clock: Clock) {
    if (r.frames.length) {
      if (!clock.short && root.current) {
        setPhase('tally');
        setWin(r.baseCents);
        await tally(root.current, clock, r, audio, fast, setWin);
      }
      if (clock.closed) return;
      setPhase('total');
      setWin(r.baseCents);
      if (!clock.short) audio.fanfare();
      await clock.run(fast ? 780 : 1650, (_, p) =>
        setWin(Math.round(r.baseCents + (r.totalCents - r.baseCents) * (1 - (1 - p) ** 3))),
      );
      setWin(r.totalCents);
      await clock.wait(clock.reduced ? 550 : fast ? 700 : 1720);
      if (clock.closed) return;
    }
    await session.finish(r);
    setImpact(undefined);
    setFrame(undefined);
    setPhase('idle');
    setAutoBonus(false);
    setWin(r.totalCents);
    setRound(r.demo ? null : { ...r, cursor: -1 });
    if (r.demo) {
      setGrid(initial);
      setWin(0);
    }
  }

  async function play(request: FusionRequest = {}, resume = false) {
    if (lock.current && !resume) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setPreview(false);
    setGrowth(0);
    const clock = (anim.current = new Clock());
    const tapTime = performance.now();
    try {
      const pending = resume ? await session.recover() : session.pending;
      if (clock.closed) return;
      if (resume && !pending) return;
      let r = pending ?? (await session.start(bet, request));
      if (clock.closed) return;
      setBet(r.bet);
      const partial = resume && hasPartialTurn(r);
      if (resume && (partial || r.cursor >= 0)) {
        if (partial) {
          const previous = r;
          r = await session.advance(previous);
          clearPartialTurn(previous);
          if (clock.closed) return;
        }
        const restoredFrame = visibleBoards(r);
        setGrid(r.grid);
        setRound(r);
        setImpact(undefined);
        setFrame(restoredFrame);
        setWin(amount(r, restoredFrame));
      } else if (!pending || (resume && r.cursor < 0)) {
        await revealBase(r, clock);
        if (clock.closed) return;
        if (r.frames.length) {
          setAuto(0);
          await launch(r, clock);
          if (clock.closed) return;
          r = await revealTurn(r, clock);
        }
      } else {
        r = await revealTurn(r, clock);
        // Swallow a second touch on the skip surface before rearming SPIN.
        const guard = 235 - (performance.now() - tapTime);
        if (guard > 0 && !clock.closed) await new Promise((resolve) => setTimeout(resolve, guard));
      }
      if (clock.closed) return;
      if (r.cursor === r.frames.length - 1) {
        if (r.frames.length) await clock.wait(fast ? 330 : 875);
        if (!clock.closed) await finish(r, clock);
      } else setPhase('boards');
    } catch (e) {
      setAuto(0);
      setAutoBonus(false);
      if (e instanceof InsufficientFundsError) setError(th ? 'เครดิตทดลองไม่พอ' : 'Not enough demo credits');
      else {
        console.error(e);
        setError(th ? 'กรุณาโหลดใหม่เพื่อคืนรอบที่บันทึกไว้' : 'Reload to recover the saved round');
      }
    } finally {
      if (!clock.closed) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    const detach = audio.attach();
    const off = wallet.subscribe((s) => setBalance(s.balance));
    void play({}, true);
    return () => {
      if (anim.current) anim.current.closed = true;
      off();
      detach();
    };
  }, [audio, wallet]);

  useEffect(() => {
    if (!autoOn || busy || error) return;
    const timer = setTimeout(
      () => {
        if (!frame) setAuto((n) => Math.max(0, n - 1));
        void play();
      },
      fast ? 230 : 590,
    );
    return () => clearTimeout(timer);
  }, [busy, autoOn, auto, fast, error, frame]);

  const collecting = phase === 'collect' || phase === 'launch';
  const stored = round?.demo ? rehearsal : session.vault(bet).counts;
  const counts =
    round && phase !== 'spin' && !collecting
      ? round.after.counts
      : stored.map((v, i) => v + (collecting && !round?.buy ? arrived[i] : 0));
  const levels = growth
    ? [growth, growth, growth]
    : preview
      ? rehearsal
      : counts.map((v) => Math.min(10, Math.max(1, v)));
  return {
    root,
    round,
    phase,
    grid,
    stops,
    lines,
    combo,
    win,
    bet,
    setStake,
    balance,
    autoOn,
    auto,
    setAuto,
    setAutoBonus,
    fast,
    setFast,
    mute,
    toggleMute,
    frame,
    impact,
    audio,
    notice,
    busy,
    skip,
    play,
    counts: growth ? levels : preview ? rehearsal : counts,
    levels,
    growth,
    boardCount,
    setGrowth,
    preview,
    setPreview,
    error,
    setError,
  };
}

// Sweep each settled board in reading order. The running total is purely
// presentational. FusionSession owns the one and only wallet settlement.
async function tally(
  root: HTMLElement,
  clock: Clock,
  r: Round,
  sound: FestivalSound,
  fast: boolean,
  show: (n: number) => void,
) {
  const final = r.frames[r.cursor];
  const coins = final.flatMap((b, board) =>
    b.cells.flatMap((c, index) => (c ? [{ board, index, cents: c.cents }] : [])),
  );
  let cents = r.baseCents,
    n = 0;
  const destination = root.querySelector('.rr-stats div:last-child')!.getBoundingClientRect();
  const bounds = root.getBoundingClientRect();
  const interval = fast ? 28 : Math.max(49, 108 - coins.length * 1.45);
  await clock.run(interval * coins.length + (fast ? 240 : 515), (ms) => {
    while (n < coins.length && ms >= n * interval) {
      const { board, index, cents: value } = coins[n];
      const coin = root.querySelector<HTMLElement>('[data-aim="' + board + '-' + index + '"]');
      if (coin) {
        const a = coin.getBoundingClientRect();
        const x = a.left + a.width / 2 - bounds.left,
          y = a.top + a.height / 2 - bounds.top;
        const dx = destination.left + destination.width / 2 - bounds.left - x,
          dy = destination.top + destination.height / 2 - bounds.top - y;
        const spark = document.createElement('i');
        spark.className = 'rr-treasure';
        spark.style.cssText = 'left:' + x + 'px;top:' + y + 'px';
        root.append(spark);
        spark.animate(
          [
            { transform: 'scale(.65)' },
            {
              transform: 'translate(' + dx * 0.18 + 'px,' + (dy * 0.12 - 27) + 'px) scale(1.26)',
              offset: 0.28,
            },
            { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(270deg) scale(.4)' },
          ],
          { duration: fast ? 215 : 461, easing: 'ease-in' },
        ).onfinish = () => spark.remove();
        coin.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1, opacity: 0.48 }], {
          duration: 290,
          fill: 'forwards',
        });
      }
      if (!fast || n % 2 === 0) sound.coin(n);
      cents += value;
      show(cents);
      n++;
    }
  });
  show(r.totalCents);
}
