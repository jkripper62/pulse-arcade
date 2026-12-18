import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { novaDefaults } from './nova';
import { syncNova } from './sync';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const base = {
  version: 1,
  params: novaDefaults,
  sample: { spins: 6_000_000, bet: 10, rtpPct: 147.2162, spinsPerEntry: 53.92 },
};
const next = {
  version: 2,
  params: { ...novaDefaults, crystalPct: 2.8 },
  sample: { spins: 100_000, bet: 5, rtpPct: 167.2, spinsPerEntry: 42.38 },
};
const original = JSON.stringify(base, null, 2) + '\n';
const origin = 'https://pulse-arcade-math.booktoborkor.workers.dev';
const password = 'test-only+form=encoding';
const cookie = '__Host-pulse_math=mock-session';
const session = cookie + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=14400';
const request = vi.fn<typeof fetch>();
let root: string;
let file: string;

function login(value = session, location = '/') {
  return new Response(null, { status: 303, headers: { location, 'set-cookie': value } });
}

function responses(workspace: unknown) {
  request
    .mockResolvedValueOnce(login())
    .mockResolvedValueOnce(Response.json(workspace))
    .mockResolvedValueOnce(Response.json({ ok: true }));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nova-pull-'));
  file = join(root, 'src/games/nova-ascent/approved.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, original);
  vi.mocked(execFileSync).mockReset().mockReturnValue(original);
  vi.stubGlobal('fetch', request.mockReset());
});

afterEach(() => {
  vi.unstubAllGlobals();
  unlinkSync(file);
  for (const dir of ['src/games/nova-ascent', 'src/games', 'src', '']) rmdirSync(join(root, dir));
});

describe('hosted NOVA profile sync', () => {
  it('downloads only the approved profile from the pinned origin and closes its session', async () => {
    responses({ game: 'nova-ascent', profile: next, history: [{ kind: 'draft', params: novaDefaults }] });
    await expect(syncNova(password, root)).resolves.toEqual({ updated: true, version: 2 });
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      origin + '/login',
      origin + '/api/workspace',
      origin + '/api/logout',
    ]);
    const [loginRequest, read, logout] = request.mock.calls.map(([, init]) => init!);
    expect(loginRequest).toMatchObject({
      method: 'POST',
      redirect: 'manual',
      headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(loginRequest.body?.toString()).toBe(new URLSearchParams({ password }).toString());
    expect(read).toMatchObject({ redirect: 'error', headers: { Cookie: cookie, Origin: origin } });
    expect(logout).toMatchObject({
      redirect: 'error',
      method: 'POST',
      body: '{}',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
    });
    expect(readFileSync(file, 'utf8')).toBe(JSON.stringify(next, null, 2) + '\n');
  });

  it('rejects redirects, missing sessions and malformed cookies before fetching data', async () => {
    for (const response of [
      login(session, 'https://elsewhere.invalid/'),
      new Response(null, { status: 303, headers: { location: '/' } }),
      login(cookie + '; Path=/; HttpOnly; SameSite=Strict'),
      login(session + '; Domain=example.com'),
      login(session.replace('mock-session', '')),
    ]) {
      request.mockClear().mockResolvedValueOnce(response);
      await expect(syncNova(password, root)).rejects.toThrow(/login failed/);
      expect(request).toHaveBeenCalledTimes(1);
    }
    expect(readFileSync(file, 'utf8')).toBe(original);
  });

  it('rejects other games and invalid approved data and still signs out', async () => {
    for (const row of [
      { game: 'other', profile: next },
      { profile: { ...next, extra: true } },
      { profile: { ...next, version: 1.5 } },
      { profile: { ...next, params: { ...next.params, crystalPct: 50 } } },
      { profile: { ...next, sample: { ...next.sample, bet: 3 } } },
      { profile: { ...next, sample: { ...next.sample, spinsPerEntry: 0.5 } } },
      { profile: { ...next, sample: { ...next.sample, extra: 'secret' } } },
    ]) {
      responses({ game: 'nova-ascent', ...row });
      await expect(syncNova(password, root)).rejects.toThrow();
      expect(request.mock.calls.at(-1)?.[0]).toBe(origin + '/api/logout');
      expect(readFileSync(file, 'utf8')).toBe(original);
    }
  });

  it('skips matching data and refuses conflicts, downgrades and dirty files', async () => {
    responses({ game: 'nova-ascent', profile: base });
    await expect(syncNova(password, root)).resolves.toEqual({ updated: false, version: 1 });
    responses({ game: 'nova-ascent', profile: { ...next, version: 1 } });
    await expect(syncNova(password, root)).rejects.toThrow(/conflicts/);
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify(next));
    responses({ game: 'nova-ascent', profile: next });
    await expect(syncNova(password, root)).rejects.toThrow(/Local edits/);
    expect(readFileSync(file, 'utf8')).toBe(original);
    writeFileSync(file, JSON.stringify(next));
    responses({ game: 'nova-ascent', profile: base });
    await expect(syncNova(password, root)).rejects.toThrow(/older/);
    expect(readFileSync(file, 'utf8')).toBe(JSON.stringify(next));
  });

  it('leaves local changes made during the download intact', async () => {
    const changed = original + '\n';
    request
      .mockResolvedValueOnce(login())
      .mockImplementationOnce(async () => {
        writeFileSync(file, changed);
        return Response.json({ game: 'nova-ascent', profile: next });
      })
      .mockResolvedValueOnce(Response.json({ ok: true }));
    await expect(syncNova(password, root)).rejects.toThrow(/Local edits/);
    expect(readFileSync(file, 'utf8')).toBe(changed);
  });
});
