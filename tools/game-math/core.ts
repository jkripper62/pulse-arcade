import {
  initialRun,
  rtp,
  sameParams,
  spinOptions,
  type Comparison,
  type Input,
  type Params,
  type Profile,
  type Revision,
  type Workspace,
} from './model';
import type { GameAdapter } from './registry';

export type Job = Input & { game: string; baseline: Params };
export type StoredRevision = Omit<Revision, 'id' | 'current'> & { sourceId?: number };

// Both the local SQLite backend and the remote Durable Object enforce the
// same version check at write time. A game never supplies a storage path.
export interface MathStore {
  read(game: string): { profile: Profile; fingerprint: string };
  history(game: string, fingerprint: string): Revision[];
  find(game: string, fingerprint: string, id: number): StoredRevision | undefined;
  save(game: string, fingerprint: string, data: StoredRevision): number;
  approve(game: string, fingerprint: string, next: Profile, data: StoredRevision): void;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function invalid(): never {
  throw new ApiError(400, 'ค่าที่ส่งมาไม่ถูกต้อง กรุณาตรวจสอบตัวเลขและช่วงที่กำหนด');
}

function objectWith(value: unknown, keys: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    keys.some((k) => !Object.hasOwn(value, k))
  )
    invalid();
  return value as Record<string, unknown>;
}

function parseInput(body: unknown, adapter: GameAdapter): Input {
  const { params, spins, seed, bet } = objectWith(body, ['params', 'spins', 'seed', 'bet']);
  if (
    typeof spins !== 'number' ||
    !spinOptions.includes(spins) ||
    typeof bet !== 'number' ||
    !adapter.bets.includes(bet) ||
    typeof seed !== 'number' ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    invalid();
  try {
    return { params: adapter.validate(params), spins, seed, bet };
  } catch {
    invalid();
  }
}

export function validateProfile(adapter: GameAdapter, profile: Profile): Profile {
  if (
    !Number.isSafeInteger(profile.version) ||
    profile.version < 1 ||
    !adapter.bets.includes(profile.sample.bet) ||
    !Number.isSafeInteger(profile.sample.spins) ||
    ![profile.sample.spins, profile.sample.rtpPct, profile.sample.spinsPerEntry].every(
      (n) => Number.isFinite(n) && n > 0,
    )
  ) {
    throw new Error('Invalid approved math profile');
  }
  return { ...profile, params: adapter.validate(profile.params) };
}

export function checkCurrent(actual: string, expected: unknown) {
  if (actual !== expected) throw new ApiError(409, 'ชุดค่าเดิมมีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่แล้วจำลองอีกครั้ง');
}

interface Options {
  games: Map<string, GameAdapter>;
  run: (job: Job) => Promise<Comparison>;
  store: MathStore;
}

export function createMathApi({ games, run, store }: Options) {
  const list = Array.from(games, ([id, game]) => ({ id, title: game.title }));
  const baselineCache = new Map<string, Comparison>();
  let running = false;

  return async function api(path: string, method: 'GET' | 'POST', body: unknown) {
    const match = /^\/api\/games\/([a-z0-9-]+)(?:\/(baseline|draft|simulate|approve))?$/.exec(path);
    const game = path === '/api/workspace' ? list[0]?.id : match?.[1];
    const adapter = game ? games.get(game) : undefined;
    if (!game || !adapter) throw new ApiError(404, 'ไม่พบเกมที่เปิดให้จำลอง');
    const action = match?.[2];
    const current = store.read(game);

    const workspace = ({ profile, fingerprint } = current): Workspace => ({
      games: list,
      game,
      fields: adapter.fields,
      bets: adapter.bets,
      defaults: adapter.defaults,
      profile,
      fingerprint,
      history: store.history(game, fingerprint),
    });

    const { profile, fingerprint } = current;
    if (!action && method === 'GET') return workspace();
    if (!action || method !== 'POST') throw new ApiError(405, 'คำขอไม่ถูกต้อง');
    const request = objectWith(
      body,
      action === 'baseline'
        ? ['fingerprint']
        : action === 'approve'
          ? ['fingerprint', 'id']
          : ['fingerprint', 'input'],
    );
    checkCurrent(fingerprint, request.fingerprint);

    if (action === 'approve') {
      if (typeof request.id !== 'number' || !Number.isSafeInteger(request.id)) invalid();
      // Only a server-computed, same-game run against this exact build can be selected.
      const record = store.find(game, fingerprint, request.id);
      if (record?.kind !== 'run' || !record.comparison) invalid();
      const params = adapter.validate(record.params);
      const { trial } = record.comparison;
      if (sameParams(params, profile.params) || !trial.entries) invalid();
      const next: Profile = {
        version: profile.version + 1,
        params,
        sample: {
          spins: trial.spins,
          bet: trial.bet,
          rtpPct: +rtp(trial).toFixed(4),
          spinsPerEntry: +(trial.spins / trial.entries).toFixed(2),
        },
      };
      store.approve(game, fingerprint, next, {
        ...record,
        kind: 'approved',
        at: new Date().toISOString(),
        previous: profile.params,
        version: next.version,
        sourceId: request.id,
      });
      return workspace(store.read(game));
    }

    const input =
      action === 'baseline'
        ? { ...initialRun, bet: profile.sample.bet, params: profile.params }
        : parseInput(request.input, adapter);
    let comparison: Comparison | undefined;
    if (action !== 'draft') {
      const cacheKey = game + ':' + fingerprint;
      if (action === 'baseline' && baselineCache.has(cacheKey)) return baselineCache.get(cacheKey);
      if (running) throw new ApiError(409, 'มีการจำลองอยู่ กรุณารอให้จบแล้วลองอีกครั้ง');
      running = true;
      try {
        comparison = await run({ game, ...input, baseline: profile.params });
      } finally {
        running = false;
      }
      checkCurrent(store.read(game).fingerprint, fingerprint);
      if (action === 'baseline') {
        baselineCache.clear();
        baselineCache.set(cacheKey, comparison);
        return comparison;
      }
    }
    const savedId = store.save(game, fingerprint, {
      ...input,
      comparison,
      kind: comparison ? 'run' : 'draft',
      at: new Date().toISOString(),
      version: profile.version,
    });
    return { ...workspace(), savedId };
  };
}
