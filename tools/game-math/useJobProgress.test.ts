import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchProgress } from './useJobProgress';

describe('simulator progress', () => {
  const tab = Object.assign(new EventTarget(), { hidden: false });
  let dispose: () => void;
  const fetchMock = vi.fn<typeof fetch>();
  const progress = vi.fn();
  const update = vi.fn();
  const report = vi.fn();
  const running = { id: 'A', status: 'running', done: 5, total: 10 };
  const done = { ...running, done: 10, status: 'finished' };
  const reply = (data: unknown) => fetchMock.mockResolvedValueOnce(Response.json(data));
  const paths = () => fetchMock.mock.calls.map(([url]) => url);
  const hide = (hidden: boolean) => {
    tab.hidden = hidden;
    tab.dispatchEvent(new Event('visibilitychange'));
  };
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    tab.hidden = false;
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', tab);
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('checks only visible tabs and obtains a complete view once on completion', async () => {
    reply(running);
    reply(done);
    reply({ job: done });
    tab.hidden = true;
    dispose = watchProgress('fusion', 'A', progress, update, report);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).not.toHaveBeenCalled();
    hide(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(progress).toHaveBeenCalledWith(running);
    expect(update).not.toHaveBeenCalled();
    hide(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(paths()).toEqual(['/api/fusion/progress']);
    hide(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(paths()).toEqual(['/api/fusion/progress', '/api/fusion/progress', '/api/fusion']);
    expect(update).toHaveBeenCalledExactlyOnceWith({ job: done });
  });

  it('never overlaps slow checks and ignores stale responses after leaving the page', async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise((ok) => { resolve = ok; }));
    dispose = watchProgress('triad', 'A', progress, update, report);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(paths()).toEqual(['/api/triad/progress']);
    const signal = fetchMock.mock.calls[0][1]?.signal;
    dispose();
    expect(signal?.aborted).toBe(true);
    resolve(Response.json(done));
    hide(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it('backs off on errors, then continues if the same job resumed during the snapshot', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    reply({ ...running, status: 'paused' });
    reply({ job: running });
    reply({ ...running, id: 'B' });
    reply({ job: { ...running, id: 'B' } });
    dispose = watchProgress('triad', 'A', progress, update, report);
    await vi.advanceTimersByTimeAsync(1400);
    expect(report).toHaveBeenCalledWith('offline');
    await vi.advanceTimersByTimeAsync(5999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(update).toHaveBeenCalledWith({ job: running });
    expect(report).toHaveBeenLastCalledWith('');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(update).toHaveBeenCalledTimes(2);
    expect(paths()).toEqual([
      '/api/triad/progress', '/api/triad/progress', '/api/triad',
      '/api/triad/progress', '/api/triad',
    ]);
  });
});
