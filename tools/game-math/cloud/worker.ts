import { DurableObject } from 'cloudflare:workers';
import type { SubtleCrypto as WorkerCrypto } from '@cloudflare/workers-types';
import { ApiError, createMathApi, type Job } from '../core';
import { sameParams, type Input, type Result } from '../model';
import { games } from '../registry';
import { HostedStore } from './store';
import { StudioJobs, StudioSessions } from './studioStorage';
import { jobProgress } from '../progress';
import { createFusion, runFusion, type FusionBlock, type FusionPair } from '../v3/service';
import { files, previewHash, fusionHash } from './private.generated.js';
import { createPreview, runPair } from '../preview';
import type { Block } from '../comparison';

const sessionSeconds = 4 * 60 * 60;
const sessionName = '__Host-pulse_math';
const encoder = new TextEncoder();
const sha256 = (text: string) => crypto.subtle.digest('SHA-256', encoder.encode(text));
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

function protect(response: Response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('Referrer-Policy', 'same-origin');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Strict-Transport-Security', 'max-age=31536000');
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self'; connect-src 'self'",
  );
  return new Response(response.body, { status: response.status, headers });
}

function redirect(path: string) {
  return new Response(null, { status: 303, headers: { Location: path } });
}

let cover: Uint8Array<ArrayBuffer> | undefined;
function decodeCover() {
  if (cover) return cover;
  const binary = atob(files['/cover.jpg']);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return (cover = bytes);
}

function asset(path: string) {
  // Only exact paths from the private build manifest can be served.
  if (!Object.hasOwn(files, path)) throw new ApiError(404, 'ไม่พบหน้า');
  const type = path.endsWith('.js')
    ? 'text/javascript; charset=utf-8'
    : path.endsWith('.css')
      ? 'text/css; charset=utf-8'
      : path === '/cover.jpg'
        ? 'image/jpeg'
        : 'text/html; charset=utf-8';
  const content = path === '/cover.jpg' ? decodeCover() : files[path];
  return new Response(content, { headers: { 'Content-Type': type } });
}

async function body(req: Request, type: string) {
  if (req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== type) {
    throw new ApiError(415, 'รูปแบบข้อมูลไม่ถูกต้อง');
  }
  const limit = 16384;
  const reader = req.body?.getReader();
  if (!reader) throw new ApiError(400, 'ไม่มีข้อมูล');
  const bytes = new Uint8Array(limit);
  let offset = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if (part.value.byteLength + offset > limit) {
      void reader.cancel();
      throw new ApiError(413, 'ข้อมูลมีขนาดใหญ่เกินไป');
    }
    bytes.set(part.value, offset);
    offset += part.value.byteLength;
  }
  return new TextDecoder().decode(bytes.subarray(0, offset));
}

// Only the studio can address a runner. No public request can start a batch,
// supply counters, advance an RNG stream, or provide results for approval.
export class MathRunner extends DurableObject<Env> {
  private stream?: Generator<void, Result, void>;

  fusion(block: FusionBlock): FusionPair {
    return runFusion(block);
  }

  pair(block: Block) {
    return runPair(block);
  }

  step(start?: Input & { game: string }): Result | null {
    if (start) {
      if (this.stream) throw new Error('Batch already started');
      this.stream = games.get(start.game)!.batches(start.params, start.spins, start.seed, start.bet, 50_000);
    }
    if (!this.stream) throw new Error('Interrupted simulation');
    const result = this.stream.next();
    if (!result.done) return null;
    this.stream = undefined;
    return result.value;
  }
}

