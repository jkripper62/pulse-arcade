import { playFusion } from '../../../src/games/nova-ascent/fusion';
import { BET_LEVELS } from '../../../src/games/triple-rocket/math';
import { ApiError } from '../core';
import { sameParams } from '../model';
import report from '../reports/v3.json';
import { type Checkpoint, type Stats, emptyStats, mergeStats, audit } from './meter';
import { productionBatch, blockSeed } from './production';
import { choices, defaults, groups, toRules, validate, type Experiment } from './settings';

const { studies } = report;
function summary(study: typeof studies.base) {
  const { seed, blockSize, totals } = study;
  return { seed, blockSize, totals: audit(totals) };
}
const archive = {
  bet: report.bet,
  revision: report.revision,
  engineHash: report.engineHash,
  base: summary(studies.base),
  SINGLE_ROCKET: summary(studies.SINGLE_ROCKET),
  TRIPLE_POP: summary(studies.TRIPLE_POP),
};
type Position = { current: Checkpoint; trial: Checkpoint };
export type FusionBlock = Experiment & { cursor?: Position };
export type FusionPair = { current: Stats; trial: Stats; cursor: Position };

export function runFusion(input: FusionBlock): FusionPair {
  const { params, mode, bet, cursor } = input;
  const base = productionBatch({ ...input, cursor: cursor?.current });
  const trial = () => {
    const rules = toRules(params);
    const cost = mode === 'base' ? bet : bet * params[mode + 'Cost'];
    return productionBatch(
      { ...input, cursor: cursor?.trial },
      (b, v, r, t) => playFusion(b, v, r, t, undefined, rules),
      cost * 100,
    );
  };
  const other = sameParams(params, defaults) ? base : trial();
  return { current: base.counts, trial: other.counts, cursor: { current: base.cursor, trial: other.cursor } };
}

export type Study = Experiment & {
  id: string;
  engineHash: string;
  at: number;
  status: 'running' | 'paused' | 'cancelled' | 'finished' | 'failed' | 'outdated';
  current: Stats;
  trial: Stats;
  cursor?: Position;
  error?: string;
};
type Rows = { job: Study; draft: Experiment; history: Study[] };
type Store = {
  read<K extends keyof Rows>(key: K): Rows[K] | undefined;
  save<K extends keyof Rows>(key: K, data: Rows[K]): void;
  engineHash: string;
  run(block: FusionBlock): Promise<FusionPair>;
  schedule(): Promise<void> | void;
};
export const fusionSchema =
  'CREATE TABLE IF NOT EXISTS fusion (name TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT';
export const fusionRead = 'SELECT data FROM fusion WHERE name=?';
export const fusionWrite = 'INSERT OR REPLACE INTO fusion(name,data) VALUES (?,?)';

export function createFusion({ read, save, engineHash, run, schedule }: Store) {
  function latest() {
    const job = read('job');
    if (job && job.engineHash !== engineHash) return { ...job, status: 'outdated' as const };
    return job;
  }
  function history() {
    return (read('history') ?? []).filter((h) => h.engineHash === engineHash);
  }
  function view() {
    const job = latest();
    return {
      archive,
      groups,
      defaults,
      bets: BET_LEVELS,
      sizes: { base: choices('base'), buy: choices('SINGLE_ROCKET') },
      engineHash,
      job: job && { ...job, cursor: undefined },
      draft: read('draft'),
      history: history(),
    };
  }
  async function api(path: string, method: string, body?: unknown) {
    if (method === 'GET' && path === '/api/fusion') return view();
    if (method !== 'POST' || !/^\/api\/fusion\/(draft|start|pause|resume|cancel)$/.test(path))
      throw new ApiError(404, 'ไม่พบคำสั่งนี้ใน Fusion V3');
    const action = path.slice(path.lastIndexOf('/') + 1);
    const job = latest();
    if (action === 'draft') {
      save('draft', validate(body));
    } else if (action === 'start') {
      if (job?.status === 'running' || job?.status === 'paused')
        throw new ApiError(409, 'มีงานอยู่ในระบบ กรุณารอหรือยกเลิกงานเดิม');
      const input = validate(body);
      save('job', {
        ...input,
        id: crypto.randomUUID(),
        at: Date.now(),
        engineHash,
        status: 'running',
        current: emptyStats(),
        trial: emptyStats(),
      });
      await schedule();
    } else {
      if (
        !job ||
        !body ||
        typeof body !== 'object' ||
        Object.keys(body).join() !== 'id' ||
        (body as { id: unknown }).id !== job.id ||
        !['running', 'paused', 'failed'].includes(job.status) ||
        (action === 'pause' && job.status !== 'running') ||
        (action === 'resume' && job.status === 'running')
      )
        throw new ApiError(409, 'สถานะงานเปลี่ยนแล้ว กรุณาโหลดผลอีกครั้ง');
      job.status = action === 'pause' ? 'paused' : action === 'resume' ? 'running' : 'cancelled';
      job.error = undefined;
      save('job', job);
      if (job.status === 'running') await schedule();
    }
    return view();
  }

  // Keep the two streams in one record. A pause, replacement or retry during
  // an asynchronous runner call must never apply a batch twice.
  async function tick() {
    const job = latest();
    if (job?.status !== 'running') return;
    const done = job.current.spins;
    const size = archive[job.mode].blockSize;
    const left = size - (done % size);
    const spins = Math.min(job.mode === 'base' ? 50_000 : 2500, left, job.spins - done);
    const fresh = () => {
      const row = latest();
      return row?.id === job.id && row.status === 'running' && row.current.spins === done;
    };
    try {
      const part = await run({
        mode: job.mode,
        bet: job.bet,
        params: job.params,
        seed: blockSeed(job.seed, Math.floor(done / size)),
        spins,
        cursor: job.cursor,
      });
      if (!fresh()) return;
      if (part.current.spins !== spins || part.trial.spins !== spins)
        throw Error('Incomplete Fusion checkpoint');
      const current = audit(mergeStats(structuredClone(job.current), part.current));
      const trial = audit(mergeStats(structuredClone(job.trial), part.trial));
      const finished = current.spins === job.spins;
      const next: Study = {
        ...job,
        current,
        trial,
        status: finished ? 'finished' : 'running',
        cursor: finished || left === spins ? undefined : part.cursor,
      };
      if (finished) save('history', [next, ...history().filter((h) => h.id !== next.id)].slice(0, 8));
      save('job', next);
    } catch (e) {
      if (fresh())
        save('job', {
          ...job,
          status: 'failed',
          error:
            e instanceof Error && e.message.includes('RNG stream limit')
              ? 'ใช้จำนวนสุ่มเกินขอบเขตของชุดนี้ กรุณาลดรอบหรือเปลี่ยนค่าทดลอง'
              : 'ประมวลผลไม่สำเร็จ ลองทำต่อจากจุดบันทึกล่าสุด',
        });
      return;
    }
    if (done + spins < job.spins) await schedule();
  }
  return { api, tick };
}
export type FusionView = Awaited<ReturnType<ReturnType<typeof createFusion>['api']>>;
