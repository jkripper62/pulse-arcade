import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { files } from './private.generated.js';

const privateAssets = Object.keys(files).filter(
  (path) => !['/login.css', '/login.html', '/cover.jpg'].includes(path),
);
const progressRoutes = ['/api/triad/progress', '/api/fusion/progress'];

test('the three page modules are separate lazy imports in the private ESM manifest', () => {
  assert.match(files['/index.html'], /type="module" src="\/app\.js"/);
  for (const page of ['FusionPreview', 'TriadPreview', 'Classic']) {
    const chunks = privateAssets.filter((path) => path.startsWith('/' + page + '-') && path.endsWith('.js'));
    assert.equal(chunks.length, 1);
    assert.ok(files['/app.js'].includes('import(".' + chunks[0] + '")'));
  }
  assert.ok(files['/fusion.css'] && files['/triad.css']);
});

test('hosted simulator gates private assets, persists only verified results and revokes access', async (t) => {
  const config = JSON.parse(readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8'));
  const password = randomBytes(24).toString('base64url');
  const bundle = await build({
    entryPoints: ['tools/game-math/cloud/worker.ts'],
    format: 'esm',
    write: false,
    bundle: true,
    external: ['cloudflare:workers'],
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: config.compatibility_date,
      durableObjects: Object.fromEntries(
        config.durable_objects.bindings.map((b) => [b.name, { className: b.class_name, useSQLite: true }]),
      ),
      ratelimits: { SIGNIN: config.ratelimits[0] },
      bindings: { ADMIN_KEY_SHA256: createHash('sha256').update(password).digest('base64') },
    }),
  );
  t.after(() => mf.dispose());
  const origin = 'https://admin.example.org';
  let cookie = '';
  const get = (path) => mf.dispatchFetch(origin + path, { headers: { cookie }, redirect: 'manual' });
  const post = (path, data, from = origin) =>
    mf.dispatchFetch(origin + path, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        cookie,
        Origin: from,
        'Content-Type': path === '/login' ? 'application/x-www-form-urlencoded' : 'application/json',
      },
      body: path === '/login' ? new URLSearchParams(data).toString() : JSON.stringify(data),
    });
  const route = '/api/games/nova-ascent/';
  assert.equal((await get('/')).headers.get('Location'), '/login');
  assert.equal((await get('/login')).status, 200);
  assert.equal((await get('/cover.jpg')).headers.get('Content-Type'), 'image/jpeg');
  for (const path of [
    ...privateAssets,
    ...progressRoutes,
    '/api/workspace',
    '/api/games/nova-ascent',
    '/api/triad',
    '/api/fusion',
    '/reports/v3.json',
  ]) {
    assert.equal((await get(path)).status, 401, path);
  }
  assert.equal((await post(route + 'approve', {})).status, 401);
  assert.equal((await post('/api/triad/start', {})).status, 401);
  assert.equal((await post('/api/fusion/start', {})).status, 401);
  assert.equal((await post('/login', { password }, 'https://other.example.org')).status, 403);
  assert.equal((await post('/login', { password: 'wrong' })).headers.get('Location'), '/login?error=1');
  cookie = '__Host-pulse_math=' + 'f'.repeat(64);
  assert.equal((await get('/api/workspace')).status, 401);
  const login = await post('/login', { password });
  assert.equal(login.status, 303);
  const header = login.headers.get('set-cookie');
  assert.match(header, /Path=\/; Secure; HttpOnly; SameSite=Strict;/);
  cookie = header.split(';')[0];
  for (const path of privateAssets) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    const mime = path.endsWith('.js') ? 'javascript' : path.endsWith('.css') ? 'css' : 'html';
    assert.equal(response.headers.get('Content-Type'), 'text/' + mime + '; charset=utf-8');
    assert.ok((await response.text()) === files[path], path);
  }
  assert.equal((await get('/Classic-missing.js')).status, 404);
  for (const path of progressRoutes) assert.equal(await (await get(path)).json(), null);
  // Re-login rotates the cookie even while the previous session is cached.
  const rotated = (await post('/login', { password })).headers.get('set-cookie').split(';')[0];
  assert.equal((await get('/app.js')).status, 401);
  cookie = rotated;
  const state = await (await get('/api/workspace')).json();
  assert.equal(state.game, 'nova-ascent');
  const { fingerprint, profile } = state;
  assert.deepEqual((await (await get('/api/workspace')).json()).history, []);
  const fusion = await (await get('/api/fusion')).json();
  assert.equal(fusion.archive.base.totals.spins, 100_000_000);
  assert.equal(fusion.archive.TRIPLE_POP.totals.spins, 1_000_000);
  assert.equal(new Set(fusion.groups.map((g) => g.section)).size, 7);
  const trial = { mode: 'base', seed: 33, bet: 10, spins: 10000, params: { ...fusion.defaults, spark: 0 } };
  assert.equal((await post('/api/fusion/start', trial, 'https://other.example.org')).status, 403);
  assert.equal((await post('/api/fusion/start', { ...trial, trial: { totalCents: 5 } })).status, 400);
  assert.equal((await post('/api/fusion/draft', trial)).status, 200);
  assert.equal((await post('/api/fusion/start', trial)).status, 200);
  for (let i = 0; i < 100; i++) {
    const progress = await (await get('/api/fusion/progress')).json();
    assert.deepEqual(Object.keys(progress).sort(), ['done', 'id', 'status', 'total']);
    if (progress.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const done = await (await get('/api/fusion')).json();
  assert.equal(done.job.status, 'finished');
  assert.deepEqual(await (await get('/api/fusion/progress')).json(), {
    id: done.job.id, status: 'finished', done: 10000, total: 10000,
  });
  assert.equal(done.history[0].trial.sparks, 0);
  assert.ok(done.history[0].current.sparks > 0);
  assert.equal(done.job.current.spins, 10000);
  assert.deepEqual(done.draft, trial);
  assert.equal('cursor' in done.job, false);
  assert.equal((await post('/api/fusion/approve', trial)).status, 404);
  assert.equal((await post('/api/fusion/publish', trial)).status, 404);
  const preview = await (await get('/api/triad')).json();
  assert.equal(preview.archive.original.totals.spins, 100000000);
  assert.equal(preview.archive.trial.totals.spins, 100000000);
  const previewInput = { params: preview.defaults, spins: 10000, bet: 10, seed: 42 };
  assert.equal((await post('/api/triad/start', previewInput, 'https://other.example.org')).status, 403);
  const start = await (await post('/api/triad/start', previewInput)).json();
  assert.equal(start.job.status, 'running');
  for (let i = 0; i < 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const progress = await (await get('/api/triad/progress')).json();
    if (progress.status === 'running') continue;
    assert.deepEqual(progress, { id: start.job.id, status: 'finished', done: 10000, total: 10000 });
    const result = await (await get('/api/triad')).json();
    assert.equal(result.job.status, 'finished');
    assert.equal(result.job.v1.spins, 10000);
    assert.equal(result.job.v2.spins, 10000);
    break;
  }
  assert.equal((await (await get('/api/triad')).json()).job.status, 'finished');
  assert.equal((await post('/api/triad/approve', { id: start.job.id })).status, 404);
  assert.deepEqual((await (await get('/api/workspace')).json()).profile, profile);
  const params = { ...profile.params, crystalPct: profile.params.crystalPct === 3 ? 2.2 : 3 };
  const payload = { fingerprint, input: { params, spins: 100000, bet: 10, seed: 42 } };
  assert.equal((await post(route + 'simulate', payload, 'https://other.example.org')).status, 403);
  const draft = await (await post(route + 'draft', payload)).json();
  assert.equal(draft.history[0].id, draft.savedId);
  assert.deepEqual((await (await get('/api/workspace')).json()).history, draft.history);
  assert.equal((await post(route + 'approve', { fingerprint, id: draft.savedId })).status, 400);
  const run = await (await post(route + 'simulate', payload)).json();
  assert.equal(run.history[0].comparison.trial.spins, 100000);
  assert.equal(run.history[0].comparison.baseline.spins, 100000);
  assert.deepEqual(run.profile, profile);
  const approval = { fingerprint, id: run.savedId };
  assert.equal((await post(route + 'approve', approval)).status, 200);
  assert.equal((await post(route + 'approve', approval)).status, 409);
  const next = await (await get('/api/workspace')).json();
  assert.equal(next.profile.version, profile.version + 1);
  assert.deepEqual(next.profile.params, params);
  assert.deepEqual(next.history.map((row) => row.kind), ['approved', 'run', 'draft']);
  assert.ok(next.history.every((row) => !row.current));
  assert.equal((await post('/api/logout', {})).status, 200);
  for (const path of [...privateAssets, ...progressRoutes, '/api/fusion'])
    assert.equal((await get(path)).status, 401, path);
  assert.equal((await get('/api/workspace')).status, 401);
});

