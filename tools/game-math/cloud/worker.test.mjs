import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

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
    '/index.html',
    '/app.js',
    '/app.css',
    '/api/workspace',
    '/api/games/nova-ascent',
    '/api/triad',
  ]) {
    assert.equal((await get(path)).status, 401);
  }
  assert.equal((await post(route + 'approve', {})).status, 401);
  assert.equal((await post('/api/triad/start', {})).status, 401);
  assert.equal((await post('/login', { password }, 'https://other.example.org')).status, 403);
  assert.equal((await post('/login', { password: 'wrong' })).headers.get('Location'), '/login?error=1');
  cookie = '__Host-pulse_math=' + 'f'.repeat(64);
  assert.equal((await get('/api/workspace')).status, 401);
  const login = await post('/login', { password });
  assert.equal(login.status, 303);
  const header = login.headers.get('set-cookie');
  assert.match(header, /Path=\/; Secure; HttpOnly; SameSite=Strict;/);
  cookie = header.split(';')[0];
  assert.equal((await get('/app.js')).status, 200);
  const state = await (await get('/api/workspace')).json();
  assert.equal(state.game, 'nova-ascent');
  const { fingerprint, profile } = state;
  const preview = await (await get('/api/triad')).json();
  assert.equal(preview.archive.original.totals.spins, 100000000);
  assert.equal(preview.archive.trial.totals.spins, 100000000);
  const previewInput = { params: preview.defaults, spins: 10000, bet: 10, seed: 42 };
  assert.equal((await post('/api/triad/start', previewInput, 'https://other.example.org')).status, 403);
  const start = await (await post('/api/triad/start', previewInput)).json();
  assert.equal(start.job.status, 'running');
  for (let i = 0; i < 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const result = await (await get('/api/triad')).json();
    if (result.job.status === 'running') continue;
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
  assert.equal((await post('/api/logout', {})).status, 200);
  assert.equal((await get('/api/workspace')).status, 401);
});
