import {
  BASE_HOLD_COIN_TABLE,
  ROCKET_ALL_SYMBOLS,
  ROCKET_BASE_WEIGHTS,
  ROCKET_PAYTABLE,
  type RocketBaseRules,
  type RocketColumnWeights,
  type RocketSymbolId,
} from '../triple-rocket/math';

// Reference profile from Galaxy Blast (71e58cb). Relative weights always use
// this profile, so applying a new version never compounds prior adjustments.
export const novaDefaults = {
  rankPct: 100,
  wildPct: 100,
  threePayPct: 100,
  crystalPct: 2.2,
  longPayPct: 100,
  bonusPct: 100,
};
export type NovaParams = typeof novaDefaults;

export const novaLimits = {
  rankPct: { min: 80, max: 115, step: 1 },
  wildPct: { min: 25, max: 250, step: 1 },
  threePayPct: { min: 65, max: 130, step: 1 },
  crystalPct: { min: 0.1, max: 6, step: 0.01 },
  longPayPct: { min: 85, max: 175, step: 1 },
  bonusPct: { min: 25, max: 175, step: 1 },
} satisfies Record<keyof NovaParams, { min: number; max: number; step: number }>;

const keys = Object.keys(novaLimits) as (keyof NovaParams)[];

export function validateNova(input: unknown): NovaParams {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== keys.length
  )
    throw new TypeError('Invalid NOVA ASCENT parameters');

  const params = { ...novaDefaults };
  for (const key of keys) {
    const value = (input as Record<string, unknown>)[key];
    const { min, max, step } = novaLimits[key];
    const scale = 1 / step;
    if (
      !Object.hasOwn(input, key) ||
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      Math.round(value * scale) / scale !== value
    )
      throw new RangeError(`Invalid NOVA ASCENT parameter: ${key}`);
    params[key] = value;
  }
  return params;
}

// Each strip keeps its original total of 180, including the wheel and crystals.
// The four premium symbols share the remaining weight in their original ratio.
function reel(index: number, params: NovaParams): RocketColumnWeights {
  const base = ROCKET_BASE_WEIGHTS[index];
  const baseWild = [4, 5, 5, 3, 2][index];
  const baseRanks = base.A + base.K + base.Q + base.J + base.WILD - baseWild;
  const wild = (baseWild * params.wildPct) / 100;
  const rank = (baseRanks * params.rankPct) / 400;
  const premium = base.DRUM + base.FROG + base.FAN + base.ENVELOPE;
  const scale = (premium + baseWild + baseRanks - wild - rank * 4) / premium;
  return {
    ...base,
    WILD: wild,
    A: rank,
    K: rank,
    Q: rank,
    J: rank,
    DRUM: base.DRUM * scale,
    FROG: base.FROG * scale,
    FAN: base.FAN * scale,
    ENVELOPE: base.ENVELOPE * scale,
  };
}

const rankThree: Partial<Record<RocketSymbolId, number>> = { A: 13, K: 12, Q: 10, J: 9 };

function novaPaytable({ threePayPct, longPayPct }: NovaParams) {
  const table = { ...ROCKET_PAYTABLE };
  for (const id of ROCKET_ALL_SYMBOLS) {
    const ref = ROCKET_PAYTABLE[id];
    const rank = rankThree[id];
    if (!ref[3]) continue;
    table[id] = {
      3: rank ? (rank * threePayPct) / 100 : ref[3],
      4: (ref[4] * longPayPct) / 100,
      5: (ref[5] * longPayPct) / 100,
    };
  }
  return table;
}

// Keep the v2 weighting formula intact for existing bonuses. Adjust only the
// split between large (4–15×) and small cash coins, retaining the total weight.
function novaCoinTable(bonusPct: number): RocketBaseRules['coinTable'] {
  const cash = BASE_HOLD_COIN_TABLE.filter((coin) => coin.kind === 'cash');
  const total = cash.reduce((sum, coin) => sum + coin.weight, 0);
  const adjusted = cash.reduce((sum, coin) => sum + coin.weight / coin.mult ** 1.7, 0);
  const weight = (coin: (typeof cash)[number]) => ((coin.weight / coin.mult ** 1.7) * total) / adjusted;
  const large = cash.filter((coin) => coin.mult >= 4).reduce((sum, coin) => sum + weight(coin), 0);
  const largeScale = bonusPct / 100;
  const smallScale = (total - large * largeScale) / (total - large);
  return {
    id: bonusPct === 100 ? 'nova-base-v2' : `nova-base-v2-${bonusPct}`,
    entries: BASE_HOLD_COIN_TABLE.map((coin) =>
      coin.kind === 'cash'
        ? { ...coin, weight: weight(coin) * (coin.mult >= 4 ? largeScale : smallScale) }
        : coin,
    ),
  };
}

// A saved round keeps its original distribution even after the next release.
export function resolveNovaCoinTable(id: string) {
  if (id === 'nova-base-v2') return novaCoinTable(100);
  const match = /^nova-base-v2-([1-9]\d{1,2})$/.exec(id);
  if (!match) return undefined;
  const pct = Number(match[1]);
  if (pct === 100 || pct < novaLimits.bonusPct.min || pct > novaLimits.bonusPct.max) return undefined;
  return novaCoinTable(pct);
}

export function createNovaRules(params: NovaParams): RocketBaseRules {
  return {
    baseTriggerProb: Math.round(params.crystalPct * 100) / 10_000,
    weights: [reel(0, params), reel(1, params), reel(2, params), reel(3, params), reel(4, params)],
    paytable: novaPaytable(params),
    coinTable: novaCoinTable(params.bonusPct),
    resolveCoinTable: resolveNovaCoinTable,
  };
}
