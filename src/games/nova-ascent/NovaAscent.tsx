import { BONUS_STRETCH, BONUS_TIME } from './fusionTiming';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameModuleProps } from '../../core/contracts';
import { InsufficientFundsError } from '../../core/wallet';
import { cancellableSleep } from '../../core/anticipation';
import { triggerHaptic } from '../aetherland/vfx';
import {
  BET_LEVELS,
  DEFAULT_BET,
  ROCKET_IDS,
  getRocketJackpotValues,
  classifyRocketWinTier,
  type RocketId,
  type HoldAndWinState,
} from '../triple-rocket/math';
import { NovaSession, type Request } from './session';
import { NovaSound } from './sound';
import { BuyPass, cues, Dialog, Plaque, Rules, Wheel, type Panel } from './controls';
import { Director, flightSeconds, fmt, names, now, reduceMotion, type EnginePreview } from './director';
import { lineBeatCount, lineBeatMs } from './reels';
import { bonusBeat, prizeCues, type Award } from '../triple-rocket/presentation';
import { World } from './World';
import { ComboBurst } from './ComboBurst';
import { WinShow } from './WinShow';
import { TriadSession } from './triadSession';
import type { FusionFixture } from './fusion';
import { FusionSession } from './fusionSession';
import { FusionStage } from './FusionStage';
import { fleet, useFusion } from './useFusion';
import type { HoldRespinStepResult, TripleRocketBaseOutcome } from '../triple-rocket/math';
import './nova.css';
import { asRockets, useExpedition } from './expedition';
import { ShipMeters } from './ShipMeters';

const fusionRehearsals: [string, FusionFixture][] = import.meta.env.DEV
  ? [
      ['PRISM · ×2 ×3 ×4', { active: ['purple'] }],
      ['VORTEX · 2', { active: ['red'], boards: 2 }],
      ['ECHO · +1', { active: ['green'] }],
      ['PRISM + VORTEX', { active: ['purple', 'red'], boards: 2 }],
      ['PRISM + ECHO', { active: ['purple', 'green'] }],
      ['VORTEX + ECHO', { active: ['red', 'green'], boards: 3 }],
      ['Triple Launch', { active: ['purple', 'red', 'green'], boards: 3 }],
      ['Triple GRAND', { active: ['purple', 'red', 'green'], boards: 3, grand: true }],
    ]
  : [];

