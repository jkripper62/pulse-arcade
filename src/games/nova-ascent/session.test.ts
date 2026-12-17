import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDemoWalletProvider } from '../../core/wallet';
import { SiamSession } from '../siam-bass/session';
import {
  computeRocketPopProbability,
  createRocketMulberry32,
  PerceivedGrowthRocketStore,
  TripleRocketOutcomeProvider,
  type RocketBuyPassTier,
} from '../triple-rocket/math';
import { NOVA_CRYSTAL_CHANCE, NovaSession } from './session';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('NOVA ASCENT · outcome and save compatibility', () => {
  it('rehearses four real lines without touching the paid stream, saved progress or wallet', async () => {
    const wallet = new LocalDemoWalletProvider();
    const rng = vi.fn(createRocketMulberry32(1415));
    const session = new NovaSession(wallet, rng);
    const before = await wallet.getBalance();
    const sample = session.comboPreview(10);
    expect(sample.winLines.map((line) => line.payout)).toEqual([2, 3.6, 3.6, 11.2]);
    expect(sample.baseWin).toBe(20.4);
    expect(await wallet.getBalance()).toBe(before);
    expect(rng).not.toHaveBeenCalled();
    expect(localStorage.getItem('pulse_nova_ascent_growth_v1')).toBeNull();
    expect((await session.start(10)).grid).toEqual(sample.grid);
  });
  it('launches only Nova on the same 1.0749% crystal roll and charges once across retries', async () => {
    const wallet = new LocalDemoWalletProvider();
    const nova = new NovaSession(wallet, createRocketMulberry32(68));
    const siam = new SiamSession(wallet, createRocketMulberry32(68));
    const legacy = new TripleRocketOutcomeProvider(createRocketMulberry32(68)).spinBase(
      10,
      new PerceivedGrowthRocketStore({ persist: false }),
    );
    expect(await siam.start(10)).toEqual(legacy);
    expect(legacy.holdAndWinInit).toBeUndefined();

    const before = await wallet.getBalance();
    const preview = await nova.start(10, { cue: 'STAGE_3_ALL' });
    expect(preview.rocketsSnapshot.red.stage).toBe(3);
    expect(nova.growth.getRocketsForBet(10).red.streak).toBe(0);
    const request = { idempotencyKey: 'nova-retry' };
    const launch = nova.start(10, request);
    expect(nova.start(10, request)).toBe(launch);
    const round = await launch;
    expect(round.grid).toEqual(legacy.grid);
    expect(round.baseWin).toBe(legacy.baseWin);
    expect(round.triggeredRockets).toEqual(['red']);
    expect(round.holdAndWinInit).toBeDefined();
    expect(await nova.start(10, request)).toBe(round);
    expect(nova.growth.getRocketsForBet(10).red.totalPops).toBe(1);
    expect(nova.growth.getRocketsForBet(5).red.totalPops).toBe(0);
    expect(await wallet.getBalance()).toBe(before - 10);
  });

  it('preserves the late ramp and guarantees crystal 137 independently of visual charge', () => {
    expect(computeRocketPopProbability(0)).toBe(0.00534);
    expect(computeRocketPopProbability(98, NOVA_CRYSTAL_CHANCE)).toBe(0.016);
    expect(computeRocketPopProbability(99, NOVA_CRYSTAL_CHANCE)).toBeGreaterThan(NOVA_CRYSTAL_CHANCE);
    const store = new NovaSession(new LocalDemoWalletProvider()).growth;
    const collect = () => store.processLandedRockets(10, [['ROCKET_PURPLE']], () => 0.99999);
    for (let i = 0; i < 136; i++) collect();
    expect(store.getRocketsForBet(10).purple.streak).toBe(136);
    expect(collect().triggeredRockets).toEqual(['purple']);
    expect(store.getRocketsForBet(10).purple.streak).toBe(0);
  });

  it.each<[string, number, RocketBuyPassTier | undefined, number]>([
    ['line win and two crystals', 6, undefined, 10],
    ['three wheels without a red crystal', 42003, undefined, 10],
    ['single launch', 19, 'SINGLE_ROCKET', 800],
    ['triple launch', 23, 'TRIPLE_POP', 2000],
  ])(
    'matches Triple Rocket and attributes the full settlement to Nova for %s',
    async (_, seed, buy, cost) => {
      const wallet = new LocalDemoWalletProvider();
      const nova = new NovaSession(wallet, createRocketMulberry32(seed));
      const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(seed));
      const store = new PerceivedGrowthRocketStore({ persist: false });
      const round = buy ? engine.buyPass(10, buy, store) : engine.spinBase(10, store);
      expect(await nova.start(10, { buy })).toEqual(round);
      if (seed === 42003) {
        expect(round.triggeredRockets).toContain('red');
        expect(round.grid.flat()).not.toContain('ROCKET_RED');
      }
      let h = round.holdAndWinInit;
      while (h && (h.active || h.pendingWheelSpins)) {
        if (h.pendingWheelSpins) {
          const wheel = engine.spinWheel(h);
          expect((await nova.wheel()).result).toEqual(wheel);
          h = wheel.state;
        } else {
          const step = engine.stepHoldRespin(h);
          expect((await nova.respin()).step).toEqual(step);
          h = step.state;
        }
      }
      const total = round.baseWin + 10 * (h?.totalBonusMult ?? 0);
      expect(nova.hold).toBeNull();
      expect(await wallet.getBalance()).toBeCloseTo(10000 - cost + total, 2);
      expect(await wallet.getHistory()).toEqual([
        expect.objectContaining({
          id: round.roundId,
          gameId: 'nova-ascent',
          bet: cost,
          totalWin: expect.closeTo(total, 2),
        }),
      ]);
    },
  );

  it('restores two independently advancing bonuses and growth stores on one wallet', async () => {
    const wallet = new LocalDemoWalletProvider();
    const siam = new SiamSession(wallet, createRocketMulberry32(1));
    const nova = new NovaSession(wallet, createRocketMulberry32(6));
    const a = await siam.start(10);
    const b = await nova.start(10);
    expect(a.rocketsSnapshot).not.toEqual(b.rocketsSnapshot);
    const request = { buy: 'TRIPLE_POP', idempotencyKey: 'shared-key' } as const;
    await siam.start(10, request);
    await nova.start(5, request);
    await nova.wheel();
    const restored = new NovaSession(wallet, createRocketMulberry32(2));
    expect(restored.hold).toEqual(nova.hold);
    expect(restored.hold?.pendingWheelSpins).toBe(1);
    expect(restored.growth.getRocketsForBet(10)).toEqual(b.rocketsSnapshot);
    while (restored.hold) {
      if (restored.hold.pendingWheelSpins) await restored.wheel();
      else await restored.respin();
    }
    const other = new SiamSession(wallet);
    expect(other.hold).toEqual(siam.hold);
    expect(other.hold?.pendingWheelSpins).toBe(2);
    expect(other.growth.getRocketsForBet(10)).toEqual(a.rocketsSnapshot);
    expect(new NovaSession(wallet).hold).toBeNull();
  });

  it('keeps the 13 → 14 → 15 Director reveal out of the paid stream and other saved rounds', async () => {
    const wallet = new LocalDemoWalletProvider();
    const siam = new SiamSession(wallet, createRocketMulberry32(4));
    await siam.start(10, { buy: 'TRIPLE_POP' });
    const before = wallet.getSnapshot();
    const nova = new NovaSession(wallet, createRocketMulberry32(6));
    await nova.start(10, { cue: 'GRAND_15_OF_15' });
    expect(nova.hold?.lockedCount).toBe(13);
    expect(new NovaSession(wallet).hold).toBeNull();
    while (nova.hold?.pendingWheelSpins) await nova.wheel();
    expect((await nova.respin()).step.state.lockedCount).toBe(14);
    expect((await nova.respin()).step.grandHit).toBe(true);
    expect(wallet.getSnapshot()).toEqual(before);
    expect(new SiamSession(wallet).hold).toEqual(siam.hold);
    const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(6));
    expect(await nova.start(10)).toEqual(
      engine.spinBase(10, new PerceivedGrowthRocketStore({ persist: false })),
    );
    expect(nova.demo).toBe(false);
  });
});
