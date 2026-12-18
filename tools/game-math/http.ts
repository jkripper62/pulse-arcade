import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { ApiError } from './core';

export { ApiError } from './core';

interface AdminOptions {
  password: string;
  assets: ReadonlyMap<string, { type: string; body: Uint8Array | string }>;
  api: (path: string, method: 'GET' | 'POST', body: unknown) => Promise<unknown>;
}

const sessionSeconds = 4 * 60 * 60;
const publicFiles = new Set(['/login', '/login?error=1', '/login.css', '/cover.jpg']);
const digest = (text: string) => createHash('sha256').update(text).digest();

async function readBody(req: IncomingMessage, type: string) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== type) {
    throw new ApiError(415, 'รูปแบบข้อมูลไม่ถูกต้อง');
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 16384) throw new ApiError(413, 'ข้อมูลมีขนาดใหญ่เกินไป');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function json(res: ServerResponse, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(body);
}

export function createAdminServer({ password, assets, api }: AdminOptions) {
  if (!password.trim()) throw new Error('Missing admin password');
  const expected = digest(password);
  const sessions = new Map<string, number>();
  let failures: number[] = [];

  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'none'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "style-src-attr 'unsafe-inline'",
        "img-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
      ].join('; '),
    );
    try {
      const { method, url = '' } = req;
      const host = `127.0.0.1:${req.socket.localPort}`;
      if (
        req.socket.remoteAddress !== '127.0.0.1' ||
        req.headers.host !== host ||
        req.headersDistinct.host?.length !== 1
      ) {
        throw new ApiError(403, 'เปิดผ่านที่อยู่ของเซิร์ฟเวอร์บนเครื่องเท่านั้น');
      }
      if (method !== 'GET' && method !== 'POST') throw new ApiError(405, 'ไม่รองรับคำขอนี้');
      if (method === 'POST' && req.headers.origin !== `http://${host}`) {
        throw new ApiError(403, 'แหล่งที่มาของคำขอไม่ถูกต้อง');
      }

      const key = `pulse_math_${req.socket.localPort}=`;
      const token =
        req.headers.cookie
          ?.split(/;\s*/)
          .find((item) => item.startsWith(key))
          ?.slice(key.length) ?? '';
      const setSession = (value: string, age: number) =>
        res.setHeader('Set-Cookie', `${key}${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}`);

      if (method === 'POST' && url === '/login') {
        const form = new URLSearchParams(await readBody(req, 'application/x-www-form-urlencoded'));
        const now = Date.now();
        failures = failures.filter((t) => now - t < 60000);
        if (failures.length >= 5) {
          res.setHeader('Retry-After', '60');
          throw new ApiError(429, 'กรอกรหัสผิดหลายครั้ง กรุณารอ 1 นาทีแล้วลองใหม่');
        }
        if (!timingSafeEqual(digest(form.get('password') ?? ''), expected)) {
          failures.push(now);
          return res.writeHead(303, { Location: '/login?error=1' }).end();
        }
        failures = [];
        sessions.delete(token);
        for (const [id, expiry] of sessions) if (expiry <= now) sessions.delete(id);
        const id = randomBytes(32).toString('hex');
        sessions.set(id, now + sessionSeconds * 1000);
        setSession(id, sessionSeconds);
        return res.writeHead(303, { Location: '/' }).end();
      }

      if (!(method === 'GET' && publicFiles.has(url)) && (sessions.get(token) ?? 0) <= Date.now()) {
        if (method === 'GET' && url === '/') return res.writeHead(303, { Location: '/login' }).end();
        throw new ApiError(401, 'กรุณาเข้าสู่ระบบอีกครั้ง');
      }

      if (url.startsWith('/api/')) {
        let body: unknown;
        if (method === 'POST') {
          const text = await readBody(req, 'application/json');
          try {
            body = JSON.parse(text);
          } catch {
            throw new ApiError(400, 'ข้อมูล JSON ไม่ถูกต้อง');
          }
          if (url === '/api/logout') {
            sessions.delete(token);
            setSession('', 0);
            return json(res, 200, { ok: true });
          }
        }
        return json(res, 200, await api(url, method, body));
      }
      const file = assets.get(url);
      if (method !== 'GET' || !file) throw new ApiError(404, 'ไม่พบหน้าที่ต้องการ');
      res.writeHead(200, { 'Content-Type': file.type }).end(file.body);
    } catch (error) {
      req.resume();
      if (error instanceof ApiError) return json(res, error.status, { error: error.message });
      json(res, 500, { error: 'เซิร์ฟเวอร์ไม่สามารถดำเนินการได้' });
    }
  });
}
