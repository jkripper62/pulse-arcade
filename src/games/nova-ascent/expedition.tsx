import { useCallback, useEffect, useRef, useState } from 'react';
import { cancellableSleep } from '../../core/anticipation';
import {
  ROCKET_IDS,
  streakToRocketStage,
  classifyRocketWinTier,
  JACKPOT_MULTS,
  type RocketId,
  type HoldAndWinState,
  type RocketVisualState,
  type HoldRespinStepResult,
} from '../triple-rocket/math';
import { type Award } from '../triple-rocket/presentation';
import { type Director, fmt, reduceMotion } from './director';
import { type NovaSound } from './sound';
import { Wheel } from './controls';
import { OrbitCoins, OrbitSummary, OrbitWheel, PrismFlight, type OrbitCue } from './OrbitRewards';
import type { TriadSession } from './triadSession';
import type { TriadEvent, TriadRound, TriadVault, TriadRequest } from './triad';
import './expedition.css';

type Spin = Extract<TriadEvent, { kind: 'spin' }>;
type Prism = Extract<TriadEvent, { kind: 'prism' }>;
type Input = {
  session?: TriadSession;
  dir: Director;
  sound: NovaSound;
  th: boolean;
  turbo: boolean;
  bet: number;
  skip: { current: boolean };
  gone: { current: boolean };
  onWin: (value: number) => void;
  onMessage: (text: string) => void;
  onHold: (state: HoldAndWinState | null) => void;
  onLevels: (levels: number[]) => void;
  stopAuto: () => void;
  launch: (ids: RocketId[]) => Promise<void>;
  animateSpin: (event: Spin) => Promise<void>;
  animateHold: (state: HoldAndWinState, step: HoldRespinStepResult) => Promise<void>;
  celebrate: (award: Award, win: number) => void;
};
type Prompt = { round: TriadRound; event: TriadEvent; done: () => void; fail: (e: unknown) => void };
type Free = { count: number; left: number; cents: number; result?: boolean; arriving?: boolean };

export function asRockets(v: TriadVault) {
  const state = (id: RocketId, index: number): RocketVisualState => ({
    id,
    streak: v.counts[index],
    stage: streakToRocketStage(v.counts[index]),
    totalPops: 0,
  });
  return { purple: state('purple', 0), red: state('red', 1), green: state('green', 2) };
}

function holdState(e: TriadEvent | undefined) {
  if (e?.kind === 'respin') return e.step.state;
  if (e?.kind === 'hold') return e.state;
  if (e?.kind === 'eclipse') return e.result.state;
  return null;
}

// Reconstruct the on-screen subtotal solely from already presented events.
// The authoritative award is settled by TriadSession, never by an animation.
function freeProgress(events: TriadEvent[], end: number) {
  let cents = 0,
    count = 0,
    left = 0;
  for (let i = 0; i < end; i++) {
    const e = events[i];
    if (e.kind === 'wheel' && e.color === 'green') {
      count = left = e.value;
      cents = 0;
    }
    if (e.kind === 'spin' && e.free) {
      cents += e.baseCents;
      left = e.count - e.free;
    }
    if (e.kind === 'prism' && e.free) cents += e.baseCents * (e.mult - 1);
    if (e.kind === 'freeEnd') count = 0;
  }
  return count ? { count, left, cents } : undefined;
}