export class MathStudio extends DurableObject<Env> {
  private api: ReturnType<typeof createMathApi>;
  private fusion: ReturnType<typeof createFusion>;
  private preview: ReturnType<typeof createPreview>;
  private readonly jobs: StudioJobs;
  private readonly sessions: StudioSessions;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sessions = new StudioSessions(ctx.storage);
    this.jobs = new StudioJobs(ctx.storage.sql);
    this.api = createMathApi({ games, store: new HostedStore(ctx.storage), run: (job) => this.compare(job) });
    this.fusion = createFusion({
      engineHash: fusionHash,
      read: (key) => this.jobs.read(key),
      save: (key, data) => this.jobs.save(key, data),
      run: async (block) => env.RUNNERS.getByName('private-fusion').fusion(block),
      schedule: () => ctx.storage.setAlarm(Date.now() + 150),
    });
    this.preview = createPreview({
      engineHash: previewHash,
      read: () => this.jobs.read('triad'),
      save: (job) => this.jobs.save('triad', job),
      run: async (block) => env.RUNNERS.getByName('private-triad').pair(block),
      schedule: () => ctx.storage.setAlarm(Date.now() + 150),
    });
  }

  async alarm() {
    await Promise.all([this.preview.tick(), this.fusion.tick()]);
  }

  private async compare({ game, params, spins, seed, bet, baseline }: Job) {
    const runner = this.env.RUNNERS.get(this.env.RUNNERS.newUniqueId());
    const run = async (values: Input['params']) => {
      let result = await runner.step({ game, params: values, spins, seed, bet });
      while (!result) result = await runner.step();
      return result;
    };
    const base = await run(baseline);
    const trial = sameParams(baseline, params) ? base : await run(params);
    return { baseline: base, trial };
  }

  private async route(req: Request) {
    const path = new URL(req.url).pathname;
    const secret = this.env.ADMIN_KEY_SHA256;
    const digest = async (id: string) => hex(await sha256(secret + ':' + id));
    const token = req.headers
      .get('Cookie')
      ?.split(/;\s*/)
      .find((c) => c.startsWith(sessionName + '='))
      ?.slice(sessionName.length + 1);
    const old = token && /^[a-f0-9]{64}$/.test(token) ? await digest(token) : '';
    const setCookie = (token: string, age: number) =>
      sessionName + '=' + token + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + age;

    if (req.method === 'POST' && path === '/login') {
      const form = new URLSearchParams(await body(req, 'application/x-www-form-urlencoded'));
      const candidate = await sha256(form.get('password') ?? '');
      const expected = Uint8Array.from(atob(secret), (c) => c.charCodeAt(0));
      const subtle = crypto.subtle as SubtleCrypto & Pick<WorkerCrypto, 'timingSafeEqual'>;
      if (!subtle.timingSafeEqual(candidate, expected)) return redirect('/login?error=1');
      const id = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
      const hashed = await digest(id);
      const now = Date.now();
      this.sessions.rotate(old, hashed, now + 1000 * sessionSeconds, now);
      const previewHost = new URL(req.url).hostname.startsWith('pulse-arcade-math-preview.');
      const res = redirect(previewHost ? '/#triad' : '/');
      res.headers.set('Set-Cookie', setCookie(id, sessionSeconds));
      return res;
    }
    const signedIn = () => this.sessions.valid(old, Date.now());
    if (!signedIn()) {
      if (req.method === 'GET' && path === '/') return redirect('/login');
      throw new ApiError(401, 'กรุณาเข้าสู่ระบบอีกครั้ง');
    }
    if (req.method === 'GET' && !path.startsWith('/api/')) return asset(path === '/' ? '/index.html' : path);
    let data: unknown;
    if (req.method === 'POST') {
      const raw = await body(req, 'application/json');
      if (!signedIn()) throw new ApiError(401, 'กรุณาเข้าสู่ระบบอีกครั้ง');
      try {
        data = JSON.parse(raw);
      } catch {
        throw new ApiError(400, 'ข้อมูล JSON ไม่ถูกต้อง');
      }
      if (path === '/api/logout') {
        this.sessions.revoke(old);
        return Response.json({ ok: true }, { headers: { 'Set-Cookie': setCookie('', 0) } });
      }
    }
    if (req.method === 'GET' && path === '/api/fusion/progress')
      return Response.json(jobProgress(this.jobs.read('job'), fusionHash));
    if (req.method === 'GET' && path === '/api/triad/progress')
      return Response.json(jobProgress(this.jobs.read('triad'), previewHash));
    if (path.startsWith('/api/fusion')) return Response.json(await this.fusion.api(path, req.method, data));
    if (path.startsWith('/api/triad')) return Response.json(await this.preview.api(path, req.method, data));
    return Response.json(await this.api(path, req.method === 'POST' ? 'POST' : 'GET', data));
  }

  async fetch(req: Request) {
    try {
      return await this.route(req);
    } catch (e) {
      if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
      return Response.json({ error: 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง' }, { status: 500 });
    }
  }
}

async function dispatch(req: Request, env: Env) {
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    return new Response(null, { status: 403 });
  }
  if (!/^[a-zA-Z0-9+/]{43}=$/.test(env.ADMIN_KEY_SHA256 ?? '')) return new Response(null, { status: 503 });
  if (!['GET', 'POST'].includes(req.method)) return new Response(null, { status: 405 });
  if (req.method === 'POST') {
    if (req.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
    if (url.pathname === '/login') {
      const { success } = await env.SIGNIN.limit({
        key: 'math:' + (req.headers.get('CF-Connecting-IP') ?? 'local'),
      });
      if (!success)
        return new Response('กรุณารอ 1 นาทีแล้วลองอีกครั้ง', { status: 429, headers: { 'Retry-After': '60' } });
    }
  } else {
    if (url.pathname === '/login') {
      const html = files['/login.html'].replace(
        '<!--error-->',
        url.searchParams.get('error') === '1' ? '<p role="alert">รหัสไม่ถูกต้อง ลองอีกครั้ง</p>' : '',
      );
      return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    if (url.pathname === '/login.css' || url.pathname === '/cover.jpg') return asset(url.pathname);
  }
  if (
    url.pathname !== '/login' &&
    !/(?:^|;\s*)__Host-pulse_math=[a-f0-9]{64}(?:;|$)/.test(req.headers.get('Cookie') ?? '')
  ) {
    if (req.method === 'GET' && url.pathname === '/') return redirect('/login');
    return Response.json({ error: 'กรุณาเข้าสู่ระบบอีกครั้ง' }, { status: 401 });
  }
  return env.STUDIO.getByName('private-studio').fetch(req);
}

export default {
  async fetch(req: Request, env: Env) {
    try {
      return protect(await dispatch(req, env));
    } catch {
      return protect(Response.json({ error: 'เซิร์ฟเวอร์ไม่พร้อม กรุณาลองอีกครั้ง' }, { status: 503 }));
    }
  },
};
