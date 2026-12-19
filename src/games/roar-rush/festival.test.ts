import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDemoWalletProvider } from '../../core/wallet';
import { FusionSession, fusionKey, roarKey } from '../nova-ascent/fusionSession';
import { playFusion } from '../nova-ascent/fusion';
import { triadKey } from '../nova-ascent/triadSession';
import { createRocketMulberry32, ROCKET_IDS } from '../triple-rocket/math';
import { tumble } from './GoldSpin';
import { pose } from './motion';

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memory());
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('sessionStorage', memory());
});
afterEach(() => vi.unstubAllGlobals());

describe('ROAR RUSH · Fusion V3', () => {
  it('uses the identical random stream, paylines, per-bet vaults, entry, coin and board math', async () => {
    const wallet = new LocalDemoWalletProvider({ initialBalance: 1e7 });
    const session = new FusionSession(wallet, 'roar-rush', createRocketMulberry32(671));
    const random = createRocketMulberry32(671);
    const expectedVaults = new Map<number, ReturnType<typeof playFusion>['after']>();
    localStorage.setItem(triadKey, JSON.stringify({ pending: true }));
    localStorage.setItem(fusionKey, 'other game');
    for (let i = 0; i < 140; i++) {
      const bet = i % 2 ? 5 : 10;
      const buy = i % 29 === 0 ? 'TRIPLE_POP' : i % 37 === 0 ? 'SINGLE_ROCKET' : undefined;
      const before = expectedVaults.get(bet) ?? { counts: [0, 0, 0], purple: [] };
      const expected = playFusion(bet, before, random, buy);
      let r = await session.start(bet, { buy });
      expect(r).toMatchObject(expected);
      while (r.cursor < r.frames.length - 1) r = await session.advance(r);
      await session.finish(r);
      expectedVaults.set(bet, expected.after);
      expect(session.vault(bet)).toEqual(expected.after);
    }
    expect(localStorage.getItem(fusionKey)).toBe('other game');
    expect(localStorage.getItem(triadKey)).toBe('{"pending":true}');
  });
  it('recovers the exact snapshot and credits once after a reload', async () => {
    const first = new FusionSession(new LocalDemoWalletProvider(), 'roar-rush');
    const entry = await first.start(10, { buy: 'TRIPLE_POP', idempotencyKey: 'same' });
    const opened = await first.advance(entry);
    const wallet = new LocalDemoWalletProvider();
    const restored = new FusionSession(wallet, 'roar-rush', () => {
      throw Error('must not draw');
    });
    let round = (await restored.recover())!;
    expect(round).toEqual(opened);
    expect(await wallet.getBalance()).toBe(8000);
    while (round.cursor < round.frames.length - 1) round = await restored.advance(round);
    await Promise.all([restored.finish(round), restored.finish(round)]);
    expect(await wallet.getBalance()).toBeCloseTo(8000 + entry.totalCents / 100, 2);
    expect(await wallet.getHistory()).toMatchObject([{ gameId: 'roar-rush', bet: 2000 }]);
    await expect(restored.start(10, { buy: 'TRIPLE_POP', idempotencyKey: 'same' })).rejects.toThrow();
  });
  it('keeps the rehearsal separate from all paid balances and progress', async () => {
    const wallet = new LocalDemoWalletProvider();
    const session = new FusionSession(wallet, 'roar-rush');
    let r = await session.start(10, { fixture: { active: [...ROCKET_IDS], grand: true, boards: 3 } });
    while (r.cursor < r.frames.length - 1) r = await session.advance(r);
    expect(r.frames.at(-1)?.filter((b) => b.grand)).toHaveLength(3);
    await session.finish(r);
    expect(await wallet.getBalance()).toBe(10000);
    expect(localStorage.getItem(roarKey)).toBeNull();
    expect(await wallet.getHistory()).toHaveLength(0);
  });
  it('stages the empty sockets without consuming gameplay random numbers', () => {
    const random = vi.spyOn(Math, 'random');
    try {
      for (const fast of [false, true]) {
        for (const board of [0, 1, 2]) {
          const phases = new Set<number>();
          for (let cell = 0; cell < 15; cell++) {
            expect(tumble(cell, board, 2, 0, fast).size).toBe(0);
            const mid = tumble(cell, board, 2, 0.45, fast);
            phases.add(mid.face);
            expect(mid.size).toBe(1);
            expect(tumble(cell, board, 2, 1, fast).size).toBe(0);
          }
          expect(phases.size).toBeGreaterThan(5);
        }
      }
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });

  it('places the swinging paw on the coin or counter before recoiling', () => {
    for (const w of [320, 375, 390, 430, 510])
      for (const ratio of [0.1, 0.5, 0.9, 0.94]) {
        const target = { x: w * ratio, y: 1.42 * w };
        for (const first of [true, false]) {
          const p = pose({ x: 50, y: 20 }, target, w, 1, first);
          expect(p.x + p.side * 0.18 * p.size).toBeCloseTo(target.x);
          expect(p.y + 0.24 * p.size).toBeCloseTo(target.y);
          expect(p.reach).toBeCloseTo(1);
        }
      }
  });
});
