import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { LocalDemoWalletProvider } from '../../core/wallet';
import { createRocketMulberry32, type RocketGrid } from '../triple-rocket/math';
import { growthKey } from './session';
import { TriadSession, triadKey } from './triadSession';
import { triadDefaults } from './triad';

function store() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, v: string) => values.set(key, v),
    removeItem: (key: string) => values.delete(key),
  };
}
beforeEach(() => {
  vi.stubGlobal('localStorage', store());
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('sessionStorage', store());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function legacy(purple: number, red: number, green: number) {
  const saved = JSON.stringify({
    version: 1,
    rocketsByBet: {
      '10': { purple: { streak: purple, totalPops: 6 }, red: { streak: red }, green: { streak: green } },
      '5': { purple: { streak: 3 }, red: { streak: 2 }, green: { streak: 1 } },
    },
  });
  localStorage.setItem(growthKey, saved);
  return saved;
}
async function complete(s: TriadSession) {
  while (s.pending) {
    const e = s.pending.events[s.pending.cursor];
    if (e.kind === 'total') return s.finish();
    if (e.kind === 'board') await s.open(e.coins.map((_, index) => index));
    await s.next();
  }
}

describe('NOVA three-reward preview · recovery and settlement', () => {
  it('migrates once across tabs, preserves all 26 old crystals, rejects stale progress', async () => {
    const original = legacy(26, 8, 3);
    const wallet = new LocalDemoWalletProvider();
    const owner = new TriadSession(wallet, createRocketMulberry32(12));
    const other = new TriadSession(wallet, createRocketMulberry32(13));
    expect(owner.hasClaim(10)).toBe(true);
    expect(owner.hasClaim(5)).toBe(false);
    await expect(owner.start(10)).rejects.toThrow();
    const first = await owner.start(10, { claim: true });
    expect(first.cost).toBe(0);
    expect(first.after).toMatchObject({
      counts: [0, 8, 3],
      badges: [true, false, false],
      reserve: [14, 0, 0],
    });
    expect(first.after.purple).toHaveLength(1);
    await expect(other.start(10, { claim: true })).rejects.toThrow('another tab');
    await expect(other.recover()).resolves.toEqual(first);
    await owner.next();
    await expect(other.next()).rejects.toThrow('another tab');
    await owner.finish();
    const recovered = new TriadSession(wallet);
    expect(recovered.vault(10)).toEqual(first.after);
    expect(recovered.vault(5).counts).toEqual([3, 2, 1]);
    expect(recovered.hasClaim(10)).toBe(false);
    expect(localStorage.getItem(growthKey)).toBe(original);
    expect(await wallet.getBalance()).toBe(10000);
    await recovered.start(5);
    await complete(recovered);
    expect(recovered.vault(10).purple).toEqual(first.after.purple);
  });

  it('keeps a rollover claim separate and accounts for the maximum v1 carry', async () => {
    const original = legacy(136, 136, 136);
    const s = new TriadSession(new LocalDemoWalletProvider(), createRocketMulberry32(101));
    const r = await s.start(10, { claim: true });
    expect(r.before.reserve).toEqual([124, 124, 124]);
    expect(r.totals).toMatchObject({ purple: 1, red: 1, green: 1 });
    expect(r.after.counts).toEqual([12, 12, 12]);
    expect(r.after.reserve.every((n) => n >= 112)).toBe(true);
    await complete(s);
    expect(s.hasClaim(10)).toBe(true);
    const again = await s.start(10, { claim: true });
    expect(again.before).toEqual(r.after);
    expect(localStorage.getItem(growthKey)).toBe(original);
  });

  it.each([2, 25])('saves a zero-win ×%i at the original stake and consumes it once after reload', async (mult) => {
    legacy(12, 0, 0);
    const params = { ...triadDefaults };
    for (let n = 2; n <= 25; n++) params['prism' + n] = Number(n === mult);
    const wallet = new LocalDemoWalletProvider();
    const session = new TriadSession(wallet, createRocketMulberry32(1), params);
    const free = await session.start(10, { claim: true });
    expect(free.totals.totalCents).toBe(0);
    expect(free.after.purple[0].mult).toBe(mult);
    await complete(session);
    const other = new TriadSession(wallet, createRocketMulberry32(66));
    const lower = await other.start(5);
    expect(lower.totals.baseCents).toBeGreaterThan(0);
    expect(lower.totals.purpleCents).toBe(0);
    await complete(other);
    for (const n of [mult, 1]) {
      const fresh = new TriadSession(wallet, createRocketMulberry32(66));
      const r = await fresh.start(10);
      expect(r.totals.baseCents).toBe(2240);
      expect(r.totals.totalCents).toBe(2240 * n);
      expect(r.after.purple).toHaveLength(0);
      await complete(fresh);
    }
  });

  it('keeps a pending version-one Hold in charge until completion', async () => {
    const original = legacy(15, 2, 1);
    localStorage.setItem('pulse_nova_ascent_hold_v1', JSON.stringify({ hold: { pendingWheelSpins: 1 } }));
    const s = new TriadSession(new LocalDemoWalletProvider());
    await expect(s.start(10, { claim: true })).rejects.toThrow('Hold');
    expect(localStorage.getItem(growthKey)).toBe(original);
    expect(localStorage.getItem(triadKey)).toBeNull();
  });

  it('recovers before/after each coin flip, prevents duplicate taps and early board advancement', async () => {
    legacy(0, 12, 0);
    const params = { ...triadDefaults, boards1: 0, boards2: 0, boards3: 1 };
    const wallet = new LocalDemoWalletProvider();
    let session = new TriadSession(wallet, createRocketMulberry32(99), params);
    const r = await session.start(10, { claim: true });
    expect(r.events.filter((e) => e.kind === 'board')).toHaveLength(3);
    expect(r.events.filter((e) => e.kind === 'wheel')).toHaveLength(1);
    await session.next();
    for (let b = 0; b < 3; b++) {
      expect(session.pending?.opened).toEqual([]);
      await expect(session.open([9])).rejects.toThrow();
      await expect(session.next()).rejects.toThrow();
      await Promise.all([session.open([7]), session.open([7, 4]), session.open([4])]);
      session = new TriadSession(wallet);
      const recovered = await session.recover();
      expect(recovered?.opened).toEqual([7, 4]);
      expect(recovered?.events).toEqual(r.events);
      await session.open([0, 1, 2, 3, 4, 5, 6, 7, 8]);
      session = new TriadSession(wallet);
      expect(session.pending?.opened).toHaveLength(9);
      await session.next();
    }
    await Promise.all([session.finish(), session.finish()]);
    expect(await wallet.getBalance()).toBeCloseTo(10000 + r.totals.redCents / 100, 2);
    expect(await wallet.getHistory()).toEqual([
      expect.objectContaining({
        id: r.id,
        bet: 0,
        nova: expect.objectContaining({ red: r.totals.redCents / 100 }),
      }),
    ]);
  });

  it('reloads with one free spin left and never debits the wallet for the series', async () => {
    legacy(11, 11, 12);
    const wallet = new LocalDemoWalletProvider();
    const debit = vi.spyOn(wallet, 'debit');
    const credit = vi.spyOn(wallet, 'credit');
    let s = new TriadSession(wallet, createRocketMulberry32(13));
    const r = await s.start(10, { claim: true });
    const pos = r.events.findIndex((e) => e.kind === 'spin' && e.free === e.count);
    expect(pos).toBeGreaterThan(0);
    for (let i = 0; i < pos; i++) await s.next();
    s = new TriadSession(wallet, () => {
      throw new Error('Unexpected RNG');
    });
    const restored = await s.recover();
    expect(restored?.events[pos]).toEqual(r.events[pos]);
    expect(restored?.cursor).toBe(pos);
    await complete(s);
    expect(debit).not.toHaveBeenCalled();
    expect(credit).toHaveBeenCalledTimes(1);
    expect(await wallet.getBalance()).toBeCloseTo(10000 + r.totals.totalCents / 100, 2);
    expect((await wallet.getHistory())[0]).toMatchObject({
      triggeredFreeSpins: true,
      nova: { spins: r.totals.freeSpins },
    });
  });

  it.each(['debit', 'credit'] as const)(
    'replays an interrupted %s using a persistent wallet receipt',
    async (method) => {
      const wallet = new LocalDemoWalletProvider();
      const op = wallet[method].bind(wallet);
      vi.spyOn(wallet, method).mockImplementationOnce(async (...args) => {
        await op(args[0], args[1]);
        throw new Error('Simulated interruption');
      });
      const s = new TriadSession(wallet, createRocketMulberry32(66));
      const key = { idempotencyKey: 'same-paid-spin' };
      if (method === 'debit') await expect(s.start(10, key)).rejects.toThrow('interruption');
      else {
        const r = await s.start(10, key);
        expect(r.totals.totalCents).toBe(2240);
        await s.next();
        await expect(s.finish()).rejects.toThrow('interruption');
      }
      const restored = new LocalDemoWalletProvider();
      const t = new TriadSession(restored);
      await t.recover();
      await complete(t);
      await t.finish();
      await expect(t.start(10, key)).rejects.toThrow('settled');
      expect(await restored.getBalance()).toBe(10012.4);
      expect((await restored.getHistory()).map((r) => r.id)).toEqual(['triad-same-paid-spin']);
      expect(new TriadSession(restored).pending).toBeNull();
    },
  );

  it('deduplicates a paid spin, rejects a second event advance and never advances on insufficient funds', async () => {
    const wallet = new LocalDemoWalletProvider({ initialBalance: 10 });
    const s = new TriadSession(wallet, createRocketMulberry32(66));
    await expect(s.start(20)).rejects.toThrow('Insufficient');
    expect(localStorage.getItem(triadKey)).toBeNull();
    const spin = () => s.start(10, { idempotencyKey: 'double' });
    const [a, b] = await Promise.all([spin(), spin()]);
    expect(a).toBe(b);
    expect(await wallet.getBalance()).toBe(0);
    const next = await Promise.allSettled([s.next(), s.next()]);
    expect(next.map((row) => row.status)).toEqual(['fulfilled', 'rejected']);
    await s.finish();
    expect(await wallet.getBalance()).toBe(22.4);
  });

  it('rehearsal can reload without mutating actual saves, RNG, credits or history', async () => {
    const old = legacy(26, 8, 3);
    const wallet = new LocalDemoWalletProvider();
    const rng = vi.fn(createRocketMulberry32(222));
    const s = new TriadSession(wallet, rng);
    const grid: RocketGrid = [
      ['K', 'K', 'K'],
      ['K', 'K', 'K'],
      ['K', 'K', 'K'],
      ['J', 'J', 'J'],
      ['Q', 'ROCKET_PURPLE', 'Q'],
    ];
    const r = await s.start(10, { fixture: { counts: [11, 0, 0], grids: [grid], mult: 8 } });
    expect(r.totals.totalCents).toBe(96000);
    expect(r.demo).toBe(true);
    await s.next();
    const after = new TriadSession(wallet, rng);
    expect(after.pending?.cursor).toBe(1);
    await complete(after);
    expect(rng).not.toHaveBeenCalled();
    expect(localStorage.getItem(triadKey)).toBeNull();
    expect(localStorage.getItem(growthKey)).toBe(old);
    expect(after.vault(10).counts).toEqual([12, 8, 3]);
    expect(await wallet.getBalance()).toBe(10000);
    expect(await wallet.getHistory()).toHaveLength(0);
  });
});
