import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validateProfile } from './core';
import { spinOptions, type Profile, type Workspace } from './model';
import { games } from './registry';
import { replaceProfile } from './service';

// The admin credential must never follow a redirect or a project setting.
const origin = 'https://pulse-arcade-math.booktoborkor.workers.dev';
const game = 'nova-ascent';
const nova = games.get(game)!;

export class SyncError extends Error {}

function checkedProfile(input: Profile) {
  try {
    const profile = validateProfile(nova, input);
    const { sample } = profile;
    if (
      Object.keys(profile).length !== 3 ||
      Object.keys(sample).length !== 4 ||
      !(spinOptions.includes(sample.spins) || sample.spins === 6_000_000) ||
      sample.spinsPerEntry < 1 ||
      sample.spinsPerEntry > sample.spins
    )
      throw new Error();
    return profile;
  } catch {
    throw new SyncError('Invalid approved NOVA ASCENT profile.');
  }
}

async function hostedProfile(password: string) {
  if (password.trim().length < 16) throw new SyncError('Check the simulator admin key.');
  const login = await fetch(origin + '/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password }),
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });
  const cookies = login.headers.getSetCookie().filter((line) => line.startsWith('__Host-pulse_math='));
  const [cookie, ...attributes] = (cookies[0] ?? '').split(';').map((s) => s.trim());
  const flags = attributes.map((s) => s.toLowerCase());
  if (
    login.status !== 303 ||
    login.headers.get('location') !== '/' ||
    cookies.length !== 1 ||
    !/^__Host-pulse_math=[A-Za-z0-9._~+/=-]+$/.test(cookie) ||
    !['secure', 'httponly', 'samesite=strict', 'path=/'].every((flag) => flags.includes(flag)) ||
    flags.some((flag) => flag.startsWith('domain='))
  ) {
    throw new SyncError('Simulator login failed. Check the admin key and hosted session settings.');
  }
  const headers = { Origin: origin, Cookie: cookie };
  try {
    const response = await fetch(origin + '/api/workspace', {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new SyncError('Could not read the hosted simulator workspace.');
    const workspace: Workspace = await response.json();
    if (workspace?.game !== game) throw new SyncError('Unexpected simulator game.');
    return checkedProfile(workspace.profile);
  } finally {
    const logout = await fetch(origin + '/api/logout', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!logout.ok) throw new SyncError('Simulator sign-out failed. No local changes made.');
  }
}

export async function syncNova(password: string, root = process.cwd()) {
  const file = join(root, nova.file);
  const before = readFileSync(file, 'utf8');
  const local = checkedProfile(JSON.parse(before));
  const remote = await hostedProfile(password);
  if (isDeepStrictEqual(local, remote)) return { version: local.version, updated: false };
  if (remote.version <= local.version) {
    throw new SyncError('Hosted profile is older or conflicts with the local version. Review approved.json.');
  }

  // Compare against HEAD, including staged edits. Recheck after network I/O.
  const committed = execFileSync('git', ['show', 'HEAD:' + nova.file], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (
    before.replaceAll('\r\n', '\n') !== committed.replaceAll('\r\n', '\n') ||
    readFileSync(file, 'utf8') !== before
  ) {
    throw new SyncError('Local edits to approved.json detected. Review them before syncing.');
  }
  replaceProfile(file, JSON.stringify(remote, null, 2) + '\n');
  return { version: remote.version, updated: true };
}
