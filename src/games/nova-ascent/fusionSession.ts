import type { WalletProvider } from '../../core/contracts';
import { InsufficientFundsError } from '../../core/wallet';
import {
  BET_LEVELS,
  ROCKET_IDS,
  classifyRocketWinTier,
  createRocketAutoSeed,
  createRocketMulberry32,
  getBuyPassCost,
  type RocketBuyPassTier,
} from '../triple-rocket/math';
import { playFusion, type FusionFixture, type FusionOutcome, type FusionVault } from './fusion';
import { growthKey } from './session';
import { triadKey, type TriadSession } from './triadSession';

export const fusionKey = 'pulse_nova_ascent_fusion_v3';
export const roarKey = 'pulse_roar_rush_fusion_v3';
export interface FusionRequest {
  buy?: RocketBuyPassTier;
  idempotencyKey?: string;
  fixture?: FusionFixture;
}

type Round = FusionOutcome & {
  id: string;
  cost: number;
  demo: boolean;
  // -1 is the base spin. Nonnegative indices are the last committed
  // board snapshot, never the next (unrevealed) set of coins.
  cursor: number;
};
interface Save {
  revision: number;
  byBet: Record<string, FusionVault>;
  pending: Round | null;
  phase: 'idle' | 'debit' | 'play' | 'settling';
  completed: string[];
}

function read(key: string, storage?: Storage): Save {
  const raw = storage?.getItem(key);
  if (!raw) return { revision: 0, byBet: {}, pending: null, phase: 'idle', completed: [] };
  const save: Save = JSON.parse(raw);
  const r = save.pending;
  if (
    !Number.isSafeInteger(save.revision) ||
    !save.byBet ||
    !Array.isArray(save.completed) ||
    !['idle', 'debit', 'play', 'settling'].includes(save.phase) ||
    (save.phase === 'idle') !== !r ||
    (r && (r.demo || !Number.isInteger(r.cursor) || r.cursor < -1 || r.cursor >= r.frames.length))
  )
    throw new Error('Invalid NOVA Fusion save');
  return save;
}

// Share the legacy lock so a V2 claim cannot race migration in another tab.
let serial = Promise.resolve();
async function locked<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(triadKey, task);
  const result = serial.then(task);
  serial = result.then(
    () => {},
    () => {},
  );
  return result;
}

export class FusionSession {
  private readonly storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  private readonly preview =
    import.meta.env.DEV && typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  private readonly old: TriadSession | null;
  private saved: Save;
  private readonly key: string;
  private readonly gameId: string;
  private readonly rehearsalKey: string;
  private rehearsal: Round | null = null;
  constructor(
    private readonly wallet: WalletProvider,
    source: TriadSession | 'roar-rush',
    private readonly rng = createRocketMulberry32(createRocketAutoSeed()),
  ) {
    // Only To The Moon has legacy saves. ROAR RUSH starts with its own empty vault.
    this.old = source === 'roar-rush' ? null : source;
    this.gameId = this.old ? 'nova-ascent' : 'roar-rush';
    this.key = this.old ? fusionKey : roarKey;
    this.rehearsalKey = this.key + '_demo';
    this.saved = read(this.key, this.storage);
    const raw = this.preview?.getItem(this.rehearsalKey);
    if (raw && !this.saved.pending) this.rehearsal = JSON.parse(raw);
  }

  get pending() {
    return this.rehearsal ?? this.saved.pending;
  }

  // V1 could have >12 crystals without ever having earned a V2 claim.
  // Only an actual V2 save can carry an outstanding fixed-threshold reward.
  legacy(bet: number) {
    if (!this.old) return false;
    return (
      !!this.old.pending ||
      (!this.saved.byBet[bet] && !!this.storage?.getItem(triadKey) && this.old.hasClaim(bet))
    );
  }

  vault(bet: number): FusionVault {
    const migrated = this.saved.byBet[bet];
    if (migrated) return structuredClone(migrated);
    if (!this.old) return { counts: [0, 0, 0], purple: [] };
    const raw = this.storage?.getItem(triadKey);
    if (raw) {
      const v = this.old.vault(bet);
      return { counts: v.counts.map((n, i) => n + v.reserve[i]), purple: v.purple };
    }
    const growth = this.storage?.getItem(growthKey);
    const legacy = growth && JSON.parse(growth);
    const previous = legacy?.version === 1 ? legacy.rocketsByBet?.[bet] : undefined;
    return { counts: ROCKET_IDS.map((id) => previous?.[id]?.streak ?? 0), purple: [] };
  }

  private save(change: Partial<Save>) {
    const next = { ...this.saved, ...change, revision: this.saved.revision + 1 };
    this.storage?.setItem(this.key, JSON.stringify(next));
    this.saved = next;
  }
  private demo(r: Round | null) {
    if (r) this.preview?.setItem(this.rehearsalKey, JSON.stringify(r));
    else this.preview?.removeItem(this.rehearsalKey);
    this.rehearsal = r;
  }

