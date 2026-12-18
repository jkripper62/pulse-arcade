import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InsufficientFundsError, LocalDemoWalletProvider } from '../../core/wallet';
import { FusionSession, fusionKey } from './fusionSession';
import { growthKey } from './session';
import { initialVault, type TriadVault } from './triad';
import { TriadSession, triadKey } from './triadSession';

function storage() {
  const rows = new Map<string, string>();
  return {
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => rows.set(key, value),
    removeItem: (key: string) => rows.delete(key),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('sessionStorage', storage());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const noDraw = () => {
  throw new Error('Recovery must not draw a new outcome');
};
const lines = () => 0.3; // Five reels of A, no crystals.
const buy = { buy: 'TRIPLE_POP', idempotencyKey: 'buy' } as const;

function open(wallet: LocalDemoWalletProvider, rng: () => number = noDraw) {
  return new FusionSession(wallet, new TriadSession(wallet, noDraw), rng);
}

async function complete(session: FusionSession) {
  let r = session.pending!;
  while (r.cursor < r.frames.length - 1) r = await session.advance(r);
  await session.finish(r);
  return r;
}

function v1() {
  localStorage.setItem(
    growthKey,
    JSON.stringify({
      version: 1,
      rocketsByBet: {
        '10': { purple: { streak: 26 }, red: { streak: 136 }, green: { streak: 13 } },
        '5': { purple: { streak: 5 }, red: { streak: 2 }, green: { streak: 1 } },
      },
    }),
  );
}

function v2(vault: TriadVault) {
  localStorage.setItem(
    triadKey,
    JSON.stringify({
      revision: 1,
      byBet: { 10: vault, 5: initialVault([1, 2, 3]) },
      pending: null,
      phase: 'idle',
      completed: [],
    }),
  );
}

describe('Fusion migration', () => {
  it('keeps every V1 crystal by bet without synthesizing V2 rewards at 12', async () => {
    v1();
    const original = localStorage.getItem(growthKey);
    const wallet = new LocalDemoWalletProvider();
    const s = open(wallet, lines);
    expect(s.legacy(10)).toBe(false);
    expect(s.vault(10).counts).toEqual([26, 136, 13]);
    const first = await s.start(10);
    expect(first.cost).toBe(10);
    await complete(s);
    const restored = open(wallet);
    expect(restored.vault(10).counts).toEqual([26, 136, 13]);
    expect(restored.vault(5).counts).toEqual([5, 2, 1]);
    expect(localStorage.getItem(growthKey)).toBe(original);
    expect(localStorage.getItem(triadKey)).toBeNull();
  });

  it('prefers V2 counts and reserve over stale V1 and consumes one PRISM per paid line win', async () => {
    v1();
    const purple = [
      { id: 'first', mult: 8 },
      { id: 'second', mult: 3 },
    ];
    v2({ ...initialVault([0, 7, 8]), reserve: [31, 0, 0], badges: [true, false, false], purple });
    const original = localStorage.getItem(triadKey);
    const wallet = new LocalDemoWalletProvider();
    const s = open(wallet, lines);
    expect(s.vault(10)).toEqual({ counts: [31, 7, 8], purple });
    expect(s.legacy(10)).toBe(false);
    const other = await s.start(5);
    expect(other.mult).toBe(1);
    await complete(s);
    expect(s.vault(5).counts).toEqual([1, 2, 3]);
    for (const mult of [8, 3, 1]) {
      const current = open(wallet, lines);
      const r = await current.start(10);
      expect(r.mult).toBe(mult);
      expect(r.totalCents).toBeGreaterThan(0);
      await complete(current);
      const [entry] = await wallet.getHistory();
      expect(entry.nova?.purple).toBe(entry.totalWin - entry.nova!.base);
    }
    expect(open(wallet).vault(10)).toEqual({ counts: [31, 7, 8], purple: [] });
    expect(localStorage.getItem(triadKey)).toBe(original);
  });

  it('finishes the actual V2 free claim before transferring surplus, including over 12', async () => {
    const reserve = [14, 27, 3];
    v2({ ...initialVault([12, 0, 0]), reserve, badges: [false, true, true] });
    const wallet = new LocalDemoWalletProvider();
    const old = new TriadSession(wallet, () => 0);
    const s = new FusionSession(wallet, old, noDraw);
    expect(s.legacy(10)).toBe(true);
    await expect(s.start(10, buy)).rejects.toThrow();
    const claim = await old.start(10, { claim: true }, true);
    expect(claim.cost).toBe(0);
    expect(claim.before.reserve).toEqual(reserve);
    await expect(open(wallet).start(5)).rejects.toThrow();
    const restored = new TriadSession(wallet, noDraw);
    expect(await restored.recover()).toEqual(claim);
    await restored.next();
    await restored.finish();
    expect(await wallet.getBalance()).toBe(10000);
    expect(await wallet.getHistory()).toHaveLength(1);
    expect(restored.hasClaim(10)).toBe(false);
    const fresh = open(wallet, lines);
    expect(fresh.legacy(10)).toBe(false);
    expect(fresh.vault(10)).toEqual({ counts: reserve, purple: claim.after.purple });
    const paid = await fresh.start(10);
    expect(paid.mult).toBe(2);
    await complete(fresh);
    expect(open(wallet).vault(10)).toEqual({ counts: reserve, purple: [] });
  });

  it('rejects a stale V2 source before migrating a bet in another tab', async () => {
    v2(initialVault([2, 3, 4]));
    const wallet = new LocalDemoWalletProvider();
    const stale = open(wallet, lines);
    const updated = new TriadSession(wallet, lines);
    await updated.start(10);
    await updated.next();
    await updated.finish();
    const balance = await wallet.getBalance();
    await expect(stale.start(10)).rejects.toThrow('another tab');
    expect(localStorage.getItem(fusionKey)).toBeNull();
    expect(await wallet.getBalance()).toBe(balance);
  });
  it.each([{ active: true }, { pendingWheelSpins: 1 }])('defers to a pending Classic %o', async (hold) => {
    localStorage.setItem('pulse_nova_ascent_hold_v1', JSON.stringify({ hold }));
    const wallet = new LocalDemoWalletProvider();
    await expect(open(wallet).start(10)).rejects.toThrow('Hold & Win');
    expect(await wallet.getBalance()).toBe(10000);
    expect(localStorage.getItem(fusionKey)).toBeNull();
  });
});

describe('Fusion wallet and recovery', () => {
  it.each(['debit', 'credit', 'recordSpin'] as const)(
    'recovers a persisted %s once without replaying the result',
    async (method) => {
      const wallet = new LocalDemoWalletProvider();
      const s = open(wallet, lines);
      if (method === 'recordSpin') {
        const record = wallet.recordSpin.bind(wallet);
        vi.spyOn(wallet, 'recordSpin').mockImplementationOnce(async (entry) => {
          await record(entry);
          throw new Error('interrupted');
        });
      } else {
        const payment = wallet[method].bind(wallet);
        vi.spyOn(wallet, method).mockImplementationOnce(async (...args) => {
          await payment(args[0], args[1]);
          throw new Error('interrupted');
        });
      }
      if (method === 'debit') await expect(s.start(10, buy)).rejects.toThrow('interrupted');
      else {
        await s.start(10, buy);
        await expect(complete(s)).rejects.toThrow('interrupted');
      }
      const original = s.pending!;
      const restored = new LocalDemoWalletProvider();
      const t = open(restored);
      const r = await t.recover();
      if (method === 'debit') {
        expect(r).toEqual(original);
        await complete(t);
      } else expect(r).toBeNull();
      await expect(t.start(10, buy)).rejects.toThrow('settled');
      expect(await restored.getBalance()).toBe(8000 + original.totalCents / 100);
      expect(await restored.getHistory()).toEqual([
        expect.objectContaining({
          id: original.id,
          bet: 2000,
          totalWin: original.totalCents / 100,
          nova: expect.objectContaining({
            boards: original.frames.at(-1)!.map((board) => board.totalCents / 100),
          }),
        }),
      ]);
      expect(open(restored).pending).toBeNull();
    },
  );

  it('rejects stale tabs and double taps, then restores the last revealed board across a reload', async () => {
    v1();
    const wallet = new LocalDemoWalletProvider();
    const s = open(wallet, lines);
    const other = open(wallet);
    const [initial, duplicate] = await Promise.all([s.start(10, buy), s.start(10, buy)]);
    expect(duplicate).toBe(initial);
    expect(await wallet.getBalance()).toBe(8000);
    await expect(other.start(10, buy)).rejects.toThrow('another tab');
    const copy = await other.recover();
    expect(copy).toEqual(initial);
    await expect(s.finish(initial)).rejects.toThrow('Incomplete');
    const shown = await s.advance(initial);
    expect(shown.cursor).toBe(0);
    await expect(other.advance(copy!)).rejects.toThrow('another tab');
    const taps = await Promise.allSettled([s.advance(shown), s.advance(shown)]);
    expect(taps.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
    const restored = open(wallet);
    const round = await restored.recover();
    expect(round?.cursor).toBe(1);
    expect(round?.frames).toEqual(initial.frames);
    const done = await complete(restored);
    await restored.finish(done);
    expect(await wallet.getBalance()).toBe(8000 + initial.totalCents / 100);
    expect(await wallet.getHistory()).toHaveLength(1);
    expect(restored.vault(10).counts).toEqual([26, 136, 13]);
  });

  it('charges only 80× for one power and leaves the old PRISM untouched', async () => {
    const purple = [{ id: 'saved', mult: 8 }];
    v2({ ...initialVault([1, 2, 3]), purple });
    const wallet = new LocalDemoWalletProvider({ initialBalance: 800 });
    const session = open(wallet, lines);
    await expect(session.start(10, buy)).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(localStorage.getItem(fusionKey)).toBeNull();
    const r = await session.start(10, { buy: 'SINGLE_ROCKET' });
    expect(r.active).toHaveLength(1);
    expect(r.cost).toBe(800);
    expect(await wallet.getBalance()).toBe(0);
    await complete(session);
    expect(await wallet.getBalance()).toBe(r.totalCents / 100);
    expect(open(wallet).vault(10)).toEqual({ counts: [1, 2, 3], purple });
  });

  it('keeps Director results in session storage only, including mid-board reload', async () => {
    v1();
    const original = localStorage.getItem(growthKey);
    const wallet = new LocalDemoWalletProvider();
    const s = open(wallet);
    const demo = await s.start(10, {
      fixture: { active: ['purple', 'red', 'green'], boards: 3, grand: true },
    });
    expect(demo.cost).toBe(0);
    expect(demo.demo).toBe(true);
    const board = await s.advance(demo);
    const restored = open(wallet);
    expect(await restored.recover()).toEqual(board);
    const reveal = await complete(restored);
    expect(reveal.frames.at(-1)?.every((b) => b.grand)).toBe(true);
    expect(localStorage.getItem(fusionKey)).toBeNull();
    expect(localStorage.getItem(triadKey)).toBeNull();
    expect(localStorage.getItem(growthKey)).toBe(original);
    expect(await wallet.getBalance()).toBe(10000);
    expect(await wallet.getHistory()).toEqual([]);
    expect(open(wallet).pending).toBeNull();
  });
});
