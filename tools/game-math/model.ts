export type Params = Record<string, number>;
export interface Field {
  key: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface Profile {
  version: number;
  params: Params;
  sample: { spins: number; bet: number; rtpPct: number; spinsPerEntry: number };
}

export interface Input {
  params: Params;
  spins: number;
  bet: number;
  seed: number;
}

// Counters are whole paid rounds. All payouts include the stake when returned.
export interface Result {
  spins: number;
  seed: number;
  bet: number;
  paid: number;
  aboveBet: number;
  combo: number;
  fourPlus: number;
  fiveBet: number;
  entries: number;
  basePayout: number;
  bonusPayout: number;
  maxWin: number;
  histogram: number[];
}
export type Comparison = { baseline: Result; trial: Result };
export interface Revision extends Input {
  id: number;
  at: string;
  kind: 'draft' | 'run' | 'approved';
  comparison?: Comparison;
  version: number;
  previous?: Params;
  current: boolean;
}

export interface Workspace {
  games: { id: string; title: string }[];
  game: string;
  fields: readonly Field[];
  bets: readonly number[];
  defaults: Params;
  profile: Profile;
  fingerprint: string;
  history: Revision[];
}

export const spinOptions = [10_000, 100_000, 500_000, 1_000_000];
export const initialRun = { spins: 100_000, seed: 20261230 };

export function sameParams(a: Params, b: Params) {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
}

export function sameInput(a: Input, b: Input) {
  return a.bet === b.bet && a.seed === b.seed && a.spins === b.spins && sameParams(a.params, b.params);
}

export function rtp(result: Result) {
  return (100 * (result.basePayout + result.bonusPayout)) / (result.spins * result.bet);
}
