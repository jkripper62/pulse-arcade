import { previewRead, previewSchema, previewWrite } from '../preview';
import { fusionRead, fusionSchema, fusionWrite } from '../v3/service';

// MathStudio is the single owner of these four rows. Retain serialized copies
// so a pause or cancel cannot mutate the checkpoint before its SQL write.
type Key = 'job' | 'draft' | 'history' | 'triad';

export class StudioJobs {
  private readonly rows = new Map<Key, string | undefined>();

  constructor(private readonly sql: SqlStorage) {
    sql.exec(previewSchema);
    sql.exec(fusionSchema);
  }

  read<T>(key: Key): T | undefined {
    if (!this.rows.has(key)) {
      const raw = key === 'triad'
        ? this.sql.exec<{ job: string }>(previewRead).toArray()[0]?.job
        : this.sql.exec<{ data: string }>(fusionRead, key).toArray()[0]?.data;
      this.rows.set(key, raw);
    }
    const raw = this.rows.get(key);
    return raw === undefined ? undefined : JSON.parse(raw);
  }

  save(key: Key, value: unknown) {
    const raw = JSON.stringify(value);
    if (key === 'triad') this.sql.exec(previewWrite, raw);
    else this.sql.exec(fusionWrite, key, raw);
    this.rows.set(key, raw);
  }
}

export const sessionSchema = `
  CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL) STRICT;
  CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
`;
export const cleanSessions = 'DELETE FROM sessions WHERE expires<=? OR digest=?';

// Every private request reaches the same object. Only cache successful
// lookups, bound their lifetime by the actual expiry and invalidate on revoke.
export class StudioSessions {
  private readonly verified = new Map<string, number>();

  constructor(private readonly storage: DurableObjectStorage) {
    storage.sql.exec(sessionSchema);
  }

  private remember(digest: string, expires: number, now: number) {
    if (this.verified.size >= 256) this.verified.clear();
    this.verified.set(digest, Math.min(expires, now + 60_000));
  }

  rotate(old: string, digest: string, expires: number, now: number) {
    this.storage.transactionSync(() => {
      this.storage.sql.exec(cleanSessions, now, old);
      this.storage.sql.exec('INSERT INTO sessions(digest,expires) VALUES (?,?)', digest, expires);
    });
    this.verified.delete(old);
    this.remember(digest, expires, now);
  }

  valid(digest: string, now: number) {
    if (!digest) return false;
    if ((this.verified.get(digest) ?? 0) > now) return true;
    const [row] = this.storage.sql.exec<{ expires: number }>(
      'SELECT expires FROM sessions WHERE digest=? AND expires>?', digest, now,
    ).toArray();
    if (!row) return false;
    this.remember(digest, row.expires, now);
    return true;
  }

  revoke(digest: string) {
    this.verified.delete(digest);
    this.storage.sql.exec('DELETE FROM sessions WHERE digest=?', digest);
  }
}
