import type { PreviewJob } from './preview';
import type { Study } from './v3/service';

// Polling must never send an engine cursor, a draft or a partial payout report.
export function jobProgress(job: PreviewJob | Study | undefined, engine: string) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.engineHash === engine ? job.status : ('outdated' as const),
    done: 'current' in job ? job.current.spins : job.v1.spins,
    total: job.spins,
  };
}

export type JobProgress = ReturnType<typeof jobProgress>;
