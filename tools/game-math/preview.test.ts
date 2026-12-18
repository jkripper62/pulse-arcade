import { describe, expect, it } from 'vitest';
import { triadDefaults } from '../../src/games/nova-ascent/triad';
import { type Block, blockSeed, combine, maxSpins } from './comparison';
import { createPreview, runPair, type PreviewJob } from './preview';
import { simulateNova } from './nova';
import { approved } from './v1';
import original from './reports/v1.json';
import trial from './reports/v2.json';

const input = { seed: 20261230, bet: 10, spins: 10_000, params: triadDefaults };

function harness() {
  let stored: PreviewJob | undefined;
  let wakeups = 0;
  const boot = (engineHash = 'a') =>
    createPreview({
      read: () => structuredClone(stored),
      save: (job) => {
        stored = structuredClone(job);
      },
      run: async (block) => runPair(block),
      schedule: () => {
        wakeups++;
      },
      engineHash,
    });
  return { boot, wakeups: () => wakeups };
}

describe('NOVA three-reward comparison', () => {
  it('matches the V1 simulator and retains the exact RNG and both vaults over checkpoints', () => {
    const result = runPair(input);
    const reference = simulateNova(approved.params, input.spins, input.seed, input.bet);
    expect(result.v1.histogram).toEqual(reference.histogram);
    expect(result.v1.hold).toBe(reference.entries);
    expect(result.v1.baseCents).toBe(Math.round(reference.basePayout * 100));
    expect(result.v1.holdCents).toBe(Math.round(reference.bonusPayout * 100));
    const first = runPair({ ...input, spins: 5123 });
    const resumed: Block = { ...input, spins: 4877, cursor: JSON.parse(JSON.stringify(first.cursor)) };
    const second = runPair(resumed);
    expect(second.cursor).toEqual(result.cursor);
    expect(combine(first.v1, second.v1)).toEqual(result.v1);
    expect(combine(first.v2, second.v2)).toEqual(result.v2);
  });
  it('ties both historical reports to the same stakes and disjoint full streams', () => {
    // Historical values stay valid after a later revision of approved.json.
    expect(Object.keys(original.params).sort()).toEqual(Object.keys(approved.params).sort());
    expect(Object.keys(trial.params).sort()).toEqual(Object.keys(triadDefaults).sort());
    for (const report of [original, trial]) {
      const t = report.totals;
      expect(report.seed).toBe(input.seed);
      expect(report.bet).toBe(input.bet);
      expect(t.spins).toBe(maxSpins);
      expect(report.blockSize * report.blocks).toBe(t.spins);
      expect(report.streams.map((s) => s.seed)).toEqual(
        Array.from({ length: report.blocks }, (_, i) => blockSeed(report.seed, i)),
      );
      expect(
        report.streams.every((s) => s.spins === report.blockSize && s.draws < 2 ** 32 / report.blocks),
      ).toBe(true);
      expect(report.streams.reduce((n, s) => n + s.totalCents, 0)).toBe(t.totalCents);
      expect(report.streams.reduce((n, s) => n + s.draws, 0)).toBe(t.draws);
      expect(Math.max(...report.streams.map((s) => s.draws))).toBe(t.maxDraws);
      expect(t.histogram.reduce((a, b) => a + b)).toBe(t.spins);
      expect(t.baseCents + t.purpleCents + t.redCents + t.greenCents + t.holdCents).toBe(t.totalCents);
      expect(t.paid).toBe(t.spins - t.histogram[0]);
    }
  });
  it('moves to a new stream exactly once at each 10M boundary and finishes both counters at 100M', async () => {
    // Exercise all checkpoint transitions without rerunning the full archived experiment in CI.
    const sample = runPair({ ...input, spins: 1 });
    let stored: PreviewJob | undefined;
    let checkpointIndex = 0;
    let mismatch = false;
    const app = createPreview({
      engineHash: 'A',
      read: () => structuredClone(stored),
      save: (job) => {
        stored = structuredClone(job);
      },
      schedule: () => {},
      run: async ({ seed, spins, cursor }) => {
        if (
          spins !== 100_000 ||
          !!cursor !== (checkpointIndex % 100 !== 0) ||
          seed !== blockSeed(input.seed, Math.floor(checkpointIndex / 100))
        )
          mismatch = true;
        checkpointIndex++;
        return { v1: { ...sample.v1, spins }, v2: { ...sample.v2, spins }, cursor: sample.cursor };
      },
    });
    await app.api('/api/triad/start', 'POST', { ...input, spins: maxSpins });
    for (let i = 0; i < 1001; i++) await app.tick();
    expect(checkpointIndex).toBe(1000);
    expect(mismatch).toBe(false);
    expect(stored?.status).toBe('finished');
    expect(stored?.v1.spins).toBe(maxSpins);
    expect(stored?.v2.spins).toBe(maxSpins);
  });
  it('rejects forged jobs, unknown actions, approvals, stale requests and mixed engine revisions', async () => {
    const { boot } = harness();
    const { api } = boot();
    for (const invalid of [
      { id: 'forged' },
      { seed: -1 },
      { spins: maxSpins + 1 },
      { bet: 3 },
      { params: { ...input.params, prism2: 1001 } },
    ]) {
      await expect(api('/api/triad/start', 'POST', { ...input, ...invalid })).rejects.toMatchObject({
        status: 400,
      });
    }
    await expect(api('/api/triad/approve', 'POST', input)).rejects.toMatchObject({ status: 404 });
    const started = await api('/api/triad/start', 'POST', { ...input, spins: maxSpins });
    expect(started.job?.status).toBe('running');
    await expect(api('/api/triad/start', 'POST', input)).rejects.toMatchObject({ status: 409 });
    await expect(api('/api/triad/pause', 'POST', { id: 'wrong' })).rejects.toMatchObject({ status: 409 });
    expect((await boot('b').api('/api/triad', 'GET')).job?.status).toBe('outdated');
  });
  it('honors pause across restart, ignores late results and resumes deterministically', async () => {
    const { boot, wakeups } = harness();
    const app = boot();
    const { job } = await app.api('/api/triad/start', 'POST', input);
    const request = { id: job!.id };
    const inFlight = app.tick();
    await app.api('/api/triad/pause', 'POST', request);
    await inFlight;
    const next = boot();
    await next.tick();
    expect((await next.api('/api/triad', 'GET')).job?.v1.spins).toBe(0);
    await next.api('/api/triad/resume', 'POST', request);
    expect(wakeups()).toBe(2);
    await next.tick();
    const last = (await next.api('/api/triad', 'GET')).job!;
    const pair = runPair(input);
    expect(last.status).toBe('finished');
    expect(last.v1).toEqual(pair.v1);
    expect(last.v2).toEqual(pair.v2);
    expect(last.cursor).toBeUndefined();
  });
});
