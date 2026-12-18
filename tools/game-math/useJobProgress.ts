import { useEffect, useState } from 'react';
import { message, request } from './api';
import type { JobProgress } from './progress';

type Page = 'fusion' | 'triad';
type View = { job?: { id: string; status: string } };

// Keep the counter independent of the last complete snapshot. In particular,
// never divide old totals by a new spin count when displaying RTP.
export function useJobProgress<T extends View>(
  page: Page,
  runningId: string | undefined,
  snapshot: number,
  busy: boolean,
  update: (view: T) => void,
  report: (error: string) => void,
) {
  const [progress, setProgress] = useState<JobProgress>(null);
  useEffect(() => {
    // Pause writes cancel pending checks without rewinding the visible count.
    if (!runningId || busy) return;
    return watchProgress(page, runningId, setProgress, update, report);
  }, [page, runningId, busy, update, report]);
  return progress && progress.id === runningId ? Math.max(snapshot, progress.done) : snapshot;
}

export function watchProgress<T extends View>(
  page: Page,
  runningId: string,
  progress: (value: JobProgress) => void,
  update: (view: T) => void,
  report: (error: string) => void,
) {
  let timer: number | undefined;
  let pending: AbortController | undefined;
  let failures = 0;
  let finished = false;

  function stop() {
    window.clearTimeout(timer);
    pending?.abort();
    pending = undefined;
  }

  async function refresh() {
    if (document.hidden || pending || finished) return;
    pending = new AbortController();
    const { signal } = pending;
    try {
      const state = await request<JobProgress>(page + '/progress', undefined, signal);
      if (signal.aborted) return;
      if (state?.id === runningId && state.status === 'running') {
        progress(state);
      } else {
        const view = await request<T>(page, undefined, signal);
        if (signal.aborted) return;
        // A second admin may have resumed the same job during the snapshot request.
        finished = view.job?.id !== runningId || view.job.status !== 'running';
        update(view);
      }
      failures = 0;
      report('');
    } catch (error) {
      if (!signal.aborted) {
        ++failures;
        report(message(error));
      }
    } finally {
      if (!signal.aborted) {
        pending = undefined;
        if (!finished && !document.hidden)
          timer = window.setTimeout(refresh, Math.min(30_000, 3000 * 2 ** failures));
      }
    }
  }

  function visibility() {
    stop();
    if (!document.hidden) void refresh();
  }
  if (!document.hidden) timer = window.setTimeout(refresh, 1400);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    finished = true;
    stop();
    document.removeEventListener('visibilitychange', visibility);
  };
}
