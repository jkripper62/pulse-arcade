import { BONUS_TIME, introMs, respinMs } from './fusionTiming';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { cancellableSleep } from '../../core/anticipation';
import { classifyRocketWinTier, ROCKET_IDS, streakToRocketStage, type RocketId } from '../triple-rocket/math';
import type { Award } from '../triple-rocket/presentation';
import { reduceMotion, type Director } from './director';
import type { FusionOutcome, FusionVault } from './fusion';
import type { FusionRequest, FusionSession } from './fusionSession';
import type { NovaSound } from './sound';
import { echoPass, prismPass, startFlyby, type RocketPass } from './prismMotion';

export function fleet(vault: FusionVault) {
  function ship(i: number) {
    const streak = vault.counts[i];
    return { id: ROCKET_IDS[i], streak, stage: streakToRocketStage(streak), totalPops: 0 };
  }
  return { purple: ship(0), red: ship(1), green: ship(2) };
}

export type FusionScene = {
  round: FusionOutcome;
  index: number;
  phase: 'intro' | 'ready' | 'spin' | 'impact' | 'collect';
  collected: number;
  pass?: RocketPass;
  strikes: number;
  turbo: boolean;
};

interface Props {
  session?: FusionSession;
  th: boolean;
  bet: number;
  dir: Director;
  sound: NovaSound;
  gone: RefObject<boolean>;
  skip: RefObject<boolean>;
  turbo: boolean;
  launch: (ids: RocketId[]) => Promise<void>;
  animate: (r: FusionOutcome) => Promise<void>;
  levels: (values: number[]) => void;
  message: (text: string) => void;
  win: (amount: number) => void;
  stopBase: () => void;
  celebrate: (tier: Award, value: number, fullBoards?: number) => void;
}