export default function NovaAscent({
  wallet,
  locale,
  onLocaleChange,
  onExitToHub,
  onOpenHistory,
}: GameModuleProps) {
  const th = locale === 'th';
  const session = useMemo(() => new NovaSession(wallet), [wallet]);
  // Legacy sessions finish saved rounds and earned rewards before Fusion takes over.
  const triad = useMemo(() => new TriadSession(wallet), [wallet]);
  const fusion = useMemo(() => new FusionSession(wallet, triad), [wallet, triad]);
  const sound = useMemo(() => new NovaSound(), []);
  const dir = useMemo(() => new Director(), []);
  const locked = useRef(false),
    gone = useRef(false),
    skip = useRef(false);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  const [balance, setBalance] = useState(() => wallet.getSnapshot?.().balance ?? 0);
  const latestBalance = useRef(balance);
  const guardUntil = useRef(0);
  const [hold, setHold] = useState(session.hold);
  const [betIndex, setBetIndex] = useState(() =>
    BET_LEVELS.findIndex(
      (b) => b === (session.hold?.bet ?? triad.pending?.bet ?? fusion.pending?.bet ?? DEFAULT_BET),
    ),
  );
  const bet = BET_LEVELS[betIndex];
  const [win, setWin] = useState(session.currentWin);
  const [panel, setPanel] = useState<Panel>();
  const [busy, setBusy] = useState(false),
    [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(0),
    [autoBonus, setAutoBonus] = useState(false);
  const [preview, setPreview] = useState<EnginePreview>(false);
  const [engines, setEngines] = useState(() => dir.engineLevels);
  const [combo, setCombo] = useState(0);
  const [comboDemo, setComboDemo] = useState(false);
  const [headline, setHeadline] = useState('');
  const [launching, setLaunching] = useState(0);
  const [award, setAward] = useState<Award>();
  const [muted, setMuted] = useState(false);
  const [finalHold, setFinalHold] = useState<HoldAndWinState>();
  const [lineCount, setLineCount] = useState(0);
  const [callout, setCallout] = useState('');
  const isFusion = !session.hold && !fusion.legacy(bet);
  const isTriad = !session.hold && !isFusion;
  const flight = useFusion({
    session: fusion,
    dir,
    sound,
    gone,
    skip,
    turbo,
    bet,
    th,
    launch,
    animate: async (r) => {
      await animateBase(r, r.baseCents / 100, !!r.active.length);
      if (r.active.length) setCombo(0);
    },
    levels: setEngines,
    message: setCallout,
    win: setWin,
    celebrate: present,
    stopBase: () => {
      setAuto(0);
      setAutoBonus(false);
    },
  });
  const stage = flight.scene;
  const expedition = useExpedition({
    session: isTriad ? triad : undefined,
    dir,
    sound,
    th,
    turbo,
    bet,
    skip,
    gone,
    onWin: setWin,
    onMessage: setCallout,
    onHold: setHold,
    onLevels: setEngines,
    stopAuto: () => {
      setAuto(0);
      setAutoBonus(false);
    },
    launch,
    animateHold,
    animateSpin: async (e) => {
      await animateBase(e, e.baseCents / 100, !!e.ready.length);
      if (e.ready.length || e.mult > 1) setCombo(0);
    },
    celebrate: present,
  });
  const manual = flight.manual || expedition.manual;
  const blocked = !ready || busy || !!hold;
  const jackpots = getRocketJackpotValues(bet);
  const autoOn = stage ? flight.automatic : hold ? (isTriad ? expedition.autoHold : autoBonus) : auto > 0;
  const freeze = !!panel || !!award || !!hold?.pendingWheelSpins;
  const titles = {
    director: 'DIRECTOR',
    rules: th ? 'กติกาเกม' : 'HOW TO PLAY',
    buy: th ? 'ซื้อบัตร' : 'BUY PASS',
    auto: th ? 'หมุนอัตโนมัติ' : 'AUTO SPIN',
    funds: th ? 'เครดิตไม่เพียงพอ' : 'LOW CREDITS',
  };

  useEffect(() => {
    gone.current = false;
    // Credit the account immediately, but reveal the balance only once the reel or wheel settles.
    const unsubscribe = wallet.subscribe((s) => {
      latestBalance.current = s.balance;
      if (!session.hold || (!locked.current && !session.hold?.pendingWheelSpins)) setBalance(s.balance);
    });
    const awake = () => sound.start();
    window.addEventListener('pointerdown', awake, { once: true });
    return () => {
      gone.current = true;
      window.removeEventListener('pointerdown', awake);
      unsubscribe();
      sound.destroy();
    };
  }, [session, sound, wallet]);

  const startWorld = useCallback(() => {
    if (session.hold) {
      dir.reels?.enterHoldMode(session.hold);
      sound.bonus = true;
    }
    setReady(true);
  }, [session, dir, sound]);
  const failWorld = useCallback(() => setError(true), []);
  useEffect(() => {
    // While the reels move, only the arriving crystals may reveal the result.
    if (locked.current) return;
    dir.reels?.setFusionValues(isFusion ? [] : null);
    const live = isTriad ? triad.vault(bet) : null;
    dir.armed = live && !preview ? live.counts.map((n) => n === 11) : [false, false, false];
    dir.sync(
      isFusion ? fleet(fusion.vault(bet)) : live ? asRockets(live) : session.growth.getRocketsForBet(bet),
      hold?.activeRockets,
      preview,
    );
    setEngines(dir.engineLevels);
  }, [dir, session, triad, fusion, isFusion, isTriad, bet, preview, hold, ready, busy]);
  useEffect(() => {
    // Restart on each paying beat, without waiting for crystal flights to finish.
    if (!combo) return;
    const timer = setTimeout(() => setCombo(0), 1100);
    return () => clearTimeout(timer);
  }, [combo]);
  useEffect(() => {
    if (!callout) return;
    const timer = setTimeout(() => setCallout(''), 1700);
    return () => clearTimeout(timer);
  }, [callout]);

  function present(label: Award, value: number, fullBoards = 0) {
    const music = fullBoards ? 'grand' : label;
    const cues = prizeCues(music, value, bet);
    setCombo(0);
    setAward(label);
    const summary = isFusion && label === 'total';
    dir.win(label, cues.major, summary ? BONUS_STRETCH : 1);
    sound.celebrate(music, value, bet, summary ? cues.duration * BONUS_TIME : undefined);
    if (cues.major && !reduceMotion()) triggerHaptic(music === 'grand' ? 'euphoria' : 'big');
  }
  const stop = () => {
    skip.current = true;
    sound.stopFlyby();
    dir.reels?.skipCurrentSpin();
    sound.resolve();
  };
  const done = () => gone.current || skip.current;

  async function launch(ids: RocketId[]) {
    if (done()) return;
    const scale = isFusion ? BONUS_TIME : 1;
    const duration = flightSeconds[ids.length] * scale;
    const start = now();
    const still = reduceMotion();
    const length = still ? 0.48 : duration;
    if (!still) dir.flight = { ids, start, duration };
    setLaunching(ids.length);
    if (still) sound.boom();
    else triggerHaptic(ids.length === 3 ? 'euphoria' : 'big');
    await new Promise<void>((resolve) => {
      function frame() {
        const elapsed = now() - start;
        if (elapsed >= length || done()) {
          resolve();
          return;
        }
        if (!still) sound.drop(elapsed, duration, ids.length, scale);
        requestAnimationFrame(frame);
      }
      frame();
    });
    sound.drop(-1);
    dir.flight = undefined;
    if (!gone.current) setLaunching(0);
  }

  function applyHold(h: HoldAndWinState, total: number) {
    setWin(total);
    if (h.active || h.pendingWheelSpins) {
      setHold(h);
      return;
    }
    setHold(null);
    setAutoBonus(false);
    setFinalHold(h);
    sound.bonus = false;
    setCallout('');
    present(h.grandAwarded ? 'grand' : 'total', total);
  }

  function dismiss() {
    guardUntil.current = performance.now() + 420;
    dir.dismiss();
    sound.dismiss();
    if (finalHold) dir.reels?.exitHoldMode();
    setAward(undefined);
    setFinalHold(undefined);
  }

  async function animateBase(
    outcome: Pick<TripleRocketBaseOutcome, 'grid' | 'winLines' | 'flyEvents'>,
    baseWin: number,
    bonus: boolean,
  ) {
    const boardView = dir.reels!;
    const { grid, winLines, flyEvents } = outcome;
    setLineCount(0);
    setCombo(0);
    const tease =
      baseWin >= bet * 5 ||
      (isFusion
        ? new Set(flyEvents.filter((e) => e.col < 4).map((e) => e.id)).size >= 2
        : grid
            .slice(0, 4)
            .flat()
            .filter((s) => s === 'WHEEL').length >= 2);
    await boardView.spinBaseGrid(grid, {
      turbo,
      anticipate: tease,
      onColumnStop: (col) => {
        sound.stopReel(col);
        if (col === 3 && tease && !skip.current && !reduceMotion()) {
          setHeadline(th ? 'ลุ้นรีลสุดท้าย' : 'FINAL REEL');
          sound.suspense(turbo ? 0.42 : 1.15);
        }
      },
    });
    if (gone.current) return;
    sound.resolve(!!bonus || baseWin > 0);
    setHeadline('');
    setBalance(latestBalance.current);
    if (winLines.length) {
      const count = winLines.length;
      const duration = boardView.highlightWinLines(winLines, { turbo, skip: skip.current });
      const start = performance.now();
      const ms = lineBeatMs(count, turbo);
      const beats = lineBeatCount(count);
      let sum = 0;
      // The last beat groups all remaining paid lines. Never add a multiplier
      // to the reported win. Skip and reduced motion go straight to the total.
      for (let step = 0; duration && step < beats && !done(); step++) {
        const end = start + (step + 1) * ms;
        sum += winLines[step].payout;
        if (performance.now() >= end) continue;
        const last = step === beats - 1;
        setCombo(last ? count : step + 1);
        setWin(last ? baseWin : sum);
        sound.line(step, last && count > 1);
        await cancellableSleep(end - performance.now(), done);
      }
      if (gone.current) return;
      setCombo(count);
      if (!bonus) setLineCount(winLines.length);
    }
    setWin(baseWin);
    if (flyEvents.length) {
      boardView.highlightRocketCells(flyEvents);
      if (!done() && !reduceMotion()) {
        const duration = dir.send(flyEvents, turbo, isFusion && bonus ? BONUS_TIME : 1);
        await new Promise<void>((resolve) => {
          const start = now();
          const tick = () => {
            const t = now();
            if (!done())
              dir.collect(t, (i, ignition) => {
                sound.charge(i, dir.thrust[i], ignition);
                setEngines(dir.engineLevels);
              });
            if (done() || (t - start) * 1000 > duration + 18) {
              dir.trails = [];
              resolve();
              return;
            }
            requestAnimationFrame(tick);
          };
          tick();
        });
      }
    }
    if (gone.current) return;
  }
  async function animateHold(hold: HoldAndWinState, step: HoldRespinStepResult) {
    const boardView = dir.reels!;
    const tease = hold.respinsLeft === 1 || hold.lockedCount >= 12;
    if (tease) {
      setHeadline(
        hold.lockedCount >= 12 ? (th ? 'ลุ้น GRAND!' : 'GRAND IN SIGHT') : th ? 'รีสปินสุดท้าย' : 'LAST RESPIN',
      );
      if (!reduceMotion()) sound.suspense(5.5 * bonusBeat);
    }

    if (gone.current) return;
    await boardView.spinManualHoldStep(step, {
      suspense: tease,
      onCoinLock: (_, n) => {
        sound.lock(n);
        if (n >= 14) dir.pulse = now();
      },
      onBoost: () => {
        sound.charge(2);
        setCallout(th ? 'เพิ่มตัวคูณ' : 'PRISM BOOST');
      },
      onCollector: () => {
        sound.payout();
        setCallout(th ? 'ดูดเหรียญ' : 'COLLECTOR');
      },
    });
    if (gone.current) return;
    sound.resolve(step.respinReset);
  }
  async function play(request: Request = {}, rehearse = false, fixture?: FusionFixture) {
    if (!locked.current && performance.now() < guardUntil.current && request.idempotencyKey !== 'resume')
      return;
    if (manual) {
      if (stage) flight.step();
      else expedition.step();
      return;
    }
    if (expedition.isDialog) return;
    if (locked.current) {
      stop();
      return;
    }
    if (
      !ready ||
      error ||
      hold?.pendingWheelSpins ||
      award ||
      (hold && (request.buy || request.cue || rehearse))
    )
      return;
    if (request.cue === 'STAGE_3_ALL') {
      setPreview((v) => v !== true);
      setPanel(undefined);
      return;
    }
    locked.current = true;
    setPanel(undefined);
    setCallout('');
    setBusy(true);
    dir.spinning = true;
    if (!hold) setWin(0);
    setComboDemo(rehearse || !!fixture);
    setLineCount(0);
    setCombo(0);
    if (preview) {
      dir.sync(
        isFusion
          ? fleet(fusion.vault(bet))
          : isTriad
            ? asRockets(triad.vault(bet))
            : session.growth.getRocketsForBet(bet),
      );
      setEngines(dir.engineLevels);
    }
    setPreview(false);
    skip.current = false;
    const boardView = dir.reels!;
    sound.start();
    try {
      if (isFusion && !hold && !request.cue && !rehearse) {
        const reward = await flight.run({
          buy: request.buy,
          fixture,
          idempotencyKey: request.idempotencyKey,
        });
        if (reward) guardUntil.current = performance.now() + 420;
        return;
      }
      if (isTriad && !hold && !request.cue && !rehearse) {
        boardView.setFusionValues(null);
        const reward = await expedition.run({
          buy: request.buy,
          claim: !request.buy && expedition.claim,
          idempotencyKey: request.idempotencyKey ?? crypto.randomUUID?.(),
        });
        if (reward) guardUntil.current = performance.now() + 420;
        return;
      }
      sound.spin();
      if (hold) {
        const { step, total } = await session.respin();
        await animateHold(hold, step);
        if (gone.current) return;
        applyHold(step.state, total);
        return;
      }

      if (isFusion) boardView.setFusionValues([]);
      const outcome = rehearse
        ? session.comboPreview(bet)
        : await session.start(bet, {
            ...request,
            idempotencyKey: crypto.randomUUID?.() ?? String(performance.now()),
          });
      if (gone.current) return;
      const { baseWin, holdAndWinInit: bonus, triggeredRockets: ids } = outcome;
      await animateBase(outcome, baseWin, !!bonus);
      if (gone.current) return;
      dir.sync(outcome.rocketsSnapshot, ids);
      setEngines(dir.engineLevels);
      if (bonus) {
        setCombo(0);
        setAuto(0);
        setAutoBonus(false);
        await launch(ids);
        if (gone.current) return;
        sound.bonus = true;
        boardView.enterHoldMode(bonus);
        setHold(bonus);
        setWin(baseWin + bonus.totalBonusMult * bet);
      } else if (baseWin >= bet * 5) {
        const tier = classifyRocketWinTier(baseWin, bet);
        present(tier === 'EUPHORIA' ? 'euphoria' : tier === 'MEGA' ? 'mega' : 'big', baseWin);
      } else if (baseWin > 0) {
        sound.payout();
      }
    } catch (e) {
      setAuto(0);
      setAutoBonus(false);
      if (e instanceof InsufficientFundsError) setPanel('funds');
      else {
        console.error(e);
        setError(true);
      }
    } finally {
      locked.current = false;
      dir.spinning = false;
      if (!gone.current) {
        setBalance(latestBalance.current);
        setBusy(false);
        setHeadline('');
      }
    }
  }

  useEffect(() => {
    if (!ready || busy || error || (!triad.pending && !fusion.pending) || session.hold || locked.current)
      return;
    void play({ idempotencyKey: 'resume' });
  }, [ready, triad, fusion, session, busy, error]);
  useEffect(() => {
    if (!ready || busy || freeze || !autoOn || error) return;
    const id = window.setTimeout(
      () => {
        if (!hold) setAuto((v) => Math.max(0, v - 1));
        void play();
      },
      hold ? 820 : turbo ? 170 : 700,
    );
    return () => window.clearTimeout(id);
  }, [auto, autoBonus, hold, busy, ready, freeze, turbo, error]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.code === 'Escape' && locked.current && !panel) {
        stop();
        return;
      }
      if (e.repeat || expedition.isDialog || freeze || error || document.querySelector('dialog[open]'))
        return;
      if (e.shiftKey && !blocked && !auto) {
        if (e.code === 'KeyD') setPanel('director');
        if (e.code === 'KeyF') setPreview((v) => v !== true);
      }
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        void play();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const changeBet = (offset: number) => {
    setBetIndex((i) => i + offset);
    setComboDemo(false);
    setWin(0);
    setLineCount(0);
    setCombo(0);
    setPreview(false);
  };
  const openAuto = () => {
    if (stage) flight.toggle();
    else if (hold && isTriad) expedition.toggleHold();
    else if (hold) setAutoBonus((v) => !v);
    else if (auto) setAuto(0);
    else setPanel('auto');
  };
  const showWheel = !isTriad && ready && !!hold?.pendingWheelSpins && !busy && !error;

  const rulesLocked = busy && !(flight.manual && !flight.automatic);
  function openRules() {
    if (rulesLocked) return;
    setAuto(0);
    setAutoBonus(false);
    setPanel('rules');
  }
  const hide = !!(expedition.eclipse || showWheel || award || launching);
  const selected = hold?.activeRockets;
  const bankClosed = blocked || !!auto;
  const message = stage
    ? th
      ? 'โบนัสล็อกเหรียญ'
      : 'HOLD & WIN'
    : hold
      ? (session.demo ? 'DEMO · ' : '') +
        'HOLD & WIN  ·  ' +
        hold.lockedCount +
        '/15  ·  ' +
        hold.respinsLeft +
        (th ? ' ครั้ง' : ' LEFT')
      : expedition.claim
        ? th
          ? 'รับรางวัลฟรี'
          : 'CLAIM REWARD'
        : preview === 'compare'
          ? th
            ? 'เทียบไอพ่น'
            : 'ENGINE PREVIEW'
          : preview
            ? 'FULL POWER'
            : lineCount
              ? th
                ? 'ชนะ ' + lineCount + ' เส้น'
                : lineCount + (lineCount === 1 ? ' WINNING LINE' : ' WINNING LINES')
              : isFusion
                ? th
                  ? 'รับค่าผลึกเมื่อเข้าโบนัส'
                  : 'CRYSTALS PAY IN BONUS'
                : '';
  const jp = isFusion
    ? (['MINI', 'MINOR', 'GRAND', 'MAJOR'] as const)
    : (['MINI', 'MINOR', 'GRAND', 'SUPER', 'MAJOR'] as const);
  return (
    <div
      data-nova={isFusion ? 'fusion' : isTriad ? 'triad' : 'classic'}
      data-fusion-phase={stage?.phase}
      style={
        {
          '--na-bonus-time': isFusion && (stage || launching || award === 'total') ? BONUS_TIME : 1,
          '--na-finale-time': dir.awardStretch,
        } as React.CSSProperties
      }
      className={
        'na-page' +
        (expedition.free ? ' na-echo-mode' : '') +
        (hold ? ' na-bonus' : '') +
        (busy ? ' na-turn' : '')
      }
    >
      <World dir={dir} onReady={startWorld} onError={failWorld} />
      <div className={'na-console' + (hide ? ' na-hidden' : '')} inert={hide || expedition.isDialog}>
        <header className="na-header" data-throttle={engines[1]}>
          <button disabled={busy} onClick={onExitToHub} aria-label="Lobby">
            <svg viewBox="0 0 24 24">
              <path d="M2 11 13 1v6h9v10h-9v6z" />
            </svg>
          </button>
          <button onClick={() => onLocaleChange?.(th ? 'en' : 'th')} aria-label="Language">
            {th ? 'EN' : 'ไทย'}
          </button>
          <h1>
            <img src="/assets/nova-ascent/blast-logo.webp?v=moon1" alt="To The Moon" draggable={false} />
          </h1>
          <button
            aria-label="History"
            disabled={busy}
            onClick={() => {
              setAuto(0);
              setAutoBonus(false);
              onOpenHistory?.();
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M2 2v9h9L7.4 7.4a6.7 6.7 0 1 1-1.6 7.7H2a10.3 10.3 0 1 0 2.9-10.2zM11 8h2v4l3 2-1.4 1.9L11 13Z" />
            </svg>
          </button>
          <button
            aria-label="Sound"
            aria-pressed={!muted}
            onClick={() => {
              sound.start();
              setMuted(sound.toggle());
              setCallout(th ? (sound.muted ? 'ปิดเสียง' : 'เปิดเสียง') : sound.muted ? 'SOUND OFF' : 'SOUND ON');
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M1 8h5l7-6v20l-7-6H1Z" />
              <path
                d={
                  muted
                    ? 'm16 7 3 3 3-3 2 2-3 3 3 3-2 2-3-3-3 3-2-2 3-3-3-3z'
                    : 'M16 7q6 5 0 10ZM19 3q9 9 0 18l-2-2q8-7 0-14Z'
                }
              />
            </svg>
          </button>
        </header>
        {isFusion && !stage && (
          <button className="na-launch-tip" disabled={busy} onClick={openRules} aria-haspopup="dialog">
            <span>{th ? 'สะสมผลึกสีเดียวกันเพิ่มโอกาส' : 'Matching crystals raise the odds'}</span>
            <strong>{th ? 'MAX ไม่การันตีปล่อยยาน' : 'MAX doesn’t guarantee launch'}</strong>
          </button>
        )}
        <section className="na-prizes">
          {jp.map((id) => (
            <div key={id} data-prize={id} data-digits={String(jackpots[id]).length}>
              <span>{id}</span>
              <b>{fmt(jackpots[id])}</b>
            </div>
          ))}
        </section>
        {isTriad && !preview && expedition.vault && !hold ? (
          <ShipMeters
            th={th}
            vault={expedition.vault}
            disabled={busy}
            open={() => {
              setAuto(0);
              setPanel('rules');
            }}
          />
        ) : (
          <div className="na-hangar">
            {ROCKET_IDS.map((id, i) => (
              <div key={id} data-inactive={!!selected && !selected.includes(id)} data-engine={id}>
                <b>{names[i]}</b>
                <em key={engines[i]} data-max={engines[i] === 10}>
                  {engines[i] === 10 ? '10 MAX' : 'LV ' + engines[i]}
                </em>
                <span>
                  {isFusion
                    ? ['×2 / ×3 / ×4', th ? '1–3 กระดาน' : '1–3 BOARDS', th ? '4 รีสปิน' : '4 RESPINS'][i]
                    : ['×2 / ×3', th ? 'เก็บ + วงล้อ' : 'COLLECT + WHEEL', th ? '4 รีสปิน' : '4 RESPINS'][i]}
                  {isFusion && !preview && ' · ' + fusion.vault(bet).counts[i] + (th ? ' ผลึก' : ' crystals')}
                </span>
              </div>
            ))}
          </div>
        )}
        {expedition.counter}
        <div
          className="na-frame"
          onClick={() => {
            if (busy) stop();
          }}
        >
          <i className="na-frame-glint" />
        </div>
        {headline && (
          <div className="pulse-tease-banner na-tease" role="status">
            {headline}
          </div>
        )}
        {callout && (
          <div role="status" className="pa-vo-banner na-note">
            {callout}
          </div>
        )}
        {combo > 0 && win > 0 && !hold && !preview && !hide && !panel && !error && (
          <ComboBurst key={combo} lines={combo} win={win} th={th} turbo={turbo} />
        )}
        <footer className="na-deck">
          <div className="na-trim">
            <button disabled={bankClosed} onClick={() => setPanel('director')}>
              DIRECTOR
            </button>
            {message && <strong>{message}</strong>}
            {!hold && (
              <button className="na-speed" aria-pressed={turbo} onClick={() => setTurbo((v) => !v)}>
                ϟ TURBO
              </button>
            )}
            <button className="na-info" disabled={rulesLocked} onClick={openRules} aria-haspopup="dialog">
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path fillRule="evenodd" d="M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22Zm-2 5h4v3h-4zm0 5h4v7h-4z" />
              </svg>
              {th ? 'กติกา' : 'INFO'}
            </button>
          </div>
          <div className="na-buttons">
            <Plaque disabled={bankClosed || expedition.claim} onClick={() => setPanel('buy')}>
              {th ? 'ซื้อบัตร' : 'BUY'}
            </Plaque>
            <Plaque label="Lower bet" onClick={() => changeBet(-1)} disabled={bankClosed || betIndex === 0}>
              −
            </Plaque>
            <button
              disabled={!ready || showWheel || expedition.isDialog}
              aria-label={manual ? 'Respin' : busy ? 'Stop' : expedition.claim ? 'Claim' : 'Spin'}
              className="na-spin"
              onPointerDown={() => {
                dir.pressed = true;
              }}
              onPointerUp={() => {
                dir.pressed = false;
              }}
              onPointerLeave={() => {
                dir.pressed = false;
              }}
              onPointerCancel={() => {
                dir.pressed = false;
              }}
              onClick={() => void play()}
            >
              {busy && !manual ? (
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path d="M10 6h28l4 4v28l-4 4H10l-4-4V10Z" />
                </svg>
              ) : (
                <span>{expedition.claim ? (th ? 'รับเลย' : 'CLAIM') : 'SPIN'}</span>
              )}
            </button>
            <Plaque
              label="Raise bet"
              onClick={() => changeBet(1)}
              disabled={bankClosed || betIndex === BET_LEVELS.length - 1}
            >
              +
            </Plaque>
            <Plaque accent={autoOn} disabled={busy && !autoOn && !manual && !stage} onClick={openAuto}>
              {autoOn ? (hold || stage ? 'AUTO ✓' : '■ ' + auto) : 'AUTO'}
            </Plaque>
          </div>
          <div className="na-stats">
            <div>
              <span>{th ? 'เครดิต' : 'BALANCE'}</span>
              <b>{fmt(balance)}</b>
            </div>
            <div>
              <span>{th ? 'เดิมพัน' : 'BET'}</span>
              <b>{bet}</b>
            </div>
            <div>
              <span>{comboDemo ? (th ? 'ตัวอย่าง' : 'DEMO WIN') : th ? 'รางวัล' : 'WIN'}</span>
              <b data-orbit-win aria-live="polite">
                {fmt(win)}
              </b>
            </div>
          </div>
        </footer>
      </div>
      {stage && <FusionStage {...stage} th={th} skip={stop} dir={dir} />}
      {expedition.overlay}
      {!ready && !error && (
        <div className="na-loading" role="status">
          {th ? 'กำลังเตรียมยาน…' : 'PREPARING LAUNCH…'}
        </div>
      )}
      {launching > 0 && (
        <button className="na-flight" onClick={stop} aria-label="Skip">
          <strong>
            {launching === 3
              ? isTriad
                ? 'SUPER NOVA'
                : 'TRIPLE LAUNCH'
              : launching === 2
                ? 'DUAL LAUNCH'
                : names[ROCKET_IDS.indexOf(dir.active[0])] + ' LAUNCH'}
          </strong>
          <span>{th ? 'แตะเพื่อข้าม' : 'TAP TO SKIP'}</span>
        </button>
      )}
      {award && (
        <WinShow
          award={award}
          bet={bet}
          win={win}
          demo={session.demo || comboDemo || (isFusion ? flight.demo : expedition.demo)}
          summary={isFusion && award === 'total' ? flight.summary : undefined}
          th={th}
          sound={sound}
          dismiss={dismiss}
          count={finalHold?.lockedCount}
        />
      )}
      {panel && (
        <Dialog
          title={titles[panel]}
          close={() => setPanel(undefined)}
          language={panel === 'rules' && onLocaleChange ? (
            <button className="na-guide-language" onClick={() => onLocaleChange(th ? 'en' : 'th')}>
              {th ? 'EN' : 'ไทย'}
            </button>
          ) : undefined}
        >
          {panel === 'rules' && (
            <Rules
              th={th}
              growth={session.growth.getRocketsForBet(bet)}
              vault={expedition.vault}
              fusion={isFusion ? fusion.vault(bet) : undefined}
            />
          )}
          {panel === 'buy' && (
            <BuyPass th={th} bet={bet} fusion={isFusion} buy={(buy) => void play({ buy })} />
          )}
          {panel === 'auto' &&
            [10, 30, 50, 100].map((n) => (
              <Plaque
                key={n}
                onClick={() => {
                  setAuto(n);
                  setPanel(undefined);
                }}
              >
                {n} {th ? 'รอบ' : 'SPINS'}
              </Plaque>
            ))}
          {panel === 'director' && (
            <>
              <p>
                {th ? 'พรีวิว ไม่มีผลกับเครดิตหรือพลังสะสม' : 'Preview only · Credits and progress stay unchanged'}
              </p>
              <Plaque
                onClick={() => {
                  setPreview((v) => (v === 'compare' ? false : 'compare'));
                  setPanel(undefined);
                }}
              >
                {th ? 'ไอพ่น · 1 / 5 / 10' : 'Engines · 1 / 5 / 10'}
              </Plaque>
              {import.meta.env.DEV && (
                <Plaque onClick={() => void play({}, true)}>
                  {th ? 'คอมโบ · 4 เส้น' : 'Combo · 4 Lines'}
                </Plaque>
              )}
              {import.meta.env.DEV &&
                isFusion &&
                fusionRehearsals.map(([label, fixture]) => (
                  <Plaque key={label} onClick={() => void play({}, false, fixture)}>
                    {label}
                  </Plaque>
                ))}
              {cues
                .filter(([cue]) => cue === 'STAGE_3_ALL')
                .map(([cue, label]) => (
                  <Plaque
                    key={cue}
                    onClick={() => {
                      setAuto(0);
                      void play({ cue });
                    }}
                  >
                    {label}
                  </Plaque>
                ))}
            </>
          )}
          {panel === 'funds' && (
            <Plaque
              onClick={() => {
                void wallet.topUpDemo(5000);
                setPanel(undefined);
              }}
            >
              +5,000
            </Plaque>
          )}
        </Dialog>
      )}
      {showWheel && hold && (
        <Wheel
          dir={dir}
          onError={() => setError(true)}
          key={hold.pendingWheelSpins}
          count={hold.pendingWheelSpins}
          session={session}
          sound={sound}
          th={th}
          collect={(total, h) => {
            setBalance(latestBalance.current);
            dir.reels?.updateHoldCoinValues(h);
            applyHold(h, total);
          }}
        />
      )}
      {error && (
        <Dialog title={th ? 'กรุณาโหลดรอบล่าสุดอีกครั้ง' : 'Reload the latest round'}>
          <Plaque onClick={() => location.reload()}>{th ? 'โหลดใหม่' : 'RELOAD'}</Plaque>
          <Plaque onClick={onExitToHub}>LOBBY</Plaque>
        </Dialog>
      )}
    </div>
  );
}
