import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDemoWalletProvider } from '../../core/wallet';
import { SiamSession } from '../siam-bass/session';
import {
  BASE_HOLD_COIN_TABLE,
  BET_LEVELS,
  ROCKET_BASE_WEIGHTS,
  ROCKET_PAYTABLE,
  computeRocketPopProbability,
  createRocketMulberry32,
  evaluateRocketPaylines,
  PerceivedGrowthRocketStore,
  TripleRocketOutcomeProvider,
  type RocketBuyPassTier,
} from '../triple-rocket/math';
import { NOVA_CRYSTAL_CHANCE, NOVA_RULES } from './math';
import { NovaSession } from './session';

// These exact payouts and RNG seeds describe Galaxy Blast 71e58cb, even after
// a later calibration is approved. The build profile is tested in approved.test.ts.
vi.mock('./approved.json', async () => {
  const { novaDefaults } = await import('./tuning');
  return { default: { params: novaDefaults } };
});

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
    expect(sample.winLines.map((line) => line.payout)).toEqual([3.6, 5.2, 5.2, 11.2]);
    expect(sample.baseWin).toBe(25.2);
    expect(evaluateRocketPaylines(sample.grid, 10).map((line) => line.payout)).toEqual([2, 3.6, 3.6, 11.2]);
    expect(await wallet.getBalance()).toBe(before);
    expect(rng).not.toHaveBeenCalled();
    expect(localStorage.getItem('pulse_nova_ascent_growth_v1')).toBeNull();
    const paid = await session.start(10);
    const control = new TripleRocketOutcomeProvider(createRocketMulberry32(1415), NOVA_RULES);
    expect(paid.grid).toEqual(control.spinBase(10, new PerceivedGrowthRocketStore({ persist: false })).grid);
    expect(paid.baseWin).toBe(3.6);
  });

  it('keeps reel totals, feature weights, jackpot weights and other games unchanged', () => {
    expect(ROCKET_BASE_WEIGHTS.map((reel) => reel.WILD)).toEqual([1, 2, 2, 2, 1]);
    expect(NOVA_RULES.weights.map((reel) => reel.WILD)).toEqual([4, 5, 5, 3, 2]);
    NOVA_RULES.weights.forEach((reel, index) => {
      expect(Object.values(reel).reduce((a, b) => a + b)).toBe(180);
      const rank = [31.75, 31.5, 30.25, 33.25, 34.25][index];
      expect(reel).toEqual({
        ...ROCKET_BASE_WEIGHTS[index],
        WILD: reel.WILD,
        A: rank,
        K: rank,
        Q: rank,
        J: rank,
      });
    });
    const ranks = ['A', 'K', 'Q', 'J'] as const;
    expect(ranks.map((k) => ROCKET_PAYTABLE[k][3])).toEqual([9, 7, 6, 5]);
    expect(ranks.map((k) => NOVA_RULES.paytable[k][3])).toEqual([13, 12, 10, 9]);
    const entries = NOVA_RULES.coinTable.entries;
    expect(entries.filter((c) => c.kind !== 'cash')).toEqual(
      BASE_HOLD_COIN_TABLE.filter((c) => c.kind !== 'cash'),
    );
    expect(entries.filter((c) => c.kind === 'cash').reduce((sum, c) => sum + c.weight, 0)).toBeCloseTo(
      959,
      9,
    );
    expect(entries[0].weight).toBeCloseTo(232.099774, 5);
    expect(BASE_HOLD_COIN_TABLE[0].weight).toBe(45);
  });

  it.each(BET_LEVELS)('settles the four-line payout once at bet %i', async (bet) => {
    const wallet = new LocalDemoWalletProvider();
    const session = new NovaSession(wallet, createRocketMulberry32(66));
    const request = { idempotencyKey: 'repeat' };
    const result = await session.start(bet, request);
    expect(await session.start(bet, request)).toBe(result);
    expect(result.winLines).toHaveLength(4);
    expect(result.baseWin).toBeCloseTo(2.24 * bet, 2);
    expect(await wallet.getBalance()).toBeCloseTo(10000 + 1.24 * bet, 2);
    expect(await wallet.getHistory()).toEqual([expect.objectContaining({ bet, totalWin: result.baseWin })]);
  });

  it('launches only Nova on the same 1.6466% crystal roll and charges once across retries', async () => {
    const wallet = new LocalDemoWalletProvider();
    const nova = new NovaSession(wallet, createRocketMulberry32(223));
    const siam = new SiamSession(wallet, createRocketMulberry32(223));
    const legacy = new TripleRocketOutcomeProvider(createRocketMulberry32(223)).spinBase(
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
    expect(round.grid[2][2]).toBe('ROCKET_GREEN');
    expect(legacy.grid[2][2]).toBe('ROCKET_GREEN');
    expect(round.baseWin).toBe(legacy.baseWin);
    expect(round.triggeredRockets).toEqual(['green']);
    expect(round.holdAndWinInit?.totalBonusMult).toBe(11.5);
    expect(round.holdAndWinInit?.coinTableId).toBe(NOVA_RULES.coinTable.id);
    expect(await nova.start(10, request)).toBe(round);
    expect(nova.growth.getRocketsForBet(10).green.totalPops).toBe(1);
    expect(nova.growth.getRocketsForBet(5).green.totalPops).toBe(0);
    expect(await wallet.getBalance()).toBe(before - 10);
  });

  it('preserves the late ramp and guarantees crystal 137 independently of visual charge', () => {
    expect(computeRocketPopProbability(0)).toBe(0.00534);
    expect(computeRocketPopProbability(98, NOVA_CRYSTAL_CHANCE)).toBe(0.022);
    expect(computeRocketPopProbability(99, NOVA_CRYSTAL_CHANCE)).toBeGreaterThan(NOVA_CRYSTAL_CHANCE);
    const store = new NovaSession(new LocalDemoWalletProvider()).growth;
    const collect = () => store.processLandedRockets(10, [['ROCKET_PURPLE']], () => 0.99999);
    for (let i = 0; i < 136; i++) collect();
    expect(store.getRocketsForBet(10).purple.streak).toBe(136);
    expect(collect().triggeredRockets).toEqual(['purple']);
    expect(store.getRocketsForBet(10).purple.streak).toBe(0);
  });

  it.each([
    { version: 'previous', rules: undefined, base: 3.6, bonus: 530 },
    { version: 'current', rules: NOVA_RULES, base: 9.2, bonus: 275 },
  ])(
    'finishes a saved $version bonus with its original coin odds and no extra debit',
    async ({ rules, base, bonus }) => {
      const provider = new TripleRocketOutcomeProvider(createRocketMulberry32(42003), rules);
      const { holdAndWinInit: hold, baseWin } = provider.spinBase(
        10,
        new PerceivedGrowthRocketStore({
          persist: false,
          baseTriggerProb: rules?.baseTriggerProb ?? 0.016,
        }),
      );
      expect(baseWin).toBe(base);
      const key = 'pulse_nova_ascent_hold_v1';
      localStorage.setItem(key, JSON.stringify({ cost: 10, base, hold }));
      const wallet = new LocalDemoWalletProvider({ initialBalance: 9990 + base });
      const rng = createRocketMulberry32(99);
      await new NovaSession(wallet, rng).wheel();
      const restored = new NovaSession(wallet, rng);
      expect(restored.hold?.coinTableId).toBe(rules?.coinTable.id);
      while (restored.hold) await restored.respin();
      expect(await wallet.getBalance()).toBeCloseTo(9990 + base + bonus, 2);
      expect(await wallet.getHistory()).toEqual([expect.objectContaining({ totalWin: base + bonus })]);
      expect(localStorage.getItem(key)).toBeNull();
    },
  );

  it.each<[string, number, RocketBuyPassTier | undefined, number]>([
    ['line win and two crystals', 6, undefined, 10],
    ['three wheels without a red crystal', 42003, undefined, 10],
    ['single launch', 19, 'SINGLE_ROCKET', 800],
    ['triple launch', 23, 'TRIPLE_POP', 2000],
  ])(
    'uses the Nova base rules and original Buy Pass, settling the full round for %s',
    async (_, seed, buy, cost) => {
      const wallet = new LocalDemoWalletProvider();
      const nova = new NovaSession(wallet, createRocketMulberry32(seed));
      const engine = new TripleRocketOutcomeProvider(
        createRocketMulberry32(seed),
        buy ? undefined : NOVA_RULES,
      );
      const store = new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb: NOVA_CRYSTAL_CHANCE });
      const round = buy ? engine.buyPass(10, buy, store) : engine.spinBase(10, store);
      expect(await nova.start(10, { buy })).toEqual(round);
      if (seed === 42003) {
        expect(round.baseWin).toBe(9.2);
        expect(round.holdAndWinInit?.totalBonusMult).toBe(10.5);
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
    // Either forced landing can still draw a wheel. Resolve it as the game does
    // before requesting another respin or leaving the Director round.
    while (nova.hold?.pendingWheelSpins) await nova.wheel();
    expect((await nova.respin()).step.grandHit).toBe(true);
    while (nova.hold?.pendingWheelSpins) await nova.wheel();
    expect(nova.hold).toBeNull();
    expect(wallet.getSnapshot()).toEqual(before);
    expect(new SiamSession(wallet).hold).toEqual(siam.hold);
    const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(6), NOVA_RULES);
    expect(await nova.start(10)).toEqual(
      engine.spinBase(
        10,
        new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb: NOVA_CRYSTAL_CHANCE }),
      ),
    );
    expect(nova.demo).toBe(false);
  });
});
