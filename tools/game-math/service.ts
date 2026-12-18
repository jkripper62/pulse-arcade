import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { checkCurrent, createMathApi, validateProfile, type Job, type MathStore } from './core';
import type { Comparison } from './model';
import type { GameAdapter } from './registry';

export type { Job } from './core';

type Options = {
  games: Map<string, GameAdapter>;
  dbPath: string;
  engineHash: string;
  operator: string;
  run: (job: Job) => Promise<Comparison>;
};

function loadProfile(adapter: GameAdapter, engineHash: string) {
  const raw = readFileSync(adapter.file, 'utf8');
  const profile = validateProfile(adapter, JSON.parse(raw));
  const fingerprint = createHash('sha256').update(engineHash).update(raw).digest('hex');
  return { profile, fingerprint, raw };
}

export function replaceProfile(file: string, raw: string) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, raw, { flag: 'wx', flush: true });
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

// Audit records and unapproved profiles live outside the game checkout.
export function createService({ games, dbPath, engineHash, operator, run }: Options) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS revisions (
      id INTEGER PRIMARY KEY, game TEXT NOT NULL, operator TEXT NOT NULL,
      fingerprint TEXT NOT NULL, data TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS game_history ON revisions(game,id);
  `);
  const insert = db.prepare('INSERT INTO revisions(game,operator,fingerprint,data) VALUES (?,?,?,?)');
  const history = db.prepare(
    'SELECT id,fingerprint,data FROM revisions WHERE game=? ORDER BY id DESC LIMIT 50',
  );
  const find = db.prepare('SELECT data FROM revisions WHERE game=? AND fingerprint=? AND id=?');

  const store: MathStore = {
    read(game) {
      return loadProfile(games.get(game)!, engineHash);
    },
    history(game, fingerprint) {
      return history.all(game).map((row) => ({
        ...JSON.parse(String(row.data)),
        id: Number(row.id),
        current: row.fingerprint === fingerprint,
      }));
    },
    find(game, fingerprint, id) {
      const row = find.get(game, fingerprint, id);
      return row && JSON.parse(String(row.data));
    },
    save(game, fingerprint, data) {
      checkCurrent(this.read(game).fingerprint, fingerprint);
      return Number(insert.run(game, operator, fingerprint, JSON.stringify(data)).lastInsertRowid);
    },
    approve(game, fingerprint, next, data) {
      const adapter = games.get(game)!;
      const updated = JSON.stringify(next, null, 2) + '\n';
      let backup: string | undefined;
      db.exec('BEGIN IMMEDIATE');
      try {
        const current = loadProfile(adapter, engineHash);
        checkCurrent(current.fingerprint, fingerprint);
        insert.run(game, operator, fingerprint, JSON.stringify(data));
        replaceProfile(adapter.file, updated);
        backup = current.raw;
        db.exec('COMMIT');
      } catch (error) {
        try {
          if (backup && readFileSync(adapter.file, 'utf8') === updated) replaceProfile(adapter.file, backup);
        } finally {
          if (db.isTransaction) db.exec('ROLLBACK');
        }
        throw error;
      }
    },
  };

  return { api: createMathApi({ games, store, run }), close: () => db.close() };
}
