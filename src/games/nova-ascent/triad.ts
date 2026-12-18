import {
  BET_LEVELS,
  ROCKET_IDS,
  ROCKET_ALL_SYMBOLS,
  ROCKET_PAYLINES,
  type RocketBuyPassTier,
  type RocketId,
  type RocketGrid,
  type RocketWinLine,
  type RocketFlyEvent,
  type HoldAndWinState,
  type GrandWheelSpinResult,
  type HoldRespinStepResult,
  createHoldAndWinSession,
  evaluateRocketPaylines,
  generateRocketBaseGrid,
  getBuyPassCost,
  PerceivedGrowthRocketStore,
  roundRocketCurrency,
  streakToRocketStage,
  TripleRocketOutcomeProvider,
} from '../triple-rocket/math';
import { NOVA_RULES, createNovaRules } from './math';
import approved from './approved.json';

export const CRYSTALS_REQUIRED = 12;
export const boardSide = 3;

// Relative weights for the local three-reward preview. Never write into approved.json.
const prism = Array.from({ length: 24 }, (_, i) => i + 2);
const boards = [1, 2, 3];
const echo = Array.from({ length: 11 }, (_, i) => i + 10);
const coinHundredths = [5, 10, 20, 50, 100, 200, 500];

export const triadDefaults: Record<string, number> = {};
export const triadFields: {
  key: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}[] = [];

function weights(
  key: string,
  name: string,
  values: number[],
  defaults: number[],
  label: (n: number) => string,
) {
  return values.map((n, i) => {
    const id = key + n;
    triadDefaults[id] = defaults[i];
    triadFields.push({
      key: id,
      label: name + ' · ' + label(n),
      hint: 'น้ำหนักสัมพัทธ์ในกลุ่มเดียวกัน',
      min: 0,
      max: 1000,
      step: 1,
      unit: '',
    });
    return id;
  });
}
const groups = [
  weights(
    'prism',
    'PRISM',
    prism,
    [360, 200, 130, 90, 60, 45, 32, 20, 15, 11, 9, 7, 5, 4, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1],
    (n) => '×' + n,
  ),
  weights('boards', 'VORTEX', boards, [65, 25, 10], (n) => n + ' กระดาน'),
  weights('coin', 'VORTEX', coinHundredths, [12, 20, 24, 22, 14, 6, 2], (n) => 'เหรียญ ×' + n / 100),
  weights('echo', 'ECHO', echo, [19, 16, 14, 12, 10, 8, 7, 5, 4, 3, 2], (n) => n + ' ฟรีสปิน'),
];
triadDefaults.bonusPct = approved.params.bonusPct;
triadFields.push({
  key: 'bonusPct',
  label: 'Hold & Win · เหรียญมูลค่าสูง',
  hint: 'ปรับน้ำหนักเหรียญ 4–15 เท่า คงโอกาสแจ็กพอตและ Buy Pass เดิม',
  min: 25,
  max: 175,
  step: 1,
  unit: '%',
});

export function validateTriad(input: unknown): Record<string, number> {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== triadFields.length
  )
    throw new TypeError('Invalid NOVA preview weights');
  const params: Record<string, number> = {};
  for (const { key, min, max } of triadFields) {
    const n = (input as Record<string, number>)[key];
    if (!Object.hasOwn(input, key) || !Number.isInteger(n) || n < min || n > max)
      throw new RangeError('Invalid weight ' + key);
    params[key] = n;
  }
  for (const keys of groups) {
    if (!keys.some((key) => params[key] > 0))
      throw new RangeError('At least one positive weight is required in each group');
  }
  return params;
}

export interface TriadVault {
  counts: number[];
  badges: boolean[];
  reserve: number[];
  purple: { id: string; mult: number }[];
  serial: number;
}

