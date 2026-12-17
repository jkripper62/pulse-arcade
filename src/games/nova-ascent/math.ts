import {
  BASE_HOLD_COIN_TABLE,
  ROCKET_BASE_WEIGHTS,
  ROCKET_PAYTABLE,
  type RocketBaseRules,
  type RocketColumnWeights,
} from '../triple-rocket/math';

export const NOVA_CRYSTAL_CHANCE = 0.022;

// Move weight only within the four ranks and WILD. Rocket, wheel and premium
// symbol probabilities stay unchanged, including after the first wheel on a reel.
function reel(index: number, wild: number, rank: number): RocketColumnWeights {
  return { ...ROCKET_BASE_WEIGHTS[index], WILD: wild, A: rank, K: rank, Q: rank, J: rank };
}

// Redistribute the same total cash weight, leaving each jackpot weight intact.
function cashAdjustedCoins() {
  const cash = BASE_HOLD_COIN_TABLE.filter((coin) => coin.kind === 'cash');
  const total = cash.reduce((sum, coin) => sum + coin.weight, 0);
  const adjusted = cash.reduce((sum, coin) => sum + coin.weight / coin.mult ** 1.7, 0);
  return BASE_HOLD_COIN_TABLE.map((coin) =>
    coin.kind === 'cash' ? { ...coin, weight: ((coin.weight / coin.mult ** 1.7) * total) / adjusted } : coin,
  );
}

export const NOVA_RULES: RocketBaseRules = {
  baseTriggerProb: NOVA_CRYSTAL_CHANCE,
  weights: [reel(0, 4, 31.75), reel(1, 5, 31.5), reel(2, 5, 30.25), reel(3, 3, 33.25), reel(4, 2, 34.25)],
  paytable: {
    ...ROCKET_PAYTABLE,
    A: { ...ROCKET_PAYTABLE.A, 3: 13 },
    K: { ...ROCKET_PAYTABLE.K, 3: 12 },
    Q: { ...ROCKET_PAYTABLE.Q, 3: 10 },
    J: { ...ROCKET_PAYTABLE.J, 3: 9 },
  },
  coinTable: { id: 'nova-base-v2', entries: cashAdjustedCoins() },
};
