import { useLayoutEffect, useRef } from 'react';
import { ROCKET_IDS, type RocketId } from '../triple-rocket/math';
import { festivalRig, type FestivalPose } from './festivalRig';
import { bitePose, drawBell, glory, orbit } from './festivalFX';
import { stage, danceStep, colors, type Performance } from './motion';
import { dancePhase, gateBeats } from './gateTiming';
import type { Phase } from './useFestival';

type Cast = {
  boards: number;
  phase: Phase;
  levels: number[];
  active: readonly RocketId[];
  bonus: boolean;
  stake: number;
};
const { sin, PI } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const bell = (p: number) => (p > 0 && p < 1 ? sin(p * PI) : 0);
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (from: number, to: number, x: number) => {
  const p = clamp((x - from) / (to - from));
  return p * p * (3 - 2 * p);
};
function trail(c: CanvasRenderingContext2D, pts: { x: number; y: number; t: number }[], color: string) {
  if (pts.length < 2) return;
  c.save();
  c.lineCap = 'round';
  for (let j = 0; j < 3; j++) {
    c.strokeStyle = [color, '#ffdf46', '#ffffdf'][j];
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1],
        b = pts[k],
        p = k / pts.length;
      c.globalAlpha = p * (j === 0 ? 0.75 : 1);
      c.lineWidth = (j === 0 ? 25 : j === 1 ? 12 : 5) * p;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
  }
  c.restore();
}
function performanceRig(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  light: HTMLCanvasElement,
  above: HTMLCanvasElement,
  atlas: HTMLImageElement,
  icons: HTMLImageElement,
  get: () => Cast,
) {
  const c = light.getContext('2d');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  const top = above.getContext('2d');
  if (!gl || !c || !top) return;
  const rig = festivalRig(canvas, gl, atlas);
  const lions = ROCKET_IDS.map((id) => ({ id, level: 0, start: 0, goal: 0, growth: 0, change: -5000 }));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0,
    h = 0,
    dpr = 1,
    raf = 0,
    paused = false,
    previous = get().phase,
    stake = get().stake;
  let lastChange = performance.now(),
    lastFrame = 0;
  const tail: { x: number; y: number; t: number }[] = [];
  const live: Performance = { scene: 0, landed: {}, bites: {}, paint: () => paint(performance.now()) };
  stage.set(root, live);
  function resize() {
    w = root.clientWidth;
    h = root.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio);
    rig.resize(w, h, dpr);
    for (const layer of [light, above]) {
      layer.width = Math.round(w * dpr);
      layer.height = Math.round(h * dpr);
      layer.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    live.paint();
  }
  function paint(now: number) {
    if (!w || !h || paused || document.hidden) return;
    lastFrame = now;
    const { phase, levels, active, bonus, stake: bet } = get();
    if (previous !== phase) {
      previous = phase;
      lastChange = now;
    }
    const reducedMotion = reduced.matches;
    const t = reducedMotion ? 0 : now / 1000;
    const p = reducedMotion ? 1 : live.scene;
    const age = (now - lastChange) / 1000;
    const fx = c!;
    fx.clearRect(0, 0, w, h);
    top!.clearRect(0, 0, w, h);
    const poses: (FestivalPose | undefined)[] = [undefined, undefined, undefined];
    let front = -1;
    const total = phase === 'total' && root.querySelector<HTMLElement>('.rr-total .rr-leap');
    const totalY = total ? total.offsetTop + total.offsetHeight / 2 : h * 0.32;
    if (live.fly) {
      const { x, y, id } = live.fly;
      tail.push({ x, y, t: now });
      while (tail[0]?.t < now - 183) tail.shift();
      trail(fx, tail, colors[id]);
    } else tail.length = 0;
    for (const [i, l] of lions.entries()) {
      const { id } = l;
      const level = levels[i];
      const slot = active.indexOf(id),
        on = slot >= 0;
      const lead = phase === 'launch' && on;
      const parade = phase === 'intro',
        finale = phase === 'total';
      if ((parade || finale) && !on) continue;
      if (level !== l.level || stake !== bet) {
        l.start = l.growth;
        l.goal = (level - 1) / 9;
        if (
          (phase !== 'idle' && phase !== 'collect') ||
          !l.level ||
          l.level > level ||
          stake !== bet ||
          reducedMotion
        ) {
          l.change = -5000;
          l.start = l.goal;
        } else l.change = now;
        l.level = level;
      }
      const dt = now - l.change,
        max = level === 10;
      const arrival = now - (live.landed[id] ?? -5000);
      l.growth = mix(l.start, l.goal, smooth(45, max ? 430 : 315, dt));
      let g = l.growth;
      const beat = reducedMotion || bonus ? 0 : Math.max(bell(dt / 470), bell(arrival / 380));
      const flare =
        reducedMotion || bonus
          ? 0
          : Math.max(1 - smooth(78, max ? 1370 : 730, dt), 1 - smooth(0, 555, arrival));
      const f = t + i * 1.5,
        cycle = sin(4.25 * f);
      const breath = reducedMotion ? 0 : 0.5 + 0.5 * cycle;
      const dir = i === 2 ? -1 : 1;
      let pace = 0,
        step = 0;
      let side = dir,
        leap = 0,
        hit = 0,
        roar = 0;
      let crouch = 0,
        focus = phase === 'collect' || phase === 'spin' ? 0.87 : 0;
      let yaw = (1 - i) * 0.145 + 0.118 * sin(f * 2.03),
        bank = 0.046 * sin(f * 3.25),
        pitch = 0;
      let x = w * (0.17 + i * 0.33);
      const foot = h * 0.393;
      const base = Math.min(w * 0.163, h * 0.077);
      let r = base * (0.705 + 0.295 * g);
      let y = foot - r * (0.864 + 0.066 * breath + 0.24 * beat + 0.038 * g);
      if (beat > 0) {
        r *= 1 + beat * 0.076;
        leap = beat * 0.65;
        bank += beat * 0.166 * dir;
      }
      if (!bonus && !lead && !parade && !reducedMotion && !beat && !live.bites[id]) {
        // Independent dance phrases. A short wind-up, double-time hop, soft landing,
        // then a look sideways before taking the next cue.
        const phrase = (t + i * 1.87) % (5.64 - i * 0.26);
        if (phase === 'idle') {
          step = clamp((phrase - 2.7) / 1.63) * 4;
          pace = 0.52 * bell(step / 4);
          x += dir * pace * r * 0.28 * sin((PI * step) / 2);
          yaw += 0.19 * dir * pace;
        }
        const hop = bell((phrase - 0.22) / 0.495);
        const dip = bell(phrase / 0.25) + 0.61 * bell((phrase - 0.692) / 0.23);
        const glance = bell((phrase - 1.27) / 1.24);
        crouch = 0.55 * dip;
        leap = hop * 0.735;
        y += r * (0.095 * dip - (0.36 - 0.18 * g) * hop);
        x += r * 0.084 * hop * dir;
        bank += dir * (0.159 * hop - 0.055 * dip);
        yaw += dir * (0.282 * glance - 0.183 * hop);
        roar = hop;
      }
      if (lead) {
        step = danceStep(p);
        pace = smooth(0.1, 0.25, p) * (1 - smooth(0.67, 0.8, p));
        const drum = sin(step * PI) ** 2 * pace;
        x += (1 - i) * w * 0.11 * smooth(0.22, 1, p);
        x += dir * w * 0.021 * sin(PI * step) * pace;
        const lift = smooth(0.708, 1, p);
        crouch = 0.29 * drum + bell((p - 0.51) / 0.29) * 0.95;
        g = mix(g, 1, smooth(0.17, 0.79, p));
        r = base * (0.705 + 0.295 * g) * (1 + 0.06 * drum + 0.31 * lift);
        y = foot - r * (1 - 0.21 * crouch + 0.11 * drum) - h * 0.67 * lift;
        leap = smooth(0.698, 0.867, p);
        roar = smooth(0.43, 0.75, p);
        yaw += 0.59 * dir * lift;
        bank -= 0.46 * dir * lift;
      } else if (parade || finale) {
        g = 1;
        focus = 0;
        const center = slot - (active.length - 1) * 0.5,
          fan = active.length === 3 ? 0.322 : 0.37;
        const arrivalX = 0.5 + center * fan;
        const sign = slot % 2 === 1 ? -1 : 1;
        const bob = reducedMotion ? 0 : sin((t + 0.31 * slot) * 5);
        if (parade) {
          // Dive into the valley, strike the pearl together, then fan out in the sky.
          const enter = smooth(0.01, 0.246, p),
            charge = smooth(0.242, 0.36, p),
            spread = smooth(0.364, 0.57, p);
          const strike = bell((p - 0.307) / 0.12);
          const star = bell((p - 0.36) / 0.215);
          const solo = active.length === 1;
          const startX = 0.5 + (i - 1) * 0.22;
          const meetX = 0.5 + center * 0.125;
          x = w * mix(mix(startX, meetX, charge), arrivalX, spread);
          const endY = 0.39 + (slot === 1 && active.length === 3 ? -0.018 : 0);
          y =
            h *
            (mix(mix(mix(-0.155, 0.286 + Math.abs(center) * 0.065, enter), 0.423, charge), endY, spread) -
              0.094 * star +
              0.008 * bob);
          r =
            w *
            (mix(mix(0.082, solo ? 0.226 : 0.174, enter), 0.121, charge) +
              spread * (solo ? 0.101 : 0.055) +
              star * 0.074);
          side = center > 0 ? -1 : 1;
          yaw = side * (0.77 * (1 - enter) + 0.12 * enter + 0.61 * bell((p - 0.2) / 0.165) - 0.63 * star);
          bank = side * (0.53 * bell(p / 0.27) - 0.33 * bell((p - 0.23) / 0.135) + 0.46 * star) + 0.07 * bob;
          pitch = 0.41 * bell((p - 0.25) / 0.12) - 0.32 * star;
          leap = 1 - 0.62 * spread + 0.18 * bob * spread;
          hit = strike;
          roar = star + bell((p - 0.56) / 0.33);
          if (!reducedMotion) {
            // Three solo calls and a unison bow over the pearl. Smaller
            // casts alternate leads without bringing in an inactive lion.
            const dance = dancePhase(p);
            if (dance > 0 && dance < 1) {
              const open = smooth(0, 0.105, dance) * (1 - smooth(0.89, 1, dance));
              let accent = 0,
                prepare = 0,
                settle = 0;
              for (const [turn, at] of gateBeats.entries()) {
                const leading = turn === gateBeats.length - 1 || turn % active.length === slot;
                const intensity = leading ? 1 : 0.22;
                const d = dance - at;
                prepare += intensity * bell((d + 0.118) / 0.052);
                accent += intensity * bell((d + 0.068) / 0.136);
                settle += intensity * bell((d - 0.068) / 0.063);
              }
              const sway = sin(8 * PI * dance + slot * 1.07);
              const radius = solo ? 0.236 : active.length === 2 ? 0.188 : 0.151;
              const centreY = 0.34 + Math.abs(center) * 0.041;
              x = mix(
                x,
                w * (0.5 + center * (solo ? 0 : active.length === 2 ? 0.39 : 0.308) + 0.013 * sway),
                open,
              );
              y = mix(y, h * (centreY + 0.019 * (prepare + settle) - 0.082 * accent + 0.008 * sway), open);
              r = mix(r, w * radius * (1 + 0.17 * accent), open);
              bank = mix(bank, side * (0.11 * sway - 0.26 * accent + 0.08 * settle), open);
              yaw = mix(yaw, side * (0.29 - 0.57 * accent + 0.1 * sway), open);
              pitch = mix(pitch, 0.19 * prepare - 0.23 * accent + 0.19 * settle, open);
              crouch = open * (prepare + 0.7 * settle);
              hit = mix(hit, 0.78 * accent, open);
              roar = mix(roar, accent, open);
              leap = mix(leap, 0.14 + 0.83 * accent, open);
              step = dance * 8;
              pace = open * (1 - accent) * 0.76;
              if (accent > 0.46) front = i;
            }
            // Set each performer on its own bonus pedestal as the fireworks fade.
            const land = smooth(0.866, 0.999, p);
            x = mix(x, w * (0.17 + i * 0.33), land);
            y = mix(y, h * 0.056, land) + 0.039 * h * bell((p - 0.823) / 0.079);
            bank += side * 0.265 * bell(land);
            yaw += side * 0.48 * bell(land);
            r = mix(r, Math.min(w * 0.104, h * 0.043), land);
            leap = mix(leap, 1, bell(land)) * (1 - land);
          }
        } else {
          const a = reducedMotion ? 1 : smooth(0, 0.59, age - 0.058 * slot);
          x = w * arrivalX;
          y = totalY - 0.028 * w * bob + (1 - a) * 0.08 * h;
          r = w * (active.length === 1 ? 0.217 : 0.179) * (0.38 + 0.62 * a + 0.15 * bell(a));
          bank = sign * (1 - a) * 0.56 + 0.088 * bob;
          leap = 0.48 + 0.35 * bob;
          roar = bell(age / 0.8);
        }
        if (slot === 1 && front < 0) front = i;
      } else if (bonus) {
        g = on ? 1 : 0;
        r = Math.min(w * 0.104, h * 0.043) * (on ? 1 : 0.795);
        y = h * 0.056 - 0.037 * r * breath;
        if (live.fly?.id === id) {
          const flight = live.fly;
          step = flight.step;
          pace = smooth(0, 0.38, step) * (1 - smooth(2.7, 3, step));
          x = flight.x;
          y = flight.y;
          r = flight.size * 0.47;
          bank = (flight.bank * PI) / 180;
          yaw = flight.yaw * 0.49;
          side = flight.side;
          crouch = flight.crouch;
          leap = flight.leap;
          hit = flight.reach;
          pitch = (0.28 * leap - 0.19 * crouch) * (1 - hit);
          front = i;
          roar = leap;
        }
      }
      const flight = live.fly?.id === id ? live.fly : undefined;
      const bite = live.bites[id];
      const liveLevel = parade || finale || (bonus && on) || (lead && p > 0.33) ? 10 : bonus ? 1 : level;
      // Each release of a board is a separate forepaw drum strike.
      const coach =
        phase === 'intro' && id === 'red' && !reducedMotion
          ? Math.max(...Array.from({ length: get().boards }, (_, j) => bell((p - 0.517 - j * 0.097) / 0.064)))
          : 0;
      const time = 4.5 * t + 1.8 * i;
      const eyePhase = (t + 0.6 + i * 0.8) % (3.3 + i * 0.43);
      const blink = reducedMotion
        ? 0
        : Math.max(bell((eyePhase - 0.54) / 0.183), bell((eyePhase - 2.6) / 0.19));
      const flying = !!flight || parade || finale;
      const sway = reducedMotion ? 0 : sin(time);
      const a: FestivalPose = {
        x,
        y: y - r * 0.094 * coach,
        scale: r / 309,
        level: liveLevel,
        g,
        roll: bank + coach * 0.09,
        rx: pitch * 0.56,
        ry: yaw,
        hop: leap,
        fly: flying ? 1 : 0.07 + leap * 0.75,
        step,
        pace,
        stride: mix(flying ? 0.68 * sway * (1 - hit) : 0.12 * sway + 0.62 * leap, Math.cos(PI * step), pace),
        hand: side,
        swipe: Math.max(hit, coach, leap * 0.42),
        dip: crouch,
        roar: 0.48 + 0.169 * sway + 0.56 * roar,
        look: flight ? side * (1 - hit) : sin(t * 1.48 + i) * 0.39,
        gaze: flight ? hit : focus,
        blink,
        wink: !reducedMotion && phase === 'idle' ? bell((((t + i * 2.21) % 7.1) - 4.65) / 0.334) : 0,
        shimmer: Math.min(1, flare + g * 0.47 + leap * 0.51),
        gain: beat,
        aim: flight ? hit : 0,
        tx: flight?.target.x,
        ty: flight?.target.y,
      };
      if (phase === 'collect' && root.dataset.win && !bite && !reducedMotion) {
        const cheer = bell(((t + 0.16 * i) % 0.78) / 0.51);
        a.y -= r * 0.21 * cheer;
        a.hop = cheer;
        a.roar = 0.66 + cheer * 0.34;
        a.roll! += dir * 0.14 * cheer;
      }
      if (phase === 'spin' && !reducedMotion) {
        a.look = Math.max(-1, Math.min(1, age * 2.18 - 1 - i * 0.38));
        a.ry = 0.135 * a.look;
        a.gaze = 1;
      }
      if (bite && !reducedMotion) {
        bitePose(a, bite.time, Math.sign(bite.x * w - x) || dir);
        front = i;
      }
      if (!bonus && !lead && !parade && !finale) {
        // Keep the cape inside the glass even on short portrait screens.
        const margin = Math.min(w * 0.213, a.scale * (liveLevel >= 8 ? 342 : 263));
        a.x = Math.min(w - margin, Math.max(margin, a.x));
        a.y = Math.max(a.y, h * 0.216 + a.scale * 343);
      }
      const strength = Math.min(
        1,
        Math.max(liveLevel === 10 ? 1 : (liveLevel - 3) * 0.09, flare, lead ? p : 0),
      );
      if ((!bonus && !parade && !finale && (!lead || p < 0.8)) || pace > 0) {
        fx.save();
        fx.translate(a.x, flight ? a.y + r * 0.85 : foot);
        if (pace > 0.22) {
          const dt = step % 1,
            dir = Math.floor(step) % 2 ? 1 : -1;
          fx.fillStyle = '#ffdf59';
          for (let k = 0; k < 5; k++) {
            fx.save();
            fx.translate(r * (dir * 0.39 + dt * (k - 2) * 0.4), -r * dt * (0.34 + 0.27 * (k % 3)));
            fx.rotate(k + 0.8 * dt);
            fx.globalAlpha = pace * (1 - dt);
            fx.fillRect(-r * 0.036, -r * 0.1, r * 0.072, r * 0.2);
            fx.restore();
          }
        }
        fx.scale(r * 0.85, r * 0.122);
        const shade = fx.createRadialGradient(0, 0, 0, 0, 0, 1);
        shade.addColorStop(0, '#5e182c99');
        shade.addColorStop(1, '#5e182c00');
        fx.fillStyle = shade;
        fx.fillRect(-1, -1, 2, 2);
        fx.restore();
      }
      if (liveLevel === 10 && !flight && (!bonus || finale)) glory(fx, a.x, a.y, r, t, i, 1);
      const power = strength * (flight ? 0.55 : bonus && !finale ? 0.42 : 1);
      orbit(fx, a.x, a.y, r * 0.93, i, t, power);
      if (!bonus || finale) orbit(top!, a.x, a.y, r * 0.94, i, t, power * 0.8, true);
      poses[i] = a;
    }
    stake = bet;
    rig.draw(t, poses, front);
    for (const [i, l] of lions.entries()) {
      const bite = live.bites[l.id],
        pose = poses[i];
      if (!bite || !pose || reducedMotion) continue;
      drawBell(top!, icons, i, rig.mouth(i, pose), pose.roll ?? 0, bite, w, h);
    }
    if (!root.dataset.live) root.dataset.live = 'festival';
  }
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    if (!live.fly && !['intro', 'launch'].includes(get().phase) && !reduced.matches && now - lastFrame > 12)
      paint(now);
  }
  function lost(ev: Event) {
    ev.preventDefault();
    paused = true;
    delete root.dataset.live;
  }
  function restore() {
    paused = false;
    resize();
  }
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restore);
  const refresh = () => live.paint();
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  raf = requestAnimationFrame(loop);
  return () => {
    observer.disconnect();
    reduced.removeEventListener('change', refresh);
    document.removeEventListener('visibilitychange', refresh);
    cancelAnimationFrame(raf);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restore);
    stage.delete(root);
    delete root.dataset.live;
    rig.dispose();
  };
}

export function LionTheatre(props: Cast) {
  const above = useRef<HTMLCanvasElement>(null);
  const light = useRef<HTMLCanvasElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
    const root = canvas.current!.parentElement!;
    stage.get(root)?.paint();
  });
  useLayoutEffect(() => {
    const surface = canvas.current!,
      root = surface.parentElement!;
    let cancelled = false,
      release: (() => void) | undefined;
    const load = async (name: string) => {
      const img = new Image();
      img.src = '/assets/roar-rush/' + name + '.png';
      await img.decode();
      return img;
    };
    void Promise.all([load('lions'), load('icons')])
      .then(([atlas, icons]) => {
        if (cancelled) return;
        release = performanceRig(
          root,
          surface,
          light.current!,
          above.current!,
          atlas,
          icons,
          () => latest.current,
        );
      })
      .catch((err) => {
        if (!cancelled) console.warn('ROAR RUSH: using sprite fallback', err);
      });
    return () => {
      cancelled = true;
      release?.();
    };
  }, []);
  return (
    <>
      <canvas className="rr-aura" ref={light} aria-hidden="true" />
      <canvas className="rr-players" ref={canvas} aria-hidden="true" />
      <canvas className="rr-bells" ref={above} aria-hidden="true" />
    </>
  );
}