export function initialVault(counts = [0, 0, 0]): TriadVault {
  if (counts.length !== 3 || counts.some((n) => !Number.isSafeInteger(n) || n < 0))
    throw new RangeError('Invalid crystal counts');
  return {
    counts: counts.map((n) => Math.min(n, CRYSTALS_REQUIRED)),
    reserve: counts.map((n) => Math.max(0, n - CRYSTALS_REQUIRED)),
    badges: [false, false, false],
    purple: [],
    serial: 0,
  };
}

export function copyVault(v: TriadVault): TriadVault {
  return {
    counts: v.counts.slice(),
    badges: v.badges.slice(),
    reserve: v.reserve.slice(),
    purple: v.purple.map((p) => ({ ...p })),
    serial: v.serial,
  };
}

export type TriadTotals = {
  baseCents: number;
  purpleCents: number;
  redCents: number;
  greenCents: number;
  holdCents: number;
  totalCents: number;
  lines: number;
  purple: number;
  red: number;
  green: number;
  hold: number;
  freeSpins: number;
  boards: number;
};
export type TriadEvent = { id: string; vault: TriadVault } & (
  | {
      kind: 'spin';
      grid: RocketGrid;
      winLines: RocketWinLine[];
      flyEvents: RocketFlyEvent[];
      baseCents: number;
      free: number;
      count: number;
      ready: RocketId[];
      mult: number;
      earned: number;
    }
  | { kind: 'prism'; mult: number; baseCents: number; free: number; count: number }
  | { kind: 'wheel'; color: 'red' | 'green'; value: number }
  | { kind: 'board'; index: number; count: number; coins: number[]; priorCents: number }
  | { kind: 'freeEnd'; count: number; totalCents: number }
  | { kind: 'hold'; state: HoldAndWinState }
  | { kind: 'respin'; step: HoldRespinStepResult }
  | { kind: 'eclipse'; result: GrandWheelSpinResult }
  | { kind: 'total' }
);
export interface TriadRound {
  id: string;
  bet: number;
  cost: number;
  cursor: number;
  opened: number[];
  events: TriadEvent[];
  before: TriadVault;
  after: TriadVault;
  totals: TriadTotals;
  demo: boolean;
}
export interface TriadFixture {
  counts?: number[];
  grids?: RocketGrid[];
  mult?: number;
  boards?: number[][];
  free?: number;
  hold?: boolean;
  seed?: number;
}
export interface TriadRequest {
  buy?: RocketBuyPassTier;
  claim?: boolean;
  fixture?: TriadFixture;
  idempotencyKey?: string;
}

// Compile NOVA's approved reel intervals once. Quarter weights are exact for
// Galaxy Blast. A future profile with fractions uses the canonical generator.
const ids = ROCKET_ALL_SYMBOLS;
const len = ids.length;
const redWheel = ids.indexOf('WHEEL');
const firstGem = ids.indexOf('ROCKET_PURPLE');
const strips = NOVA_RULES.weights.map((reel) => {
  const strip: number[] = [];
  for (const id of ids) {
    if (!Number.isInteger(reel[id] * 4)) return null;
    for (let i = 0; i < reel[id] * 4; i++) strip.push(ids.indexOf(id));
  }
  return { full: strip, noWheel: strip.filter((n) => n !== redWheel) };
});
const useStrips = strips.every(Boolean);
const paths = Int8Array.from(ROCKET_PAYLINES.flatMap((line) => line.map((row, col) => row + 3 * col)));

// Index all 13^5 line combinations by reel digit. A zero digit is a WILD.
// Fill each winning prefix (including WILD substitutions) with the best
// amount in cents. This lets large runs skip object allocation per payline.
const lineTables = new Map<number, Int32Array>();
function lineTable(bet: number) {
  const cached = lineTables.get(bet);
  if (cached) return cached;
  const table = new Int32Array(len ** 5);
  for (let id = 0; id < firstGem; id++) {
    for (const n of [3, 4, 5] as const) {
      const amount = Math.round(roundRocketCurrency(NOVA_RULES.paytable[ids[id]][n] * (bet / 25)) * 100);
      const suffix = len ** (5 - n);
      for (let mask = 0; mask < 1 << n; mask++) {
        let prefix = 0;
        for (let j = 0; j < n; j++) prefix = prefix * len + (mask & (1 << j) ? id : 0);
        for (let k = prefix * suffix; k < (prefix + 1) * suffix; k++) table[k] = Math.max(table[k], amount);
      }
    }
  }
  lineTables.set(bet, table);
  return table;
}

