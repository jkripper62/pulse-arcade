import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { request, type IncomingHttpHeaders } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createAdminServer } from './http';

const password: string = randomUUID();
const api = vi.fn(async (_path: string, _method: 'GET' | 'POST', _body: unknown) => ({ ok: true }));
const files = ['/', '/login', '/login?error=1', '/login.css', '/cover.jpg', '/admin.js'];
const assets = new Map(files.map((url) => [url, { type: 'text/plain', body: url }]));
let server: ReturnType<typeof createAdminServer>;
let origin: string;

beforeEach(async () => {
  api.mockClear();
  server = createAdminServer({ password, assets, api });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a local TCP server');
  origin = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  server.close();
  server.closeAllConnections();
  await once(server, 'close');
});

function call(path: string, data?: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = request(
      origin + path,
      {
        method: data === undefined ? 'GET' : 'POST',
        headers: { origin, 'content-type': 'application/json', ...headers },
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (text) => {
          body += text;
        });
        response.on('end', () => resolve({ status: response.statusCode!, body, headers: response.headers }));
      },
    );
    req.on('error', reject);
    req.end(data);
  });
}

const login = (value = password) =>
  call('/login', new URLSearchParams({ password: value }).toString(), {
    'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
  });

async function authenticate() {
  const res = await login();
  expect(res.headers.location).toBe('/');
  const setCookie = res.headers['set-cookie']![0];
  expect(setCookie).toMatch(/HttpOnly; SameSite=Strict; Max-Age=14400/);
  expect(setCookie).not.toContain(password);
  return { cookie: setCookie.split(';')[0] };
}

describe('private game math server', () => {
  it('serves only login assets to guests and keeps application data private', async () => {
    const guest = await call('/');
    expect(guest.headers.location).toBe('/login');
    expect(guest.headers['referrer-policy']).toBe('same-origin');
    for (const path of ['/login', '/login?error=1', '/login.css', '/cover.jpg']) {
      expect((await call(path)).body).toBe(path);
    }
    for (const path of ['/admin.js', '/api/games']) {
      expect((await call(path, undefined, { cookie: 'admin=true' })).status).toBe(401);
    }
    const response = await call('/api/nova-ascent/apply', '{}');
    expect(response.status).toBe(401);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    expect(api).not.toHaveBeenCalled();
  });

  it('authenticates the form, delegates only API calls and revokes the session on logout', async () => {
    const auth = await authenticate();
    expect((await call('/admin.js', undefined, auth)).body).toBe('/admin.js');
    expect((await call('/unlisted', undefined, auth)).status).toBe(404);
    expect((await call('/api/games', undefined, auth)).status).toBe(200);
    expect(api).toHaveBeenCalledWith('/api/games', 'GET', undefined);
    const data = { spins: 10000 };
    const result = await call('/api/nova-ascent/simulate', JSON.stringify(data), auth);
    expect(api).toHaveBeenCalledWith('/api/nova-ascent/simulate', 'POST', data);
    expect(JSON.parse(result.body)).toEqual({ ok: true });
    const logout = await call('/api/logout', '{}', auth);
    expect(logout.headers['set-cookie']![0]).toContain('Max-Age=0');
    expect((await call('/api/games', undefined, auth)).status).toBe(401);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('requires the local Host and exact POST origin, even with a valid cookie', async () => {
    const auth = await authenticate();
    expect((await call('/login', undefined, { host: 'example.invalid' })).status).toBe(403);
    for (const origin of ['', 'null', 'http://127.0.0.1:1', 'https://example.invalid']) {
      expect((await call('/login', '', { origin })).status).toBe(403);
      expect((await call('/api/x', '{}', { ...auth, origin })).status).toBe(403);
    }
    expect(api).not.toHaveBeenCalled();
  });

  it('rejects oversized, invalid and non-JSON POST data before dispatch', async () => {
    const auth = await authenticate();
    expect((await call('/api/x', '"'.repeat(16385), auth)).status).toBe(413);
    expect((await call('/api/x', '{', auth)).status).toBe(400);
    expect((await call('/api/x', '{}', { ...auth, 'content-type': 'text/plain' })).status).toBe(415);
    expect(api).not.toHaveBeenCalled();
  });

  it('limits failed logins, then expires sessions on the server', async () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    for (let n = 0; n < 5; n++) {
      const res = await login('incorrect');
      expect(res.headers.location).toBe('/login?error=1');
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    expect((await login()).status).toBe(429);
    clock.mockReturnValue(now + 61000);
    const auth = await authenticate();
    clock.mockReturnValue(now + 5 * 60 * 60 * 1000);
    expect((await call('/api/games', undefined, auth)).status).toBe(401);
  });

  it('reports known API errors without exposing internal exceptions', async () => {
    const auth = await authenticate();
    api.mockRejectedValueOnce(new ApiError(409, 'conflict'));
    const response = await call('/api/x', '{}', auth);
    expect(response.status).toBe(409);
    expect(JSON.parse(response.body)).toEqual({ error: 'conflict' });
    api.mockRejectedValueOnce(new Error('private failure'));
    const failure = await call('/api/x', '{}', auth);
    expect(failure.status).toBe(500);
    expect(failure.body).not.toContain('private failure');
  });
});
