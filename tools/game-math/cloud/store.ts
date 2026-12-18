import approved from '../../../src/games/nova-ascent/approved.json';
import { checkCurrent, validateProfile, type MathStore, type StoredRevision } from '../core';
import type { Profile, Revision } from '../model';
import { games } from '../registry';
import { engineHash } from './private.generated.js';

// Only the first start seeds the hosted profile. Redeploying code must never
// overwrite an operator's approvals, nor let another title read their history.
export class HostedStore implements MathStore {
  private sql: SqlStorage;
  constructor(private storage: DurableObjectStorage) {
    this.sql = storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS profiles (game TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS revisions (
        id INTEGER PRIMARY KEY, game TEXT NOT NULL, fingerprint TEXT NOT NULL, data TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS game_history ON revisions(game,id);
    `);
    this.sql.exec(
      'INSERT OR IGNORE INTO profiles(game,data) VALUES (?,?)',
      'nova-ascent',
      JSON.stringify(approved),
    );
  }

  read(game: string) {
    const row = this.sql.exec<{ data: string }>('SELECT data FROM profiles WHERE game=?', game).one();
    const profile = validateProfile(games.get(game)!, JSON.parse(row.data));
    return { profile, fingerprint: engineHash + '-' + game + '-' + profile.version };
  }

  history(game: string, fingerprint: string): Revision[] {
    return this.sql
      .exec<{ id: number; fingerprint: string; data: string }>(
        'SELECT id,fingerprint,data FROM revisions WHERE game=? ORDER BY id DESC LIMIT 50',
        game,
      )
      .toArray()
      .map((row) => ({
        ...JSON.parse(row.data),
        id: row.id,
        current: row.fingerprint === fingerprint,
      }));
  }

  find(game: string, fingerprint: string, id: number): StoredRevision | undefined {
    const [row] = this.sql
      .exec<{ data: string }>(
        'SELECT data FROM revisions WHERE game=? AND fingerprint=? AND id=?',
        game,
        fingerprint,
        id,
      )
      .toArray();
    return row ? JSON.parse(row.data) : undefined;
  }

  save(game: string, fingerprint: string, data: StoredRevision) {
    checkCurrent(this.read(game).fingerprint, fingerprint);
    return this.sql
      .exec<{ id: number }>(
        'INSERT INTO revisions(game,fingerprint,data) VALUES (?,?,?) RETURNING id',
        game,
        fingerprint,
        JSON.stringify(data),
      )
      .one().id;
  }

  approve(game: string, fingerprint: string, next: Profile, data: StoredRevision) {
    this.storage.transactionSync(() => {
      this.save(game, fingerprint, data);
      this.sql.exec('UPDATE profiles SET data=? WHERE game=?', JSON.stringify(next), game);
    });
  }
}
