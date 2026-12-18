import type { WalletProvider } from '../../core/contracts';
import { InsufficientFundsError } from '../../core/wallet';
import {
  BET_LEVELS,
  ROCKET_IDS,
  classifyRocketWinTier,
  createRocketAutoSeed,
  createRocketMulberry32,
  getBuyPassCost,
  type RocketRngFn,
} from '../triple-rocket/math';
import {
  copyVault,
  createTriadRunner,
  initialVault,
  CRYSTALS_REQUIRED,
  triadDefaults,
  type TriadRequest,
  type TriadRound,
  type TriadVault,
} from './triad';

export const triadKey = 'pulse_nova_ascent_triad_v2';
const legacyKey = 'pulse_nova_ascent_growth_v1';
const rehearsalKey = 'pulse_nova_ascent_triad_rehearsal_v2';
const gameId = 'nova-ascent';

interface Save {
  revision: number;
  byBet: Record<string, TriadVault>;
  pending: TriadRound | null;
  phase: 'idle' | 'debit' | 'play' | 'settling';
  completed: string[];
}

function migrate(storage: Storage | undefined): Save {
  // The previous game keeps ownership of its save until its last Hold finishes.
  // Do not derive badges from lifetime pops, or rewrite any legacy key.
  const raw = storage?.getItem(legacyKey);
  const legacy = raw && JSON.parse(raw);
  const byBet: Record<string, TriadVault> = {};
  for (const bet of BET_LEVELS) {
    const old = legacy?.version === 1 ? legacy.rocketsByBet?.[bet] : undefined;
    if (old) byBet[bet] = initialVault(ROCKET_IDS.map((id) => old[id]?.streak ?? 0));
  }
  return { revision: 0, byBet, pending: null, phase: 'idle', completed: [] };
}

function load(storage: Storage | undefined) {
  const raw = storage?.getItem(triadKey);
  if (!raw) return migrate(storage);
  const saved: Save = JSON.parse(raw);
  if (
    !Number.isSafeInteger(saved.revision) ||
    !saved.byBet ||
    !Array.isArray(saved.completed) ||
    !['idle', 'play', 'debit', 'settling'].includes(saved.phase) ||
    (saved.phase === 'idle') !== !saved.pending ||
    (saved.pending && !saved.pending.events[saved.pending.cursor])
  )
    throw new Error('Invalid NOVA save');
  return saved;
}

// Web Locks serialize the same origin across tabs. The fallback serializes
// multiple instances in one JS context (including headless test runners).
let queue = Promise.resolve();
async function locked<T>(action: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(triadKey, action);
  const result = queue.then(action);
  queue = result.then(
    () => {},
    () => {},
  );
  return result;
}

function idFor(key?: string) {
  return (
    'triad-' +
    (key || globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + createRocketAutoSeed())
  );
}

export class TriadSession {
  private readonly storage = typeof localStorage === 'undefined' ? undefined : localStorage;
  private readonly demoStorage =
    import.meta.env.DEV && typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  private saved: Save;
  private rehearsal: TriadRound | null = null;

  constructor(
    private readonly wallet: WalletProvider,
    private readonly rng: RocketRngFn = createRocketMulberry32(createRocketAutoSeed()),
    private readonly params: Record<string, number> = triadDefaults,
  ) {
    this.saved = load(this.storage);
    const raw = this.demoStorage?.getItem(rehearsalKey);
    if (raw && !this.saved.pending) this.rehearsal = JSON.parse(raw);
  }

  get pending() {
    return this.rehearsal ?? this.saved.pending;
  }

  vault(bet: number): TriadVault {
    const r = this.pending;
    if (r && r.bet === bet) return copyVault(r.cursor ? r.events[r.cursor - 1].vault : r.before);
    const v = this.saved.byBet[bet];
    return v ? copyVault(v) : initialVault();
  }

  hasClaim(bet: number) {
    return !this.pending && this.vault(bet).counts.includes(CRYSTALS_REQUIRED);
  }

  private save(update: Partial<Save>) {
    const next: Save = { ...this.saved, ...update, revision: this.saved.revision + 1 };
    this.storage?.setItem(triadKey, JSON.stringify(next));
    this.saved = next;
  }

  private saveDemo(r: TriadRound | null) {
    if (r) this.demoStorage?.setItem(rehearsalKey, JSON.stringify(r));
    else this.demoStorage?.removeItem(rehearsalKey);
    this.rehearsal = r;
  }

  assertCurrent() {
    if (this.storage && load(this.storage).revision !== this.saved.revision)
      throw new Error('NOVA round changed in another tab');
    const legacy = this.storage?.getItem('pulse_nova_ascent_hold_v1');
    if (legacy) {
      const hold = JSON.parse(legacy)?.hold;
      if (hold?.active || hold?.pendingWheelSpins)
        throw new Error('Finish saved Hold & Win before starting NOVA');
    }
  }

  // A round is stored before the first wallet call. The wallet persists each
  // receipt with the balance so replaying a half-complete operation is safe.
  private async debit() {
    if (this.saved.phase !== 'debit') return;
    const r = this.saved.pending!;
    try {
      await this.wallet.debit(r.cost, { gameId, roundId: r.id, reason: 'spin', bet: r.cost });
    } catch (error) {
      if (error instanceof InsufficientFundsError) this.save({ phase: 'idle', pending: null });
      throw error;
    }
    this.save({ phase: 'play' });
  }

