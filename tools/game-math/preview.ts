import { BET_LEVELS } from '../../src/games/triple-rocket/math';
import { triadDefaults, triadFields, validateTriad } from '../../src/games/nova-ascent/triad';
import {
  blockSeed,
  blockSize,
  checkpoint,
  combine,
  counters,
  maxSpins,
  type Block,
  type Counters,
  type Continuation,
} from './comparison';
import { ApiError } from './core';
import { spinOptions, type Input } from './model';
import { approved, simulate as runOriginal } from './v1';
import { simulate as runPreview } from './v2';
import original from './reports/v1.json';
import trial from './reports/v2.json';

// The historical pair is read-only. Every new run uses the two engines and
// baseline bundled with this preview, never a browser-supplied V1 profile.
const sizes = [...spinOptions, 10_000_000, maxSpins];
export type Pair = { v1: Counters; v2: Counters; cursor: Continuation };
export type PreviewJob = Input &
  Omit<Pair, 'cursor'> & {
    id: string;
    cursor?: Continuation;
    engineHash: string;
    status: 'running' | 'paused' | 'finished' | 'cancelled' | 'failed' | 'outdated';
  };
export function runPair(input: Block): Pair {
  const v1 = runOriginal({ ...input, params: approved.params });
  const v2 = runPreview(input);
  return { v1: v1.counts, v2: v2.counts, cursor: { v1: v1.cursor, v2: v2.cursor } };
}

function validate(input: unknown): Input {
  const bad = () => new ApiError(400, 'ตรวจจำนวนรอบ เดิมพัน ค่าเริ่มสุ่ม และน้ำหนักของแต่ละกลุ่ม');
  if (!input || typeof input !== 'object' || Object.keys(input).sort().join() !== 'bet,params,seed,spins')
    throw bad();
  const { spins, bet, seed, params } = input as Input;
  if (
    !sizes.includes(spins) ||
    !BET_LEVELS.some((n) => n === bet) ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    throw bad();
  try {
    return { spins, bet, seed, params: validateTriad(params) };
  } catch {
    throw bad();
  }
}

type Options = {
  engineHash: string;
  read(): PreviewJob | undefined;
  save(job: PreviewJob): void;
  run(block: Block): Promise<Pair>;
  schedule(): Promise<void> | void;
};

export const previewSchema =
  'CREATE TABLE IF NOT EXISTS triad (id INTEGER PRIMARY KEY CHECK(id=1), job TEXT NOT NULL) STRICT';
export const previewRead = 'SELECT job FROM triad WHERE id=1';
export const previewWrite = 'INSERT OR REPLACE INTO triad(id,job) VALUES (1,?)';

export function createPreview({ engineHash, read, save, run, schedule }: Options) {
  function latest() {
    const job = read();
    if (job && job.engineHash !== engineHash) return { ...job, status: 'outdated' as const };
    return job;
  }

  function view() {
    const state = latest();
    return {
      fields: triadFields,
      defaults: triadDefaults,
      bets: BET_LEVELS,
      sizes,
      blockSize,
      profile: approved,
      archive: { original, trial },
      job: state && { ...state, cursor: undefined },
    };
  }

  async function api(path: string, method: string, data?: unknown) {
    if (method === 'GET' && path === '/api/triad') return view();
    if (method !== 'POST' || !/^\/api\/triad\/(start|pause|resume|cancel)$/.test(path))
      throw new ApiError(404, 'ไม่พบคำสั่งนี้ในระบบทดลอง');
    const job = latest();
    const action = path.split('/').pop();
    if (action === 'start') {
      if (job?.status === 'running' || job?.status === 'paused')
        throw new ApiError(409, 'มีงานที่ยังไม่เสร็จ กรุณารอหรือยกเลิกงานเดิม');
      const input = validate(data);
      save({
        ...input,
        id: crypto.randomUUID(),
        engineHash,
        status: 'running',
        v1: counters(),
        v2: counters(),
      });
      await schedule();
    } else {
      if (
        !job ||
        !data ||
        typeof data !== 'object' ||
        Object.keys(data).join() !== 'id' ||
        (data as { id: string }).id !== job.id ||
        !['running', 'paused', 'failed'].includes(job.status) ||
        (action === 'pause' && job.status !== 'running') ||
        (action === 'resume' && job.status === 'running')
      )
        throw new ApiError(409, 'สถานะงานเปลี่ยนแล้ว กรุณาโหลดผลอีกครั้ง');
      job.status = action === 'pause' ? 'paused' : action === 'resume' ? 'running' : 'cancelled';
      save(job);
      if (job.status === 'running') await schedule();
    }
    return view();
  }

  // A single atomic checkpoint covers both versions. An interrupted stream
  // can be replayed with the same seed. A late result cannot replace a new job.
  async function tick() {
    const job = latest();
    if (job?.status !== 'running') return;
    const done = job.v1.spins;
    const spins = Math.min(checkpoint, job.spins - done);
    const current = () => {
      const row = latest();
      return row?.id === job.id && row.status === 'running' && row.v1.spins === done;
    };
    try {
      const part = await run({
        seed: blockSeed(job.seed, Math.floor(done / blockSize)),
        spins,
        bet: job.bet,
        params: job.params,
        cursor: job.cursor,
      });
      if (!current()) return;
      if (part.v1.spins !== spins || part.v2.spins !== spins) throw new Error('Incomplete pair');
      const v1 = combine(structuredClone(job.v1), part.v1);
      const v2 = combine(structuredClone(job.v2), part.v2);
      const finished = v1.spins === job.spins;
      const cursor = finished || v1.spins % blockSize === 0 ? undefined : part.cursor;
      save({ ...job, v1, v2, cursor, status: finished ? 'finished' : 'running' });
    } catch {
      if (current()) save({ ...job, status: 'failed' });
      return;
    }
    if (done + spins < job.spins) await schedule();
  }
  return { api, tick };
}
export type PreviewData = Awaited<ReturnType<ReturnType<typeof createPreview>['api']>>;
