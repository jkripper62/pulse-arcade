import {
  BASE_HOLD_COIN_TABLE,
  BET_LEVELS,
  HOLD_MATH_TUNING,
  HOLD_TOTAL_CELLS,
  JACKPOT_MULTS,
  MAX_SINGLE_COIN_MULT,
  ROCKET_ALL_SYMBOLS,
  ROCKET_GRID_COLS,
  ROCKET_GRID_ROWS,
  ROCKET_IDS,
  ROCKET_TO_TOKEN,
  TOKEN_TO_ROCKET,
  evaluateRocketPaylines,
  generateRocketBaseGrid,
  isRocketTokenSymbol,
  streakToRocketStage,
  type RocketBuyPassTier,
  type RocketColumnWeights,
  type RocketFlyEvent,
  type RocketGrid,
  type RocketId,
  type RocketReelStripWeights,
  type RocketRngFn,
  type RocketWinLine,
} from '../triple-rocket/math';
import { NOVA_RULES } from './math';

export type FusionVault = { counts: number[]; purple: { id: string; mult: number }[] };
export type FusionCoin = { cents: number; kind: 'cash' | 'mini' | 'minor' | 'major' };

// The reel grid uses [col][row]. All values, cells and event indices are row-major.
export type FusionBoard = {
  cells: (FusionCoin | null)[];
  left: number;
  grand: boolean;
  newCells: number[];
  boosts: { index: number; mult: number }[];
  totalCents: number;
};
export type FusionFrame = FusionBoard[];
export type FusionOutcome = {
  bet: number;
  buy?: RocketBuyPassTier;
  grid: RocketGrid;
  winLines: RocketWinLine[];
  flyEvents: RocketFlyEvent[];
  values: number[];
  baseCents: number;
  mult: number;
  active: RocketId[];
  frames: FusionFrame[];
  totalCents: number;
  after: FusionVault;
};

export type FusionFixture = {
  active: RocketId[];
  boards?: number;
  grand?: boolean;
  grid?: RocketGrid;
};

// WHEEL's weight goes only to the paying symbols, preserving each reel's
// total and all three original crystal intervals without changing classic play.
function noWheel(source: RocketColumnWeights): RocketColumnWeights {
  const paying = ROCKET_ALL_SYMBOLS.filter((s) => s !== 'WHEEL' && !isRocketTokenSymbol(s));
  const weight = paying.reduce((sum, s) => sum + source[s], 0);
  const result = { ...source, WHEEL: 0 };
  for (const s of paying) result[s] *= (weight + source.WHEEL) / weight;
  return result;
}

const [a, b, c, d, e] = NOVA_RULES.weights;
export const fusionWeights: RocketReelStripWeights = [
  noWheel(a),
  noWheel(b),
  noWheel(c),
  noWheel(d),
  noWheel(e),
];

export function crystalChance(countAfterLanding: number): number {
  const level = Math.max(1, Math.min(countAfterLanding, 10));
  return (1 + ((level - 1) * 2) / 9) / 100;
}

function passGrid(active: RocketId[]): RocketGrid {
  // Disjoint symbols on the first two reels keep purchase reveals free of
  // apparent line wins. Only the purchased crystals become starting coins.
  const grid: RocketGrid = [
    ['K', 'FAN', 'DRUM'],
    ['FROG', 'A', 'Q'],
    ['ENVELOPE', 'J', 'K'],
    ['A', 'DRUM', 'FAN'],
    ['Q', 'K', 'FROG'],
  ];
  active.forEach((id, i) => {
    const col = active.length === 1 ? 2 : i === 0 ? 0 : i === active.length - 1 ? 4 : 2;
    grid[col][1] = ROCKET_TO_TOKEN[id];
  });
  return grid;
}

function coinPicker(rng: RocketRngFn, bet: number, buy?: RocketBuyPassTier) {
  const table = buy ? BASE_HOLD_COIN_TABLE : NOVA_RULES.coinTable.entries;
  const weight = table.reduce((sum, coin) => sum + coin.weight, 0);
  return (): FusionCoin => {
    let roll = rng() * weight;
    for (const { kind, mult, weight } of table) {
      roll -= weight;
      if (roll >= 0) continue;
      if (kind === 'cash' || kind === 'mini' || kind === 'minor' || kind === 'major')
        return { kind, cents: Math.round(mult * bet * 100) };
      throw new Error('Invalid NOVA Fusion coin');
    }
    throw new Error('Invalid NOVA Fusion draw');
  };
}