  async recover() {
    return locked(async () => {
      if (this.storage) this.saved = load(this.storage);
      if (this.saved.pending && this.rehearsal) this.saveDemo(null);
      this.assertCurrent();
      await this.debit();
      if (this.saved.phase === 'settling') await this.settle();
      return this.pending;
    });
  }

  async start(bet: number, request: TriadRequest = {}, retiring = false): Promise<TriadRound> {
    const id = idFor(request.idempotencyKey);
    return locked(async () => {
      this.assertCurrent();
      if (this.pending) {
        if (this.pending.id !== id || this.pending.bet !== bet) throw new Error('NOVA round in progress');
        await this.debit();
        return this.pending;
      }
      if (this.saved.completed.includes(id)) throw new Error('NOVA round already settled');
      const { claim, buy, fixture } = request;
      if (fixture && !import.meta.env.DEV) throw new Error('NOVA rehearsal unavailable');
      if (
        (buy && claim) ||
        (buy && buy !== 'SINGLE_ROCKET' && buy !== 'TRIPLE_POP') ||
        !BET_LEVELS.some((n) => n === bet)
      )
        throw new RangeError('Invalid NOVA request');
      const v = fixture ? initialVault(fixture.counts) : this.vault(bet);
      if (!buy && !!claim !== v.counts.includes(CRYSTALS_REQUIRED)) throw new Error('Check NOVA claim');
      const cost = buy ? getBuyPassCost(bet, buy) : bet;
      if (!fixture && !claim) {
        const balance = await this.wallet.getBalance();
        if (balance < cost) throw new InsufficientFundsError(cost, balance);
      }
      const rng = fixture ? createRocketMulberry32(fixture.seed ?? 20261230) : this.rng;
      // During migration only already claimable rewards belong to V2. Keep
      // surplus out of the three-badge reset so it transfers to V3 intact.
      const carry = retiring && claim ? v.reserve.slice() : undefined;
      if (carry) v.reserve.fill(0);
      const r = createTriadRunner(this.params, bet, rng, v).play(id, request);
      if (carry) {
        r.before.reserve = carry;
        r.after.reserve = r.after.reserve.map((n, i) => n + carry[i]);
      }
      if (fixture) this.saveDemo(r);
      else {
        this.save({ pending: r, phase: r.cost ? 'debit' : 'play' });
        await this.debit();
      }
      return r;
    });
  }

  private transition(update: (round: TriadRound) => TriadRound) {
    const expected = this.pending;
    return locked(async () => {
      this.assertCurrent();
      const r = this.pending;
      if (
        !expected ||
        !r ||
        r.id !== expected.id ||
        r.cursor !== expected.cursor ||
        this.saved.phase === 'settling'
      )
        throw new Error('NOVA event already advanced');
      await this.debit();
      const next = update(r);
      if (next !== r) {
        if (r.demo) this.saveDemo(next);
        else this.save({ pending: next });
      }
      return next;
    });
  }

  open(indices: readonly number[]) {
    return this.transition((r) => {
      const event = r.events[r.cursor];
      if (
        event.kind !== 'board' ||
        indices.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= event.coins.length)
      )
        throw new RangeError('Invalid NOVA coin');
      const opened = [...new Set([...r.opened, ...indices])];
      return opened.length === r.opened.length ? r : { ...r, opened };
    });
  }

  next() {
    return this.transition((r) => {
      const event = r.events[r.cursor];
      if (event.kind === 'total' || (event.kind === 'board' && r.opened.length !== event.coins.length))
        throw new Error('NOVA reward incomplete');
      return { ...r, cursor: r.cursor + 1, opened: [] };
    });
  }

  private async settle() {
    const r = this.saved.pending!;
    const t = r.totals;
    const totalWin = t.totalCents / 100;
    if (totalWin) await this.wallet.credit(totalWin, { gameId, roundId: r.id, reason: 'triad', totalWin });
    await this.wallet.recordSpin?.({
      id: r.id,
      gameId,
      bet: r.cost,
      totalWin,
      timestamp: Date.now(),
      maxMultiplier: totalWin / r.bet,
      winTier: classifyRocketWinTier(totalWin, r.bet),
      triggeredFreeSpins: t.freeSpins > 0,
      nova: {
        base: t.baseCents / 100,
        purple: t.purpleCents / 100,
        red: t.redCents / 100,
        green: t.greenCents / 100,
        hold: t.holdCents / 100,
        spins: t.freeSpins,
      },
    });
    this.save({
      phase: 'idle',
      pending: null,
      byBet: { ...this.saved.byBet, [r.bet]: r.after },
      completed: [r.id, ...this.saved.completed.slice(0, 127)],
    });
  }

  async finish(): Promise<void> {
    return locked(async () => {
      this.assertCurrent();
      const r = this.pending;
      if (!r) return;
      if (r.events[r.cursor].kind !== 'total') throw new Error('NOVA round incomplete');
      if (r.demo) return this.saveDemo(null);
      if (this.saved.phase !== 'settling') this.save({ phase: 'settling' });
      await this.settle();
    });
  }
}
