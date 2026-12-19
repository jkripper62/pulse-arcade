import type { RocketPass } from '../nova-ascent/prismMotion';
import type { RocketId } from '../triple-rocket/math';
import type { FestivalSound } from './sound';
import { cancellableSleep } from '../../core/anticipation';

type Point = { x: number; y: number };
export const colors = { purple: '#bd57ff', green: '#32fca1', red: '#ff573d' };
// Each integer is a paw plant. Audio and animation sample this same clock.
export const footfalls = [0.24, 0.408, 0.555, 0.68];
export function danceStep(p: number) {
  const stride = footfalls.filter((beat) => beat <= p).length;
  const from = footfalls[stride - 1] ?? 0.07,
    to = footfalls[stride] ?? 0.79;
  return Math.max(0, Math.min(5, stride + (p - from) / (to - from)));
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clip = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => t * t * (3 - 2 * t);

export class Clock {
  skip = false;
  closed = false;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  get short() {
    return this.closed || this.skip || this.reduced;
  }
  wait(ms: number) {
    return cancellableSleep(ms, () => this.closed || this.skip);
  }
  // Start on the first painted frame. Never use animation events to decide a payout.
  run(ms: number, step: (elapsed: number, progress: number) => void) {
    if (this.short) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let start: number | undefined;
      const frame = (now: number) => {
        if (this.short) {
          resolve();
          return;
        }
        start ??= now;
        const t = Math.min(ms, now - start);
        step(t, t / ms);
        if (t < ms) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
}

function center(root: HTMLElement, target: Element): Point {
  const r = root.getBoundingClientRect(),
    a = target.getBoundingClientRect();
  return { x: a.left + a.width / 2 - r.left, y: a.top + a.height / 2 - r.top };
}

const sparkPool = new WeakMap<HTMLElement, HTMLElement[]>();
export function burst(root: HTMLElement, at: Point, id: RocketId, size = 1) {
  const pool = sparkPool.get(root) ?? [];
  sparkPool.set(root, pool);
  const layer = pool.pop() ?? document.createElement('div');
  layer.className = 'rr-burst';
  layer.style.cssText = 'left:' + at.x + 'px;top:' + at.y + 'px;color:' + colors[id] + ';--size:' + size;
  root.append(layer);
  const w = root.clientWidth * size;
  for (let i = 0; i < 23; i++) {
    const spark = (layer.children[i] ?? layer.appendChild(document.createElement('i'))) as HTMLElement;
    const a = i * 2.39996,
      dx = Math.cos(a) * w * (0.11 + 0.022 * (i % 6)),
      dy = Math.sin(a) * w * (0.15 + 0.025 * (i % 6));
    spark.style.background = [colors[id], '#fff6bf', '#ffbd32', '#fff'][i % 4];
    spark.animate(
      [
        { transform: 'scale(.25)', opacity: 1 },
        {
          transform: 'translate(' + dx * 0.7 + 'px,' + dy * 0.7 + 'px) rotate(' + a + 'rad) scale(1)',
          opacity: 1,
          offset: 0.32,
        },
        {
          transform:
            'translate(' + dx + 'px,' + (dy + w * 0.13) + 'px) rotate(' + (a + 3) + 'rad) scale(.22)',
          opacity: 0,
        },
      ],
      { duration: 490 + 47 * (i % 7), fill: 'both' },
    );
  }
  setTimeout(() => {
    for (const animation of layer.getAnimations({ subtree: true })) animation.cancel();
    layer.remove();
    if (pool.length < 6) pool.push(layer);
  }, 900);
}

export async function collect(
  root: HTMLElement,
  clock: Clock,
  id: RocketId,
  index: number,
  fast: boolean,
  sound: FestivalSound,
  chain = false,
) {
  const source = root.querySelector<HTMLElement>('[data-cell="' + index + '"] .rr-icon');
  const target = root.querySelector<HTMLElement>('[data-lion="' + id + '"]');
  if (!source || !target || clock.short) return;
  const from = center(root, source),
    to = center(root, target);
  const performer = stage.get(root);
  if (performer && root.dataset.live === 'festival') {
    const event: Catch = { x: from.x / root.clientWidth, y: from.y / root.clientHeight, time: 0 };
    performer.bites[id] = event;
    let chomp = false,
      swallowed = false;
    sound.toss();
    try {
      await clock.run((chain ? 905 : 1180) * (fast ? 0.48 : 1), (_, progress) => {
        event.time = progress * 1.79;
        if (!chomp && event.time >= 1.18) {
          sound.bite();
          chomp = true;
        }
        if (!swallowed && event.time >= 1.48) {
          sound.gulp();
          swallowed = true;
        }
        // The theatre samples all three clocks in a single animation frame.
      });
    } finally {
      delete performer.bites[id];
    }
    if (!clock.short) {
      performer.landed[id] = performance.now();
      burst(root, to, id, 0.47);
    }
    return;
  }
  const sprite = source.cloneNode(true) as HTMLElement;
  sprite.classList.add('rr-flying');
  root.append(sprite);
  const w = root.clientWidth;
  await clock.run(fast ? 265 : 535, (_, p) => {
    const t = ease(p);
    sprite.style.transform =
      'translate(' +
      (mix(from.x, to.x, t) + Math.sin(p * Math.PI) * w * 0.13 * (id === 'green' ? -1 : 1)) +
      'px,' +
      (mix(from.y, to.y, t) - w * 0.1 * Math.sin(p * Math.PI)) +
      'px) translate(-50%,-50%) scale(' +
      (1 - 0.64 * t) +
      ') rotate(' +
      t * 345 +
      'deg)';
  });
  sprite.remove();
  if (!clock.short) {
    const live = stage.get(root);
    if (live) live.landed[id] = performance.now();
    burst(root, to, id, 0.55);
    target.animate([{ scale: '1' }, { scale: '1.13', offset: 0.28 }, { scale: '.97' }, { scale: '1' }], {
      duration: 385,
    });
  }
}

export type Contact = { board: number; index?: number; mult?: number; at: number };
export function contactKey(hit: Contact) {
  return hit.board + '-' + (hit.index ?? 'turns');
}

export type Catch = { x: number; y: number; time: number };
export type Flight = ReturnType<typeof pose> & { id: RocketId; target: Point; step: number };
export type Performance = {
  fly?: Flight;
  bites: Partial<Record<RocketId, Catch>>;
  scene: number;
  landed: Partial<Record<RocketId, number>>;
  paint: () => void;
};
export const stage = new WeakMap<HTMLElement, Performance>();
export { entranceMs } from './gateTiming';
export const drumsMs = (turbo: boolean) => (turbo ? 530 : 1020);

// Guide the body toward the board. The Festival rig pins the raised paw to
// the measured target in world space during contact, even under bank and yaw.
export function pose(from: Point, to: Point, w: number, progress: number, first: boolean) {
  const side = to.x > w / 2 ? 1 : -1;
  const p = clip(progress);
  const u = clip(first ? (p - 0.115) / 0.885 : p);
  const crouch = first ? Math.sin(clip(p / 0.225) * Math.PI) : 0;
  const t = u < 0.56 ? 0.44 * ease(u / 0.56) : 0.44 + 0.56 * ((u - 0.56) / 0.44) ** 2;
  const arch = Math.sin(u * Math.PI);
  const size = w * (mix(first ? 0.212 : 0.336, 0.336, t) + (first ? 0.36 : 0.106) * arch);
  const x = mix(from.x, to.x - side * 0.18 * size, t) - side * w * (first ? 0.236 : 0.095) * arch;
  const y = mix(from.y, to.y - 0.24 * size, t) - w * (first ? -0.045 : 0.135) * arch + crouch * 0.019 * w;
  const bank = side * arch * (first ? 29 : 16) * Math.cos(4.4 * u);
  const yaw = side * arch * (first ? -0.99 : -0.54) * Math.cos(4.95 * u - 0.42);
  return {
    x,
    y,
    size,
    side,
    bank,
    yaw,
    crouch,
    leap: ease(clip(u * 3)),
    reach: ease(clip((u - 0.695) / 0.305)),
  };
}

export async function pounce(
  root: HTMLElement,
  pass: RocketPass,
  clock: Clock,
  sound: FestivalSound,
  reveal: (key: string) => void,
) {
  const id = pass.ship;
  const lion = root.querySelector<HTMLElement>('[data-lion="' + id + '"]');
  const actor = root.querySelector<HTMLElement>('[data-actor="' + id + '"]');
  const hits: Contact[] = pass.hits;
  const targets = hits.map((h) => root.querySelector<HTMLElement>('[data-aim="' + contactKey(h) + '"]'));
  if (!actor || !lion || targets.some((t) => !t) || clock.short) return;
  let w = 0,
    h = 0,
    home: Point = { x: 0, y: 0 },
    points: Point[] = [];
  const measure = () => {
    w = root.clientWidth;
    h = root.clientHeight;
    home = center(root, lion);
    points = targets.map((t) => center(root, t!));
  };
  measure();
  const live = stage.get(root);
  actor.hidden = false;
  lion.style.visibility = 'hidden';
  let next = 0,
    lastTrail = -100;
  let sounded = -1,
    steps = 0;
  await clock.run(pass.duration, (ms) => {
    const upcoming = hits[next];
    if (upcoming && next !== sounded && ms < upcoming.at) {
      const travel = upcoming.at - (next ? hits[next - 1].at : 0);
      const lead = Math.min(820, travel * 0.72);
      if (ms >= upcoming.at - lead) {
        sound.swoop(Math.min(2.1, 600 / lead), next === 0);
        sounded = next;
      }
    }
    // Board entry scales from 76%. Keep tracking until the first hit, then
    // avoid feeding the target's compression and recoil back into its aim.
    if (!next || w !== root.clientWidth || h !== root.clientHeight) measure();
    const hold = pass.rate * 49,
      reb = pass.rate * 93;
    const i = Math.max(0, next - 1);
    const last = hits[i];
    const elapsed = ms - last.at;
    const end = pose(home, points[i], w, 1, false);
    const lastPos = { x: end.x, y: end.y };
    const recoil = { x: end.x - end.side * w * 0.049, y: end.y - w * 0.11 };
    let pt;
    let step = 0;
    let aimAt = points[i];
    if (next && elapsed < hold + reb) {
      const k = ease(clip((elapsed - hold) / reb));
      pt = {
        ...end,
        x: mix(lastPos.x, recoil.x, k),
        y: mix(lastPos.y, recoil.y, k),
        reach: 1 - k,
        bank: -end.side * 17 * k,
        yaw: -end.side * 0.45 * k,
      };
    } else if (next === hits.length) {
      const t = ease(clip((elapsed - hold - reb) / (pass.duration - last.at - hold - reb)));
      pt = {
        ...end,
        x: mix(recoil.x, home.x, t),
        y: mix(recoil.y, home.y, t) - w * 0.13 * Math.sin(t * Math.PI),
        size: mix(end.size, 0.212 * w, t) + 0.04 * w * Math.sin(t * Math.PI),
        bank: -end.side * (17 * (1 - t) + 15 * Math.sin(t * Math.PI)),
        yaw: -end.side * (0.45 * (1 - t) + 0.63 * Math.sin(t * Math.PI)),
        leap: 1 - t,
        reach: 0,
      };
    } else {
      const start = next ? last.at + hold + reb : 0;
      const fraction = (ms - start) / (hits[next].at - start);
      pt = pose(next ? recoil : home, points[next], w, fraction, next === 0);
      aimAt = points[next];
      if (!next) {
        step = clip(fraction / 0.47) * 3;
        const run = Math.sin(Math.PI * clip(fraction / 0.52));
        pt.leap *= 1 - run;
        pt.yaw += pt.side * run * 0.44;
        pt.size -= w * run * 0.068;
        if (id === 'green') {
          // Bound along the right rim before banking into the jade counter.
          const edge = ease(clip(fraction / 0.4)) * (1 - ease(clip((fraction - 0.42) / 0.47)));
          pt.x = mix(pt.x, w * 0.815, edge);
          pt.y = mix(pt.y, mix(home.y, aimAt.y, clip(fraction * 1.34)), edge);
          pt.size = mix(pt.size, w * 0.294, edge);
        }
      }
      if (next) {
        const follow = 1 - ease(clip(fraction / 0.44));
        pt.bank -= 17 * end.side * follow;
        pt.yaw -= 0.45 * end.side * follow;
        pt.leap = 1;
      }
    }
    while (next < hits.length && ms >= hits[next].at) {
      const hit = hits[next],
        target = targets[next]!;
      aimAt = points[next];
      pt = pose(home, points[next], w, 1, false);
      reveal(contactKey(hit));
      sound.impact(id, hit.mult, next);
      burst(root, points[next], id, 1.09);
      stamp(root, points[next], hit.mult, pass.rate);
      target.animate(
        [
          { scale: '1' },
          { scale: '.58', offset: 0.09 },
          { scale: id === 'green' ? '1.98' : '1.38', offset: 0.35 },
          { scale: '.94', offset: 0.7 },
          { scale: '1' },
        ],
        { duration: 380 * pass.rate },
      );
      target
        .closest('.rr-board')
        ?.animate([{ translate: '0' }, { translate: '0 4px' }, { translate: '0 -2px' }, { translate: '0' }], {
          duration: 195 * pass.rate,
        });
      next++;
    }
    // Ease the travel arc inside the glass but never shift the paw off a rim coin.
    const safe = pt.size * 0.48 * (1 - pt.reach);
    // Keep headroom even when the striking foreleg starts extending.
    // The lowest edge of the header is always below this travel bound.
    pt.y = Math.max(pt.y, pt.size * 0.683);
    pt.x = Math.max(safe, Math.min(w - safe, pt.x));
    if (steps < Math.floor(step)) sound.foot(steps++);
    if (live) {
      live.fly = { ...pt, id, target: aimAt, step };
      live.paint();
      return;
    }
    actor.style.transform =
      'translate(' +
      pt.x +
      'px,' +
      pt.y +
      'px) translate(-50%,-50%) rotate(' +
      pt.bank +
      'deg) scale(' +
      pt.size / w +
      ')';
    actor.style.setProperty('--paw', String(pt.reach));
    actor.style.setProperty('--side', String(pt.side));
    if (ms - lastTrail > 22 && next < hits.length) {
      const star = document.createElement('b');
      star.className = 'rr-tracer';
      star.style.cssText =
        'left:' +
        (pt.x - pt.size * 0.13) +
        'px;top:' +
        (pt.y - pt.size * 0.13) +
        'px;color:' +
        colors[id] +
        ';width:' +
        pt.size * 0.26 +
        'px;height:' +
        pt.size * 0.26 +
        'px';
      root.append(star);
      star.animate(
        [
          { scale: 1, opacity: 0.88 },
          { scale: 0.08, opacity: 0 },
        ],
        { duration: 280 },
      ).onfinish = () => star.remove();
      lastTrail = ms;
    }
  });
  if (live) {
    live.fly = undefined;
    live.paint();
  }
  actor.hidden = true;
  lion.style.visibility = '';
}

// A brief paw seal lingers where the pad touched, then uncovers the paid
// amount. The echo on the counter always represents a refill, never +4.
function stamp(root: HTMLElement, point: Point, multiplier: number | undefined, rate: number) {
  const ink = document.createElement('span');
  const w = root.clientWidth;
  ink.className = 'rr-stamp' + (multiplier ? ' mult' : ' refill');
  ink.setAttribute('aria-hidden', 'true');
  ink.textContent = multiplier ? '×' + multiplier : '4';
  ink.style.left = Math.max(0.102 * w, Math.min(0.898 * w, point.x)) + 'px';
  ink.style.top = point.y + 'px';
  root.append(ink);
  const duration = Math.max(390, rate * 501);
  ink.animate(
    [
      { transform: 'translate(-50%,-50%) scale(.26) rotate(21deg)', opacity: 0 },
      { transform: 'translate(-50%,-80%) scale(1.14) rotate(-13deg)', opacity: 1, offset: 0.28 },
      { transform: 'translate(-50%,-123%) scale(.94) rotate(-6deg)', opacity: 1, offset: 0.52 },
      { transform: 'translate(-50%,-134%) scale(1) rotate(-6deg)', opacity: 1, offset: 0.77 },
      { transform: 'translate(-50%,-168%) scale(.54) rotate(1deg)', opacity: 0 },
    ],
    { duration, delay: 64 * rate, fill: 'both' },
  ).onfinish = () => ink.remove();
}