function charge(
  grid: RocketGrid,
  counts: number[],
  rng: RocketRngFn,
  buy?: RocketBuyPassTier,
  forced?: RocketId[],
) {
  const flyEvents: RocketFlyEvent[] = [];
  const triggered = new Set<RocketId>();
  for (let col = 0; col < ROCKET_GRID_COLS; col++) {
    for (let row = 0; row < ROCKET_GRID_ROWS; row++) {
      const symbol = grid[col][row];
      if (!isRocketTokenSymbol(symbol)) continue;
      const id = TOKEN_TO_ROCKET[symbol];
      const slot = ROCKET_IDS.indexOf(id);
      const prev = counts[slot];
      if (!buy) counts[slot]++;
      // One roll for each matching crystal until this color has launched.
      // Later crystals still fly up and seed coins, but cannot launch it twice.
      const pop = !triggered.has(id) && (forced ? forced.includes(id) : rng() < crystalChance(counts[slot]));
      if (pop) triggered.add(id);
      flyEvents.push({
        col,
        row,
        id,
        triggeredPop: pop,
        prevStage: streakToRocketStage(prev),
        nextStage: triggered.has(id) ? 3 : streakToRocketStage(counts[slot]),
      });
    }
  }
  const active = ROCKET_IDS.filter((id) => triggered.has(id));
  if (!buy) for (const id of active) counts[ROCKET_IDS.indexOf(id)] = 0;
  return { active, flyEvents };
}

function finalizeBoard(board: FusionBoard, bet: number): FusionBoard {
  board.grand = board.cells.every((cell) => cell !== null);
  if (board.grand) board.left = 0;
  const grandCents = board.grand ? JACKPOT_MULTS.GRAND * bet * 100 : 0;
  // Cumulative snapshots, never incremental credits. Only the final frame
  // contributes to settlement, including boards which stopped earlier.
  board.totalCents = board.cells.reduce((sum, cell) => sum + (cell?.cents ?? 0), grandCents);
  return board;
}

function prism(previous: FusionBoard, next: FusionBoard, bet: number, rng: RocketRngFn) {
  // PRISM can fire even on the last miss. Select distinct, previously locked
  // cash coins so new coins always arrive at their displayed value first.
  if (rng() >= HOLD_MATH_TUNING.purpleExtraBoostSparkProb) return;
  const cap = MAX_SINGLE_COIN_MULT * bet * 100;
  const eligible: number[] = [];
  previous.cells.forEach((coin, index) => {
    if (coin?.kind === 'cash' && coin.cents < cap) eligible.push(index);
  });
  if (!eligible.length) return;
  const primary = eligible[Math.floor(rng() * eligible.length)];
  for (const index of eligible) {
    if (index !== primary && rng() >= HOLD_MATH_TUNING.purpleBoostCoinProb) continue;
    const mult = 2 + Math.floor(rng() * 3);
    next.cells[index] = { kind: 'cash', cents: Math.min(cap, previous.cells[index]!.cents * mult) };
    next.boosts.push({ index, mult });
  }
}

function landChance(empty: number) {
  // Keep the base game's near-full taper. ECHO changes the number of attempts
  // only. A successful final cell is always honoured, including simultaneous hits.
  const taper = empty === 1 ? 0.008 : empty === 2 ? 0.24 : empty <= 4 ? 0.6 : 1;
  return HOLD_MATH_TUNING.baseCellLandProb * taper;
}