function distribution(params: Record<string, number>, group: number, values: number[], rng: () => number) {
  const ws = groups[group].map((key) => params[key]);
  const total = ws.reduce((s, w) => s + w, 0);
  return () => {
    let r = rng() * total;
    for (let i = 0; i < ws.length; i++) {
      r -= ws[i];
      if (r < 0) return values[i];
    }
    throw new Error('Invalid RNG value');
  };
}

function resetSet(v: TriadVault) {
  if (!v.badges[0] || !v.badges[1] || !v.badges[2]) return;
  for (let i = 0; i < 3; i++) {
    v.badges[i] = false;
    v.counts[i] = Math.min(CRYSTALS_REQUIRED, v.reserve[i]);
    v.reserve[i] -= v.counts[i];
  }
}

const cents = (value: number) => Math.round(roundRocketCurrency(value) * 100);

export function createTriadRunner(
  input: Record<string, number>,
  bet: number,
  rng: () => number,
  vault: TriadVault = initialVault(),
) {
  if (!BET_LEVELS.some((n) => n === bet)) throw new RangeError('Invalid NOVA bet');
  const params = validateTriad(input);
  const pickMult = distribution(params, 0, prism, rng);
  const pickBoards = distribution(params, 1, boards, rng);
  const pickCoin = distribution(params, 2, coinHundredths, rng);
  const pickSpins = distribution(params, 3, echo, rng);
  const holdRules = createNovaRules({ ...approved.params, bonusPct: params.bonusPct });
  const table = lineTable(bet);
  const holdEngine = new TripleRocketOutcomeProvider(rng, holdRules);
  const digits = new Int32Array(15);
  const gems = new Int8Array(3);
  let fixture: TriadFixture | undefined;
  let gridIndex = 0;
  let events: TriadEvent[] | undefined;
  let output: TriadTotals;
  let prefix = '';
  let activeMult: { id: string; mult: number } | undefined;
  let deferred: TriadEvent[] | undefined;
  let holdCount = 0;

  function grantPurple() {
    const item = { id: 'prism-' + bet + '-' + ++vault.serial, mult: fixture?.mult ?? pickMult() };
    activeMult = item;
    vault.purple.push(item);
    output.purple++;
  }

  function release(i: number) {
    vault.counts[i] = 0;
    vault.badges[i] = true;
  }

  function meter(i: number, amount: number) {
    const room = vault.badges[i] ? 0 : CRYSTALS_REQUIRED - vault.counts[i];
    const collected = Math.min(room, amount);
    vault.counts[i] += collected;
    vault.reserve[i] += amount - collected;
    if (!room || collected !== room) return false;
    if (i === 0) grantPurple();
    return true;
  }

  function draw(free: number, count: number) {
    const forced = fixture?.grids?.[gridIndex];
    gridIndex++;
    const source = forced ?? (useStrips ? undefined : generateRocketBaseGrid(rng, NOVA_RULES.weights));
    const grid: RocketGrid | undefined = events ? [[], [], [], [], []] : undefined;
    const flyEvents: RocketFlyEvent[] | undefined = events ? [] : undefined;
    gems.fill(0);
    let wheels = 0;
    let scale = len ** 4;
    for (let col = 0; col < 5; col++) {
      const strip = strips[col];
      let intervals = strip?.full;
      for (let row = 0; row < 3; row++) {
        const k = source ? ids.indexOf(source[col][row]) : intervals![Math.floor(rng() * intervals!.length)];
        if (grid) grid[col].push(ids[k]);
        digits[col * 3 + row] = k * scale;
        if (k === redWheel) {
          intervals = strip?.noWheel;
          wheels++;
        } else if (k >= firstGem) {
          const index = k - firstGem;
          if (flyEvents) {
            const prev = vault.counts[index] + gems[index];
            if (!vault.badges[index] && prev < CRYSTALS_REQUIRED) {
              flyEvents.push({
                id: ROCKET_IDS[index],
                col,
                row,
                prevStage: streakToRocketStage(prev),
                nextStage: streakToRocketStage(prev + 1),
                triggeredPop: prev + 1 === CRYSTALS_REQUIRED,
              });
            }
          }
          gems[index]++;
        }
      }
      scale /= len;
    }
    let base = 0;
    let lines = 0;
    for (let p = 0; p < paths.length; p += 5) {
      const win =
        table[
          digits[paths[p]] +
            digits[paths[p + 1]] +
            digits[paths[p + 2]] +
            digits[paths[p + 3]] +
            digits[paths[p + 4]]
        ];
      base += win;
      if (win) lines++;
    }
    if (wheels >= 3 || (!free && fixture?.hold)) holdCount++;
    const ready: RocketId[] | undefined = events ? [] : undefined;
    let earned = 0;
    for (let i = 0; i < 3; i++) {
      if (gems[i] && meter(i, gems[i])) {
        ready?.push(ROCKET_IDS[i]);
        if (i === 0) earned = activeMult!.mult;
      }
    }
    const applied = base && vault.purple.length ? vault.purple.shift() : undefined;
    const mult = applied?.mult ?? 1;
    if (free) {
      output.freeSpins++;
      output.greenCents += base;
    } else {
      output.lines = lines;
      output.baseCents = base;
    }
    output.purpleCents += base * (mult - 1);
    if (events) {
      const winLines = evaluateRocketPaylines(grid!, bet, NOVA_RULES.paytable);
      if (winLines.length !== lines || winLines.reduce((sum, line) => sum + cents(line.payout), 0) !== base)
        throw new Error('NOVA line mismatch');
      events.push({
        id: prefix + '-spin-' + gridIndex,
        kind: 'spin',
        vault: copyVault(vault),
        grid: grid!,
        winLines,
        flyEvents: flyEvents!,
        baseCents: base,
        free,
        count,
        ready: ready!,
        mult,
        earned,
      });
      if (applied) {
        const reveal: TriadEvent = {
          kind: 'prism',
          id: applied.id,
          mult,
          baseCents: base,
          free,
          count,
          vault: copyVault(vault),
        };
        if (free) deferred!.push(reveal);
        else events.push(reveal);
      }
    }
    return base * mult;
  }

  function revealPrism() {
    if (activeMult) {
      release(0);
      if (events) {
        if (vault.purple.includes(activeMult)) {
          events.push({
            kind: 'prism',
            id: activeMult.id,
            mult: activeMult.mult,
            free: 0,
            baseCents: 0,
            count: 0,
            vault: copyVault(vault),
          });
        } else {
          const reveal = events.find((e) => e.kind === 'prism' && e.id === activeMult!.id);
          if (reveal) reveal.vault = copyVault(vault);
        }
      }
      activeMult = undefined;
    }
  }

  function playRed() {
    output.red++;
    const count = fixture?.boards?.length ?? pickBoards();
    output.boards += count;
    let priorCents = 0;
    const id = 'vortex-' + bet + '-' + ++vault.serial;
    events?.push({ kind: 'wheel', id, color: 'red', value: count, vault: copyVault(vault) });
    for (let b = 0; b < count; b++) {
      const coins = events ? ([] as number[]) : undefined;
      const before = priorCents;
      for (let i = 0; i < boardSide * boardSide; i++) {
        const value = fixture?.boards?.[b]?.[i] ?? pickCoin() * bet;
        coins?.push(value);
        priorCents += value;
      }
      if (b === count - 1) release(1);
      events?.push({
        kind: 'board',
        id: id + '-' + b,
        index: b + 1,
        count,
        priorCents: before,
        coins: coins!,
        vault: copyVault(vault),
      });
    }
    output.redCents += priorCents;
  }

  function playGreen() {
    output.green++;
    const count = fixture?.free ?? pickSpins();
    const id = 'echo-' + bet + '-' + ++vault.serial;
    events?.push({ kind: 'wheel', id, color: 'green', value: count, vault: copyVault(vault) });
    deferred = events ? [] : undefined;
    let totalCents = 0;
    for (let i = 1; i <= count; i++) totalCents += draw(i, count);
    if (events) for (const item of deferred!) events.push(item);
    revealPrism();
    release(2);
    events?.push({ kind: 'freeEnd', id: id + '-end', count, totalCents, vault: copyVault(vault) });
    if (vault.counts[1] === CRYSTALS_REQUIRED) playRed();
  }

  function group() {
    revealPrism();
    if (vault.counts[1] === CRYSTALS_REQUIRED) playRed();
    if (vault.counts[2] === CRYSTALS_REQUIRED) playGreen();
    resetSet(vault);
  }

  function finishHold(state: HoldAndWinState) {
    const id = state.roundId;
    output.hold++;
    events?.push({ kind: 'hold', id, state, vault: copyVault(vault) });
    let step = 0;
    while (state.active || state.pendingWheelSpins) {
      step++;
      if (state.pendingWheelSpins) {
        const result = holdEngine.spinWheel(state);
        state = result.state;
        events?.push({ kind: 'eclipse', id: id + '-' + step, result, vault: copyVault(vault) });
      } else {
        const result = holdEngine.stepHoldRespin(state);
        state = result.state;
        events?.push({ kind: 'respin', id: id + '-' + step, step: result, vault: copyVault(vault) });
      }
    }
    output.holdCents += cents(state.totalBonusMult * bet);
  }

  function execute(claim: boolean, buy?: RocketBuyPassTier) {
    output = {
      baseCents: 0,
      purpleCents: 0,
      redCents: 0,
      greenCents: 0,
      holdCents: 0,
      totalCents: 0,
      lines: 0,
      purple: 0,
      red: 0,
      green: 0,
      hold: 0,
      freeSpins: 0,
      boards: 0,
    };
    holdCount = gridIndex = 0;
    if (buy) {
      const bonus = holdEngine.buyPass(bet, buy, new PerceivedGrowthRocketStore({ persist: false }));
      finishHold(bonus.holdAndWinInit!);
    } else {
      if (!claim) {
        // Preserve the two round-ID draws consumed by the original spin.
        rng();
        rng();
        draw(0, 0);
      } else if (vault.counts[0] === CRYSTALS_REQUIRED) grantPurple();
      group();
      // The UI offers a separate, free claim. For statistics all carryover
      // earned by the paid round belongs to that same denominator.
      for (;;) {
        for (let i = 0; i < holdCount; i++)
          finishHold(
            createHoldAndWinSession(['red'], bet, prefix + '-hold-' + i, rng, {
              coinTable: holdRules.coinTable,
            }),
          );
        if (events || !vault.counts.includes(CRYSTALS_REQUIRED)) break;
        holdCount = 0;
        if (vault.counts[0] === CRYSTALS_REQUIRED) grantPurple();
        group();
      }
    }
    output.totalCents =
      output.baseCents + output.purpleCents + output.redCents + output.greenCents + output.holdCents;
    events?.push({ kind: 'total', id: prefix + '-total', vault: copyVault(vault) });
    return output;
  }

  return {
    vault,
    spin(): TriadTotals {
      events = undefined;
      fixture = undefined;
      return execute(false);
    },
    play(id: string, request: TriadRequest): TriadRound {
      prefix = id;
      fixture = request.fixture;
      events = [];
      const before = copyVault(vault);
      const totals = execute(!!request.claim, request.buy);
      return {
        id,
        bet,
        cost: request.claim || fixture ? 0 : request.buy ? getBuyPassCost(bet, request.buy) : bet,
        cursor: 0,
        opened: [],
        events,
        before,
        after: copyVault(vault),
        totals,
        demo: !!fixture,
      };
    },
  };
}