// Run the real storage classes on an isolated SQLite Durable Object. This fixture
// is compiled only for the test and has no route or binding on the hosted Worker.
test('existing sessions migrate in place and warm polls reuse persisted rows', async (t) => {
  const config = JSON.parse(readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8'));
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { DurableObject } from 'cloudflare:workers';
        import { StudioJobs, StudioSessions, cleanSessions } from './tools/game-math/cloud/studioStorage';

        export class Fixture extends DurableObject {
          fetch() {
            const storage = this.ctx.storage;
            const db = storage.sql;
            db.exec('CREATE TABLE sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL) STRICT');
            db.exec("WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<1000) INSERT INTO sessions SELECT 's'||x,1000+x FROM n");
            const cleanup = () => {
              const cursor = db.exec(cleanSessions, 1001, 's965');
              cursor.toArray();
              return cursor.rowsRead;
            };
            const before = cleanup();
            db.exec("INSERT INTO sessions VALUES ('s1',1001),('s965',1965)");
            let queries = 0;
            let reads = 0;
            const sql = {
              exec(query, ...args) {
                const cursor = db.exec(query, ...args);
                if (!query.startsWith('SELECT')) return cursor;
                ++queries;
                const result = cursor.toArray();
                reads += cursor.rowsRead;
                return { toArray: () => result };
              }
            };
            const sessions = new StudioSessions({ sql, transactionSync: fn => storage.transactionSync(fn) });
            const plan = db.exec('EXPLAIN QUERY PLAN ' + cleanSessions, 1001, 's965').toArray();
            const after = cleanup();
            const count = db.exec('SELECT COUNT(*) AS n FROM sessions').one().n;
            const seed = new StudioJobs(sql);
            seed.save('job', { done: 1 });
            const jobs = new StudioJobs(sql);
            const first = jobs.read('job');
            first.done = 9;
            const valid = sessions.valid('s999', 1001);
            const cold = { reads, queries };
            for (let i = 0; i < 100; ++i) {
              if (!sessions.valid('s999', 1002 + i) || jobs.read('job').done !== 1)
                throw Error('warm state changed');
            }
            const warm = { reads: reads - cold.reads, queries: queries - cold.queries };
            const atExpiry = sessions.valid('s999', 1999);
            sessions.rotate('', 'original', 500000, 2000);
            sessions.rotate('original', 'long', 500000, 2000);
            const rotated = sessions.valid('original', 2000);
            const last = queries;
            const active = sessions.valid('long', 61999) && sessions.valid('long', 62000);
            const checks = queries - last;
            sessions.revoke('long');
            const revoked = sessions.valid('long', 62001);
            jobs.save('job', { done: 2 });
            const persisted = new StudioJobs(sql).read('job');
            return Response.json({ before, after, count, plan, valid, cold, warm, atExpiry, rotated, active, checks, revoked, persisted });
          }
        }
        export default { fetch(req, env) { return env.BENCH.getByName('local').fetch(req); } };
      `,
    },
    format: 'esm',
    write: false,
    bundle: true,
    external: ['cloudflare:workers'],
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: config.compatibility_date,
      durableObjects: { BENCH: { className: 'Fixture', useSQLite: true } },
    }),
  );
  t.after(() => mf.dispose());
  const response = await mf.dispatchFetch('https://fixture.example.org/');
  assert.equal(response.status, 200);
  const result = await response.json();
  t.diagnostic(`session cleanup rows read: ${result.before} -> ${result.after}. 100 warm polls: ${result.warm.reads}`);
  assert.equal(result.count, 998);
  assert.equal(result.before, 1000);
  assert.ok(result.after < 10);
  assert.ok(result.plan.some(({ detail }) => detail.includes('sessions_expires')));
  assert.equal(result.valid, true);
  assert.deepEqual(result.cold, { reads: 2, queries: 2 });
  assert.deepEqual(result.warm, { reads: 0, queries: 0 });
  assert.equal(result.atExpiry, false);
  assert.equal(result.rotated, false);
  assert.equal(result.active, true);
  assert.equal(result.checks, 1);
  assert.equal(result.revoked, false);
  assert.deepEqual(result.persisted, { done: 2 });
});