export function useFusion(p: Props) {
  const { session, bet, dir, sound, gone, skip, th } = p;
  const [scene, setScene] = useState<FusionScene>();
  const [summary, setSummary] = useState<Pick<FusionOutcome, 'baseCents' | 'frames'>>();
  const [automatic, setAutomatic] = useState(false);
  const [demo, setDemo] = useState(false);
  const auto = useRef(false);
  const next = useRef<() => void>(undefined);
  const fast = useRef(p.turbo);
  fast.current = p.turbo;

  const step = () => next.current?.();
  const toggle = () => {
    auto.current = !auto.current;
    setAutomatic(auto.current);
    if (auto.current) step();
  };
  useEffect(() => () => step(), []);

  async function run(request: FusionRequest) {
    if (!session) return;
    let r = request.idempotencyKey === 'resume' ? await session.recover() : await session.start(bet, request);
    if (!r || gone.current) return;
    const round = r;
    setSummary(undefined);
    const still = reduceMotion();
    const interrupted = () => gone.current || skip.current;
    const wait = (ms: number) => cancellableSleep(ms, interrupted);
    // Flyby deadlines already include the scale and use absolute timestamps.
    const beat = (ms: number) => wait(ms * BONUS_TIME);
    const bonus = round.frames.length > 0;
    const show = (phase: FusionScene['phase'], collected = 0, pass?: RocketPass, strikes = 0) => {
      if (!gone.current)
        setScene({ round, index: r!.cursor, phase, collected, pass, strikes, turbo: fast.current });
    };
    // Replay one ship at a time. Absolute deadlines keep camera, score and
    // counter reveals together on a slow frame or after resuming a tab.
    const fly = async (pass: RocketPass, quick: boolean) => {
      pass.awaitingFrame = true;
      show('impact', 0, pass);
      // Heavy board layout can consume a whole Turbo pass before WebGL
      // paints. Bound the wait if rendering is suspended or unavailable.
      await cancellableSleep(1200, () => interrupted() || !pass.awaitingFrame);
      if (interrupted()) return;
      startFlyby(pass, performance.now());
      if (pass.ship === 'green') sound.echoLaunch(quick);
      else sound.prismLaunch(quick);
      for (const [i, hit] of pass.hits.entries()) {
        await wait(pass.start + hit.at - performance.now());
        if (interrupted()) return;
        show('impact', 0, pass, i + 1);
        const last = i === pass.hits.length - 1;
        if (pass.ship === 'purple') sound.prismStrike(pass.hits[i].mult, hit.board, last, quick);
        else sound.echoStrike(hit.board, last, quick);
      }
      await wait(pass.start + pass.duration - performance.now());
    };
    const echo = round.active.includes('green');
    const ready = async () => {
      show('ready');
      if (auto.current) {
        await cancellableSleep(BONUS_TIME * (fast.current ? 100 : 300), () => gone.current || !auto.current);
      }
      if (!auto.current && !gone.current) {
        await new Promise<void>((resolve) => {
          next.current = () => {
            next.current = undefined;
            resolve();
          };
        });
      }
    };
    setDemo(r.demo);
    if (bonus) p.stopBase();
    try {
      if (r.cursor < 0) {
        dir.reels?.setFusionValues(round.values);
        sound.spin();
        await p.animate(round);
        if (gone.current) return;
        if (round.mult > 1) {
          p.message((th ? 'พลังเดิม ' : 'SAVED PRISM ') + '×' + round.mult);
          sound.orbit('prism');
          await wait(580);
        }
      } else {
        // Re-enter directly on the last revealed snapshot after a reload.
        dir.reels?.restoreFusionGrid(round.grid, round.values);
      }
      dir.spinning = false;
      dir.sync(fleet(round.after), round.active);
      p.levels(dir.engineLevels);
      if (bonus) {
        sound.bonus = true;
        if (r.cursor < 0) {
          await p.launch(round.active);
          if (gone.current) return;
          r = await session.advance(r);
          if (gone.current) return;
          show('intro');
          if (!interrupted())
            sound.openBoards(
              round.active,
              round.frames[0].length,
              round.buy === 'TRIPLE_POP',
              fast.current,
              still,
            );
          await wait(still ? 350 : introMs(fast.current));
          if (echo && !still && !interrupted()) {
            const opening = echoPass(round.frames[0], fast.current, performance.now());
            if (opening) await fly(opening, fast.current);
          }
        }
        while (!gone.current) {
          const current = r.frames[r.cursor];
          p.win((r.baseCents + current.reduce((sum, board) => sum + board.totalCents, 0)) / 100);
          skip.current = false;
          if (r.cursor === r.frames.length - 1) break;
          await ready();
          if (gone.current) return;
          skip.current = false;
          const quick = fast.current;
          show('spin');
          sound.spin();
          await wait(still ? 85 : respinMs(quick));
          if (gone.current) return;
          r = await session.advance(r);
          if (gone.current) return;
          const updated = r.frames[r.cursor];
          const newlyFull = updated.filter((b, i) => b.grand && !current[i].grand).length;
          const green =
            echo && !still && !interrupted() ? echoPass(updated, quick, performance.now()) : undefined;
          if (!interrupted()) sound.boardImpact(updated, 0, echo && !green, quick);
          if (green) await fly(green, quick);
          const purple = still || interrupted() ? undefined : prismPass(updated, quick, performance.now());
          if (purple) await fly(purple, quick);
          if (((!green && !purple) || newlyFull) && !interrupted()) {
            show('impact');
            if (newlyFull) sound.boardGrand();
            const impactMs = fast.current ? (newlyFull ? 480 : 300) : newlyFull ? 1100 : 650;
            await wait(still ? 120 : BONUS_TIME * impactMs);
          }
        }
        if (gone.current) return;
        // Tally the actual locked values once, in the same order as the art.
        // No calls to the wallet until the complete round is ready.
        const last = r.frames[r.cursor];
        show('collect');
        let collected = 0;
        let tally = r.baseCents;
        if (!still) {
          p.win(tally / 100);
          await beat(250);
          for (const board of last) {
            for (const cell of board.cells) {
              if (interrupted()) break;
              if (!cell) continue;
              tally += cell.cents;
              show('collect', ++collected);
              p.win(tally / 100);
              sound.orbit('coin', collected);
              await beat(fast.current ? 50 : 110);
            }
            if (interrupted()) break;
            if (board.grand) {
              tally += board.totalCents - board.cells.reduce((sum, coin) => sum + (coin?.cents ?? 0), 0);
              sound.orbit('wheelWin');
              p.win(tally / 100);
            }
            await beat(fast.current ? 60 : 190);
          }
        }
        if (gone.current) return;
        show(
          'collect',
          last.reduce((n, board) => n + board.cells.filter(Boolean).length, 0),
        );
        p.win(round.totalCents / 100);
        await wait(still ? 180 : BONUS_TIME * (fast.current ? 180 : 480));
      }
      if (gone.current) return;
      await session.finish(r);
      if (gone.current) return;
      const value = r.totalCents / 100;
      p.win(value);
      if (bonus) {
        sound.bonus = false;
        const final = round.frames.at(-1)!;
        setSummary({ baseCents: round.baseCents, frames: [final] });
        p.celebrate('total', value, final.filter((board) => board.grand).length);
      } else if (value >= bet * 5) {
        const tier = classifyRocketWinTier(value, bet);
        p.celebrate(tier === 'EUPHORIA' ? 'euphoria' : tier === 'MEGA' ? 'mega' : 'big', value);
      } else if (value) sound.payout();
      return bonus;
    } finally {
      sound.stopFlyby();
      next.current = undefined;
      auto.current = false;
      if (!gone.current) {
        setAutomatic(false);
        setScene(undefined);
        sound.bonus = false;
      }
    }
  }
  return { run, scene, summary, manual: scene?.phase === 'ready', step, automatic, toggle, demo };
}