  private check() {
    if (this.storage && read(this.key, this.storage).revision !== this.saved.revision)
      throw new Error('NOVA changed in another tab');
    if (!this.old) return;
    this.old.assertCurrent();
    const v2 = this.storage?.getItem(triadKey);
    if (v2 && JSON.parse(v2).pending) throw new Error('Unfinished V2 round');
  }

  private async debit() {
    if (this.saved.phase !== 'debit') return;
    const r = this.saved.pending!;
    try {
      await this.wallet.debit(r.cost, { gameId: this.gameId, roundId: r.id, reason: 'spin', bet: r.cost });
    } catch (error) {
      if (error instanceof InsufficientFundsError) this.save({ phase: 'idle', pending: null });
      throw error;
    }
    this.save({ phase: 'play' });
  }
  async start(bet: number, request: FusionRequest = {}) {
    return locked(async () => {
      this.check();
      const { buy, fixture, idempotencyKey } = request;
      // The existing wallet persists receipts for the triad- namespace.
      const id =
        (this.old ? 'triad-v3-' : 'triad-roar-v3-') +
        (idempotencyKey || globalThis.crypto?.randomUUID?.() || Date.now() + '-' + createRocketAutoSeed());
      if (this.pending) {
        if (this.pending.id !== id || this.pending.bet !== bet || this.pending.buy !== buy)
          throw new Error('NOVA round in progress');
        await this.debit();
        return this.pending;
      }
      if (this.saved.completed.includes(id)) throw new Error('NOVA round already settled');
      if (
        !BET_LEVELS.some((n) => n === bet) ||
        (buy && buy !== 'SINGLE_ROCKET' && buy !== 'TRIPLE_POP') ||
        (fixture && (!import.meta.env.DEV || buy)) ||
        this.legacy(bet)
      )
        throw new Error('Invalid NOVA request');
      const cost = fixture ? 0 : buy ? getBuyPassCost(bet, buy) : bet;
      const balance = await this.wallet.getBalance();
      if (balance < cost) throw new InsufficientFundsError(cost, balance);
      const vault = fixture ? { counts: [1, 5, 10], purple: [] } : this.vault(bet);
      const result = playFusion(
        bet,
        vault,
        fixture ? createRocketMulberry32(20261230) : this.rng,
        buy,
        fixture,
      );
      const round: Round = { ...result, id, cost, cursor: -1, demo: !!fixture };
      if (fixture) this.demo(round);
      else {
        // Commit the outcome before withdrawing credits. Recovery never rerolls.
        this.save({ pending: round, phase: 'debit' });
        await this.debit();
      }
      return round;
    });
  }

  recover() {
    return locked(async () => {
      if (this.storage) this.saved = read(this.key, this.storage);
      if (this.saved.pending && this.rehearsal) this.demo(null);
      this.check();
      await this.debit();
      if (this.saved.phase === 'settling') await this.settle();
      return this.pending;
    });
  }

  advance(expected: Round) {
    return locked(async () => {
      this.check();
      if (
        this.pending !== expected ||
        expected.cursor + 1 >= expected.frames.length ||
        (!expected.demo && this.saved.phase !== 'play')
      )
        throw new Error('Invalid respin');
      const next = { ...expected, cursor: expected.cursor + 1 };
      if (expected.demo) this.demo(next);
      else this.save({ pending: next });
      return next;
    });
  }

  private async settle() {
    const r = this.saved.pending!;
    const totalWin = r.totalCents / 100;
    if (totalWin) await this.wallet.credit(totalWin, { gameId: this.gameId, roundId: r.id, reason: 'fusion', totalWin });
    const base = Math.round(r.baseCents / r.mult);
    await this.wallet.recordSpin?.({
      id: r.id,
      gameId: this.gameId,
      bet: r.cost,
      totalWin,
      timestamp: Date.now(),
      maxMultiplier: totalWin / r.bet,
      winTier: classifyRocketWinTier(totalWin, r.bet),
      triggeredFreeSpins: false,
      nova: {
        base: base / 100,
        purple: (r.baseCents - base) / 100,
        red: 0,
        green: 0,
        spins: 0,
        hold: (r.totalCents - r.baseCents) / 100,
        boards: r.frames.at(-1)?.map((b) => b.totalCents / 100),
        grands: r.frames.at(-1)?.filter((b) => b.grand).length,
      },
    });
    this.save({
      pending: null,
      phase: 'idle',
      byBet: { ...this.saved.byBet, [r.bet]: r.after },
      completed: [r.id, ...this.saved.completed.slice(0, 127)],
    });
  }

  finish(expected: Round) {
    return locked(async () => {
      this.check();
      if (!this.pending) return;
      if (this.pending !== expected || expected.cursor !== expected.frames.length - 1)
        throw new Error('Incomplete NOVA boards');
      if (expected.demo) return this.demo(null);
      if (this.saved.phase === 'debit') throw new Error('Unpaid NOVA round');
      if (this.saved.phase !== 'settling') this.save({ phase: 'settling' });
      await this.settle();
    });
  }
}
