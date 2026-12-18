import { copyFileSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Comparison, Input, Workspace } from './model';
import { games } from './registry';
import { createService, type Job } from './service';

const nova = games.get('nova-ascent')!;
const original = readFileSync(nova.file, 'utf8');
const base = JSON.parse(original).params;
const input: Input = {
  params: { ...base, crystalPct: base.crystalPct === 3 ? 2.2 : 3 },
  spins: 10_000,
  bet: 5,
  seed: 42,
};
const route = '/api/games/nova-ascent';
const other = '/api/games/second-game';
let dir: string;
let service: ReturnType<typeof createService>;
const run = vi.fn(async ({ baseline, params, spins, seed, bet }: Job): Promise<Comparison> => ({
  baseline: nova.simulate(baseline, spins, seed, bet),
  trial: nova.simulate(params, spins, seed, bet),
}));

function open(engineHash = 'engine-v1') {
  return createService({
    games: new Map([
      ['nova-ascent', { ...nova, file: join(dir, 'nova.json') }],
      ['second-game', { ...nova, title: 'Second', file: join(dir, 'second.json') }],
    ]),
    dbPath: join(dir, 'audit.sqlite'),
    operator: 'test',
    engineHash,
    run,
  });
}

beforeEach(() => {
  run.mockClear();
  dir = mkdtempSync(join(tmpdir(), 'pulse-math-test-'));
  for (const file of ['nova.json', 'second.json']) copyFileSync(nova.file, join(dir, file));
  service = open();
});

afterEach(() => {
  service.close();
  for (const file of ['audit.sqlite', 'nova.json', 'second.json']) unlinkSync(join(dir, file));
  rmdirSync(dir);
});

const workspace = (path = route) => service.api(path, 'GET', undefined) as Promise<Workspace>;
const post = (action: string, body: unknown, path = route) => service.api(`${path}/${action}`, 'POST', body);
const simulate = (fingerprint: string, trial = input) =>
  post('simulate', { fingerprint, input: trial }) as Promise<Workspace & { savedId: number }>;

describe('math revisions and approval', () => {
  it('persists drafts, isolates equal starting profiles and rejects fabricated approvals', async () => {
    const { fingerprint } = await workspace('/api/workspace');
    const draft = (await post('draft', { fingerprint, input })) as Workspace & { savedId: number };
    expect(run).not.toHaveBeenCalled();
    await expect(post('approve', { fingerprint, id: draft.savedId })).rejects.toMatchObject({ status: 400 });
    const { savedId } = await simulate(fingerprint);
    service.close();
    service = open();
    expect((await workspace()).history.map((r) => r.kind)).toEqual(['run', 'draft']);
    expect((await workspace(other)).history).toEqual([]);
    await expect(post('approve', { fingerprint, id: savedId }, other)).rejects.toMatchObject({ status: 400 });
    await expect(post('approve', { fingerprint, id: savedId, params: base })).rejects.toMatchObject({
      status: 400,
    });
    await expect(post('approve', { fingerprint, id: savedId, comparison: {} })).rejects.toMatchObject({
      status: 400,
    });
    for (const file of ['nova.json', 'second.json'])
      expect(readFileSync(join(dir, file), 'utf8')).toBe(original);
  });

  it('writes only the stored trial, audits it and requires a new simulation to restore earlier settings', async () => {
    const { profile, fingerprint } = await workspace();
    const { savedId } = await simulate(fingerprint);
    const { trial } = await run.mock.results[0].value;
    const approved = (await post('approve', { fingerprint, id: savedId })) as Workspace;
    const next = {
      version: profile.version + 1,
      params: input.params,
      sample: {
        spins: input.spins,
        bet: input.bet,
        rtpPct: +((100 * (trial.basePayout + trial.bonusPayout)) / (input.spins * input.bet)).toFixed(4),
        spinsPerEntry: +(input.spins / trial.entries).toFixed(2),
      },
    };
    expect(approved.profile).toEqual(next);
    expect(JSON.parse(readFileSync(join(dir, 'nova.json'), 'utf8'))).toEqual(next);
    expect((await workspace(other)).profile).toEqual(profile);
    expect(approved.history[0]).toMatchObject({
      kind: 'approved',
      previous: profile.params,
      version: next.version,
    });
    expect(approved.fingerprint).not.toBe(fingerprint);
    await expect(post('approve', { fingerprint, id: savedId })).rejects.toMatchObject({ status: 409 });
    await expect(post('approve', { fingerprint: approved.fingerprint, id: savedId })).rejects.toMatchObject({
      status: 400,
    });
    const restore = await simulate(approved.fingerprint, { ...input, params: approved.history[0].previous! });
    await post('approve', { fingerprint: approved.fingerprint, id: restore.savedId });
    service.close();
    service = open();
    const current = await workspace();
    expect(current.profile.params).toEqual(profile.params);
    expect(current.profile.version).toBe(profile.version + 2);
    expect(current.history.map((r) => r.kind)).toEqual(['approved', 'run', 'approved', 'run']);
  });

  it('keeps previous engine runs visible but invalid for approval', async () => {
    const { fingerprint } = await workspace();
    const { savedId } = await simulate(fingerprint);
    service.close();
    service = open('engine-v2');
    const current = await workspace();
    expect(current.history[0]).toMatchObject({ id: savedId, current: false });
    await expect(post('approve', { fingerprint, id: savedId })).rejects.toMatchObject({ status: 409 });
    await expect(post('approve', { fingerprint: current.fingerprint, id: savedId })).rejects.toMatchObject({
      status: 400,
    });
    expect(readFileSync(join(dir, 'nova.json'), 'utf8')).toBe(original);
  });

  it('discards results if an approval changes the profile while the worker is running', async () => {
    const { fingerprint } = await workspace();
    const { savedId } = await simulate(fingerprint);
    const comparison = await run.mock.results[0].value;
    let finish!: (result: Comparison) => void;
    run.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const pending = simulate(fingerprint);
    await post('approve', { fingerprint, id: savedId });
    finish(comparison);
    await expect(pending).rejects.toMatchObject({ status: 409 });
    expect((await workspace()).history.map((row) => row.kind)).toEqual(['approved', 'run']);
  });

  it('rejects unknown games, invalid input and extra fields before invoking the runner', async () => {
    const { fingerprint } = await workspace();
    await expect(workspace('/api/games/not-enabled')).rejects.toMatchObject({ status: 404 });
    for (const bad of [
      { bet: 3 },
      { spins: 9 },
      { seed: -1 },
      { seed: 2 ** 32 },
      { seed: 1.25 },
      { player: 'x' },
      { params: { ...input.params, wildPct: 0 } },
    ]) {
      await expect(post('simulate', { fingerprint, input: { ...input, ...bad } })).rejects.toMatchObject({
        status: 400,
      });
    }
    expect(run).not.toHaveBeenCalled();
    expect((await workspace()).history).toEqual([]);
  });

  it('refuses overlapping simulations and releases the lock after a worker failure', async () => {
    const { fingerprint } = await workspace();
    run.mockRejectedValueOnce(new Error('worker stopped'));
    const first = simulate(fingerprint);
    const second = simulate(fingerprint);
    await expect(first).rejects.toThrow('worker stopped');
    await expect(second).rejects.toMatchObject({ status: 409 });
    expect((await workspace()).history).toEqual([]);
    expect((await simulate(fingerprint)).history).toHaveLength(1);
  });
});