export function useExpedition(opts: Input) {
  const { session, dir, sound, th, turbo, skip, gone, bet, onWin, onHold, onLevels, onMessage, stopAuto } =
    opts;
  const [shown, setShown] = useState<TriadVault>();
  const [prompt, setPrompt] = useState<Prompt>();
  const [free, setFree] = useState<Free>();
  const [badge, setBadge] = useState<Prism>();
  const [demo, setDemo] = useState(false);
  const [reveal, setReveal] = useState<number[]>([]);
  const [manual, setManual] = useState(false);
  const current = useRef<Prompt | undefined>(undefined);
  const advance = useRef<(() => void) | undefined>(undefined);
  const fast = useRef(turbo);
  fast.current = turbo;
  const auto = useRef(false);
  const [autoHold, setAutoHold] = useState(false);
  const pauseAuto = () => {
    auto.current = false;
    setAutoHold(false);
  };
  const toggleHold = () => {
    auto.current = !auto.current;
    setAutoHold(auto.current);
    if (auto.current) advance.current?.();
  };
  const sfx = useCallback((cue: OrbitCue, value?: number) => sound.orbit(cue, value), [sound]);
  const vault = shown ?? session?.vault(bet);
  const pending = session?.pending;
  const claim = !!session && !pending && session.hasClaim(bet);

  useEffect(
    () => () => {
      current.current?.done();
      advance.current?.();
    },
    [],
  );
  function show(v: TriadVault, active: RocketId[] = []) {
    setShown(v);
    dir.sync(asRockets(v), active);
    dir.armed = v.counts.map((n) => n === 11);
    onLevels(dir.engineLevels);
  }
  function wait(round: TriadRound, event: TriadEvent) {
    if (gone.current) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const task: Prompt = { round, event, done: resolve, fail: reject };
      current.current = task;
      setPrompt(task);
    }).finally(() => {
      current.current = undefined;
      setPrompt(undefined);
    });
  }
  function playable() {
    return !gone.current && !skip.current;
  }
  async function delay(ms: number) {
    await cancellableSleep(ms, () => !playable());
  }
  async function fly(ids: RocketId[]) {
    if (!ids.length || !playable()) return;
    dir.active = ids;
    dir.spinning = false;
    await opts.launch(ids);
    dir.active = [];
  }
  async function run(request: TriadRequest) {
    if (!session) return;
    const restored = session.pending ? await session.recover() : null;
    if (request.idempotencyKey === 'resume' && !restored) return;
    let round = restored ?? (await session.start(bet, request, !!request.claim));
    if (gone.current) return;
    setDemo(round.demo);
    let last = round.events[round.cursor - 1];
    let prior = holdState(last);
    let meter = freeProgress(round.events, round.cursor);
    let flown = false;
    const hasRewards = round.events.some((e) => e.kind !== 'total' && e.kind !== 'spin');
    if (hasRewards) stopAuto();
    if (prior) {
      dir.reels?.enterHoldMode(prior);
      onHold(prior);
      sound.bonus = true;
    }
    if (meter) {
      setFree(meter);
      dir.echo = true;
      sound.bonus = true;
    }
    if (round.cursor > 0 && !prior) {
      const previous = round.events
        .slice(0, round.cursor)
        .reverse()
        .find((e) => e.kind === 'spin');
      if (previous?.kind === 'spin') dir.reels?.exitHoldMode(previous.grid);
    }
    show(last?.vault ?? round.before, prior?.activeRockets);
    try {
      while (!gone.current) {
        const e = round.events[round.cursor],
          next = round.events[round.cursor + 1];
        if (!e) throw Error('Missing NOVA event');
        skip.current = false;
        dir.spinning = false;
        if (e.kind === 'spin') {
          if (e.free) {
            meter ??= { left: e.count, count: e.count, cents: 0 };
            setFree({ ...meter, left: e.count - e.free });
            dir.echo = true;
            sound.bonus = true;
          } else if (next?.kind === 'prism') setBadge(next);
          dir.spinning = true;
          onWin(0);
          sound.spin();
          await opts.animateSpin(e);
          if (gone.current) return;
          dir.spinning = false;
          show(e.vault);
          if (e.free && meter) {
            meter = { ...meter, left: e.count - e.free, cents: meter.cents + e.baseCents };
            setFree(meter);
            if (e.ready.length) onMessage(th ? 'พร้อมรับหลังจบฟรีสปิน' : 'BONUS READY');
            await delay(reduceMotion() || fast.current ? 170 : 520);
          } else if (e.ready.length) {
            await delay(fast.current ? 140 : 370);
          }
        } else if (e.kind === 'prism') {
          onWin(e.baseCents / 100);
          if (e.free) onMessage((th ? 'ฟรีสปิน ' : 'FREE SPIN ') + e.free + '/' + e.count);
          if (!badge && last?.kind !== 'spin') {
            setBadge(e);
            await delay(240);
          }
          if (gone.current) return;
          await wait(round, e);
          setBadge(undefined);
          onMessage('');
          if (e.free && meter) {
            meter = { ...meter, cents: meter.cents + e.baseCents * (e.mult - 1) };
            setFree(meter);
          }
          if (!e.free && !meter && last?.kind === 'spin' && last.ready.length) {
            await fly(last.ready);
            flown = true;
          }
        } else if (e.kind === 'wheel') {
          const ids = ROCKET_IDS.filter((_, i) => e.vault.counts[i] === 12);
          if (!flown) await fly(ids.length ? ids : [e.color]);
          if (gone.current) return;
          flown = true;
          if (e.color === 'green') setFree({ count: e.value, left: e.value, cents: 0, arriving: true });
          pauseAuto();
          sound.bonus = true;
          await wait(round, e);
          if (e.color === 'green') {
            dir.echo = true;
            meter = { count: e.value, left: e.value, cents: 0 };
            setFree(meter);
            await delay(fast.current ? 260 : 860);
          }
        } else if (e.kind === 'board') {
          sound.bonus = true;
          setReveal(round.opened.slice());
          await wait(round, e);
        } else if (e.kind === 'freeEnd') {
          setFree({ count: e.count, left: 0, cents: e.totalCents, result: true });
          onWin(e.totalCents / 100);
          sound.payout();
          await delay(fast.current ? 780 : 1600);
          setFree(undefined);
          meter = undefined;
          dir.echo = false;
          flown = false;
        } else if (e.kind === 'hold') {
          pauseAuto();
          sound.bonus = true;
          dir.reels?.exitHoldMode();
          await fly(e.state.activeRockets);
          if (gone.current) return;
          dir.reels?.enterHoldMode(e.state);
          onHold(e.state);
          onWin(e.state.totalBonusMult * bet);
        } else if (e.kind === 'respin') {
          if (!prior) throw Error('Missing previous Hold & Win state');
          if (!auto.current) {
            setManual(true);
            await new Promise<void>((resolve) => {
              advance.current = resolve;
            });
            advance.current = undefined;
            setManual(false);
          } else await delay(700);
          if (gone.current) return;
          skip.current = false;
          dir.spinning = true;
          sound.spin();
          await opts.animateHold(prior, e.step);
          dir.spinning = false;
          onHold(e.step.state);
          onWin(e.step.state.totalBonusMult * bet);
        } else if (e.kind === 'eclipse') {
          await wait(round, e);
          dir.reels?.updateHoldCoinValues(e.result.state);
          onHold(e.result.state);
          onWin(e.result.state.totalBonusMult * bet);
        } else {
          const t = round.totals;
          const value = t.totalCents / 100;
          const grand = round.events.some((a) => holdState(a)?.grandAwarded);
          const tier = classifyRocketWinTier(value, bet);
          onWin(value);
          dir.reels?.exitHoldMode();
          onHold(null);
          pauseAuto();
          sound.bonus = false;
          dir.echo = false;
          show(round.after);
          if (hasRewards && value > 0) await wait(round, e);
          if (gone.current) return;
          await session.finish();
          if (gone.current) return;
          if (grand || value >= bet * 5)
            opts.celebrate(
              grand ? 'grand' : tier === 'EUPHORIA' ? 'euphoria' : tier === 'MEGA' ? 'mega' : 'big',
              value,
            );
          else if (value > 0) sound.payout();
          return hasRewards;
        }
        if (gone.current) return;
        prior = holdState(e);
        if (prior && !prior.active && !prior.pendingWheelSpins) {
          await delay(fast.current ? 320 : 810);
          onHold(null);
          dir.reels?.exitHoldMode();
          pauseAuto();
        }
        show(e.vault, prior?.activeRockets);
        last = e;
        round = await session.next();
      }
    } finally {
      if (!gone.current) {
        setShown(undefined);
        setBadge(undefined);
        setFree(undefined);
        setManual(false);
        setPrompt(undefined);
        sound.bonus = false;
        dir.echo = false;
      }
    }
  }

  const event = prompt?.event;
  const prism = event?.kind === 'prism' ? event : badge;
  const common = { th, turbo, sfx };
  const totals = prompt?.round.totals;
  const freeExtra =
    prompt?.round.events.reduce(
      (sum, e) => sum + (e.kind === 'prism' && e.free ? e.baseCents * (e.mult - 1) : 0),
      0,
    ) ?? 0;
  const jackpot =
    event?.kind === 'total' && prompt
      ? prompt.round.events.reduce(
          (sum, e) =>
            sum +
            (e.kind === 'respin' && e.step.grandHit
              ? JACKPOT_MULTS.GRAND * bet * 100
              : e.kind === 'eclipse' && e.result.wedge.kind === 'jackpot'
                ? Math.round(e.result.addedMult * bet * 100)
                : 0),
          0,
        )
      : 0;
  const overlay = (
    <>
      {prism && (
        <PrismFlight
          key={prism.id}
          {...common}
          factor={prism.mult}
          before={prism.baseCents}
          after={prism.baseCents * prism.mult}
          fly={event?.kind === 'prism'}
          onWin={(c) => onWin(c / 100)}
          onDone={() => {
            if (event?.kind === 'prism') prompt?.done();
          }}
        />
      )}
      {prompt && event?.kind === 'wheel' && (
        <OrbitWheel key={event.id} {...common} value={event.value} color={event.color} onDone={prompt.done} />
      )}
      {prompt && event?.kind === 'board' && (
        <OrbitCoins
          key={event.id}
          {...common}
          board={event.index}
          boards={event.count}
          previous={event.priorCents}
          values={event.coins}
          revealed={reveal}
          onReveal={async (index: number) => {
            if (current.current !== prompt || !session) return;
            try {
              const active = await session.open([index]);
              setReveal(active.opened.slice());
            } catch (err) {
              prompt.fail(err);
              throw err;
            }
          }}
          onDone={prompt.done}
        />
      )}
      {prompt && event?.kind === 'eclipse' && (
        <Wheel
          key={event.id}
          count={holdState(prompt.round.events[prompt.round.cursor - 1])?.pendingWheelSpins ?? 1}
          th={th}
          dir={dir}
          sound={sound}
          session={{
            demo: prompt.round.demo,
            wheel: async () => ({ result: event.result, total: event.result.state.totalBonusMult * bet }),
          }}
          collect={prompt.done}
          onError={() => prompt.fail(Error('Wheel presentation failed'))}
        />
      )}
      {prompt && event?.kind === 'total' && totals && (
        <OrbitSummary
          {...common}
          base={totals.baseCents + totals.purpleCents - freeExtra}
          coins={totals.redCents}
          spins={totals.freeSpins}
          free={totals.greenCents + freeExtra}
          hold={totals.holdCents - jackpot}
          jackpot={jackpot}
          total={totals.totalCents}
          onDone={prompt.done}
        />
      )}
    </>
  );
  const counter = free && (
    <div className={'na-series' + (free.result ? ' na-series-end' : '')} role="status">
      <div>
        {th ? (free.result ? 'ใช้ฟรีสปิน' : 'ฟรีสปินคงเหลือ') : free.result ? 'SPINS USED' : 'FREE SPINS LEFT'}{' '}
        <b data-orbit-free>{free.arriving ? '—' : free.result ? free.count : free.left}</b>
      </div>
      <div>
        {th ? 'รางวัลสะสม' : 'SERIES WIN'} <b>{fmt(free.cents / 100)}</b>
      </div>
    </div>
  );
  return {
    vault,
    claim,
    demo,
    free,
    overlay,
    counter,
    run,
    manual,
    step: () => advance.current?.(),
    autoHold,
    toggleHold,
    isDialog: !!event,
    eclipse: event?.kind === 'eclipse',
    stopAuto: pauseAuto,
  };
}
