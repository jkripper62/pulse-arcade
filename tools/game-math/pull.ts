import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { syncNova, SyncError } from './sync';

try {
  const password =
    process.env.PULSE_MATH_PASSWORD ??
    readFileSync(join(homedir(), '.pulse-arcade', 'game-math', 'admin-key.txt'), 'utf8').trim();
  const { updated, version } = await syncNova(password);
  console.log(
    `NOVA ASCENT v${version} · ${updated ? 'approved.json updated for the next build' : 'already in sync'}`,
  );
} catch (error) {
  // Never print raw response bodies, request headers or transport errors.
  console.error(
    error instanceof SyncError
      ? error.message
      : 'Sync failed. Check the admin key file, connection and checkout.',
  );
  process.exitCode = 1;
}
