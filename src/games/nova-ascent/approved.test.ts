import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCatalogEntry } from '../../core/catalog';
import { LocalDemoWalletProvider } from '../../core/wallet';
import {
  BET_LEVELS,
  createHoldAndWinSession,
  createInitialRocketsRecord,
  createRocketMulberry32,
  PerceivedGrowthRocketStore,
  TripleRocketOutcomeProvider,
} from '../triple-rocket/math';
import approved from './approved.json';
import { Rules } from './controls';
import { NOVA_RULES, createNovaRules, novaDefaults } from './math';
import { NovaSession } from './session';

afterEach(() => vi.unstubAllGlobals());

describe('NOVA ASCENT · approved demo release', () => {
  it('keeps the approved Classic profile in legacy play and both Classic rules panels', async () => {
    const { params, sample, version } = approved;
    expect(Number.isSafeInteger(version) && version > 0).toBe(true);
    expect(Number.isSafeInteger(sample.spins) && sample.spins > 0).toBe(true);
    expect(BET_LEVELS).toContain(sample.bet);
    expect(sample.spinsPerEntry).toBeGreaterThanOrEqual(1);
    expect(sample.rtpPct).toBeGreaterThan(0);
    const rules = createNovaRules(params);
    expect(NOVA_RULES).toEqual(rules);
    const session = new NovaSession(new LocalDemoWalletProvider(), createRocketMulberry32(6));
    const store = new PerceivedGrowthRocketStore({ persist: false, baseTriggerProb: rules.baseTriggerProb });
    const engine = new TripleRocketOutcomeProvider(createRocketMulberry32(6), rules);
    expect(await session.start(10)).toEqual(engine.spinBase(10, store));
    const rtp = Math.round(sample.rtpPct) + '%';
    for (const th of [true, false]) {
      const html = renderToStaticMarkup(createElement(Rules, { th, growth: createInitialRocketsRecord() }));
      expect(html).toContain(params.crystalPct.toFixed(2) + '%');
      expect(html).toContain(sample.spins.toLocaleString('en-US'));
      expect(html).toContain(th ? `รอบละ ${sample.bet} เครดิต` : `with a bet of ${sample.bet}`);
      expect(html).toContain(rtp);
      const interval = Math.round(sample.spinsPerEntry);
      expect(html).toContain(th ? `1 ใน ${interval}` : `every ${interval}`);
    }
  });

  it('keeps Classic RTP out of the live Fusion listing and both Fusion rules panels', () => {
    const listing = getCatalogEntry('nova-ascent');
    expect(listing?.rtp).toBe('Demo');
    expect(listing?.features).toContain('ECHO · 4 respins');
    for (const th of [true, false]) {
      const html = renderToStaticMarkup(
        createElement(Rules, { th, growth: createInitialRocketsRecord(), fusion: { counts: [1, 5, 10] } }),
      );
      // Fusion simulation results are admin-only. The guide reports per-crystal odds, not RTP.
      expect(html).toContain(th ? 'เครดิตทดลอง' : 'demo credits');
      expect(html).not.toContain('RTP');
      expect(html).toContain(th ? 'MAX ไม่การันตีปล่อยยาน' : 'MAX does not guarantee a launch');
      expect(html).toContain(th ? '3% ต่อชิ้น' : '3% per matching crystal');
      expect(html).toContain('3.00%');
      expect(html).not.toContain(Math.round(approved.sample.rtpPct) + '%');
      expect(html).not.toContain(approved.sample.spins.toLocaleString('en-US'));
    }
  });

  it('loads revised crystal odds, line prizes and natural coins together on the next build', async () => {
    const params = { ...novaDefaults, crystalPct: 0.1, threePayPct: 120, bonusPct: 175 };
    vi.resetModules();
    vi.doMock('./approved.json', () => ({ default: { ...approved, params } }));
    vi.stubGlobal('localStorage', undefined);
    try {
      const { NovaSession: NextSession } = await import('./session');
      const wallet = new LocalDemoWalletProvider();
      const nova = new NextSession(wallet, createRocketMulberry32(223));
      expect(nova.comboPreview(10).baseWin).toBe(28);
      // The 1.6466% crystal roll launched with the original 2.20% profile.
      expect((await nova.start(10)).holdAndWinInit).toBeUndefined();
      const wheels = new NextSession(wallet, createRocketMulberry32(42003));
      expect((await wheels.start(10)).holdAndWinInit?.coinTableId).toBe('nova-base-v2-175');
      const buy = new NextSession(wallet, createRocketMulberry32(23));
      const purchased = await buy.start(10, { buy: 'TRIPLE_POP' });
      const original = new TripleRocketOutcomeProvider(createRocketMulberry32(23));
      expect(purchased).toEqual(
        original.buyPass(10, 'TRIPLE_POP', new PerceivedGrowthRocketStore({ persist: false })),
      );
    } finally {
      vi.doUnmock('./approved.json');
      vi.resetModules();
    }
  });

  it.each([100, 25, 175])(
    'resumes a saved bonus with its original %i%% large-coin weight',
    async (bonusPct) => {
      const original = createNovaRules({ ...novaDefaults, bonusPct });
      const hold = createHoldAndWinSession(['green'], 10, 'old-round', createRocketMulberry32(7), {
        coinTable: original.coinTable,
      });
      const key = 'pulse_nova_ascent_hold_v1';
      const saved = new Map([[key, JSON.stringify({ cost: 10, base: 0, hold })]]);
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => saved.get(k) ?? null,
        setItem: (k: string, value: string) => saved.set(k, value),
        removeItem: (k: string) => saved.delete(k),
      });
      const wallet = new LocalDemoWalletProvider({ initialBalance: 9990 });
      const session = new NovaSession(wallet, createRocketMulberry32(13));
      const reference = new TripleRocketOutcomeProvider(createRocketMulberry32(13), original);
      let state = hold;
      while (state.active) {
        const expected = reference.stepHoldRespin(state);
        expect((await session.respin()).step).toEqual(expected);
        state = expected.state;
      }
      expect(state.lockedCount).toBeGreaterThan(hold.lockedCount);
      expect(await wallet.getBalance()).toBeCloseTo(9990 + state.totalBonusMult * 10, 2);
      expect(saved.has(key)).toBe(false);
    },
  );
});