function bonusFrames(
  active: RocketId[],
  starting: (FusionCoin | null)[],
  bet: number,
  rng: RocketRngFn,
  pick: () => FusionCoin,
  buy?: RocketBuyPassTier,
  fixture?: FusionFixture,
): FusionFrame[] {
  if (!active.length) return [];
  const turns = active.includes('green') ? 4 : 3;
  const purple = active.includes('purple');
  let count = 1;
  if (buy === 'TRIPLE_POP') count = 3;
  else if (active.includes('red')) {
    const roll = rng();
    count = fixture?.boards ?? (roll < 0.2 ? 1 : roll < 0.7 ? 2 : 3);
  }
  if (!Number.isInteger(count) || count < 1 || count > 3) throw new RangeError('Invalid NOVA board count');

  const initial = Array.from({ length: count }, () =>
    finalizeBoard(
      {
        cells: starting.map((coin) => coin && { ...coin }),
        newCells: starting.flatMap((coin, index) => (coin ? [index] : [])),
        boosts: [],
        left: turns,
        grand: false,
        totalCents: 0,
      },
      bet,
    ),
  );
  const frames = [initial];
  // Each reset permanently fills at least one slot. Even a run of last-chance
  // successes is bounded by the number of empty slots times the turn budget.
  while (frames.at(-1)!.some((board) => board.left > 0)) {
    const frame = frames.at(-1)!.map((previous): FusionBoard => {
      const next: FusionBoard = { ...previous, newCells: [], boosts: [] };
      if (!previous.left) return next;
      next.cells = previous.cells.slice();
      const empty = previous.cells.flatMap((coin, index) => (coin ? [] : [index]));
      const probability = landChance(empty.length);
      for (const index of empty) {
        const land = fixture?.grand ? frames.length > 1 || index !== empty.at(-1) : rng() < probability;
        if (land) {
          next.cells[index] = pick();
          next.newCells.push(index);
        }
      }
      if (purple) prism(previous, next, bet, rng);
      next.left = next.newCells.length ? turns : previous.left - 1;
      return finalizeBoard(next, bet);
    });
    frames.push(frame);
  }
  return frames;
}

// Build the complete result before any animation. Respin buttons reveal the
// next saved frame, so skipping, reloading and AUTO cannot alter a payout.
export function playFusion(
  bet: number,
  before: FusionVault,
  rng: RocketRngFn,
  buy?: RocketBuyPassTier,
  fixture?: FusionFixture,
): FusionOutcome {
  if (
    !BET_LEVELS.some((value) => value === bet) ||
    (buy !== undefined && buy !== 'SINGLE_ROCKET' && buy !== 'TRIPLE_POP') ||
    (buy && fixture)
  )
    throw new RangeError('Invalid NOVA Fusion request');
  if (before.counts.length !== 3 || before.counts.some((n) => !Number.isSafeInteger(n) || n < 0))
    throw new RangeError('Invalid NOVA crystal counts');

  const after = { counts: before.counts.slice(), purple: before.purple.slice() };
  const forced =
    buy === 'TRIPLE_POP'
      ? [...ROCKET_IDS]
      : buy === 'SINGLE_ROCKET'
        ? [ROCKET_IDS[Math.floor(rng() * ROCKET_IDS.length)]]
        : fixture?.active;
  const grid = fixture?.grid ?? (forced ? passGrid(forced) : generateRocketBaseGrid(rng, fusionWeights));
  const winLines = buy ? [] : evaluateRocketPaylines(grid, bet, NOVA_RULES.paytable);
  const lineCents = winLines.reduce((sum, line) => sum + Math.round(line.payout * 100), 0);
  // Only unconsumed V2 PRISMs can affect a base win. Never multiply a bonus.
  const mult = lineCents > 0 ? (after.purple.shift()?.mult ?? 1) : 1;
  const baseCents = lineCents * mult;
  const { active, flyEvents } = charge(grid, after.counts, rng, buy, forced);

  const pick = coinPicker(rng, bet, buy);
  const starting = Array<FusionCoin | null>(HOLD_TOTAL_CELLS).fill(null);
  for (const { col, row } of flyEvents) starting[row * ROCKET_GRID_COLS + col] = pick();
  const values = starting.map((coin) => coin?.cents ?? 0);
  const frames = bonusFrames(active, starting, bet, rng, pick, buy, fixture);
  const totalCents = frames.at(-1)?.reduce((sum, board) => sum + board.totalCents, baseCents) ?? baseCents;
  return { bet, buy, grid, winLines, flyEvents, values, baseCents, mult, active, frames, totalCents, after };
}
