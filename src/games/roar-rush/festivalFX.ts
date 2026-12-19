import type { FestivalPose } from './festivalRig';
import type { Catch } from './motion';

type Paint = CanvasRenderingContext2D;
const { sin, cos, PI, max } = Math,
  TAU = 2 * PI;
const cl = (x: number) => Math.min(1, Math.max(0, x));
const ease = (a: number, b: number, t: number) => {
  const u = cl((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const arc = (a: number, b: number, t: number) => sin(PI * cl((t - a) / (b - a)));
const sfc = (i: number) => (((sin(i * 761.13 + 8.4) * 32852.73) % 1) + 1) % 1;
const colors = ['#c05aff', '#ff4737', '#33ff9b'];
function flash(c: Paint, x: number, y: number, r: number, color: string, power = 1) {
  if (r <= 0.01 || power <= 0.001) return;
  c.save();
  c.globalAlpha *= cl(power);
  let grad = c.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, '#fffff2');
  grad.addColorStop(0.21, '#fff8a4');
  grad.addColorStop(0.43, color);
  grad.addColorStop(1, color + '00');
  c.fillStyle = grad;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
function star(c: Paint, x: number, y: number, r: number, color: string, a = 0) {
  if (r < 0.03) return;
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.beginPath();
  c.moveTo(0, -r * 1.32);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(r * 0.14, -r * 0.11, r * (i % 2 ? 1.32 : 1), 0);
    c.rotate(PI / 2);
  }
  c.fillStyle = color;
  c.fill();
  c.restore();
}
export function orbit(
  c: Paint,
  x: number,
  y: number,
  r: number,
  k: number,
  t: number,
  g: number,
  front = false,
) {
  if (g < 0.01) return;
  const color = colors[k];
  c.save();
  c.translate(x, y);
  if (!front) {
    flash(c, 0, 0, r * 1.44, color, g * 0.89);
    for (let i = 0; i < 17; i++) {
      const p = (i * TAU) / 17 + 0.12 * t,
        curl = sin(i * 7 + t * 7);
      c.save();
      c.rotate(p);
      c.fillStyle = i % 2 ? '#fff7b5' : color;
      c.globalAlpha = 0.76 * g;
      c.beginPath();
      c.moveTo(-r * 0.15, r * 0.48);
      c.quadraticCurveTo(
        -r * 0.06,
        r * 0.98,
        r * (0.12 + 0.09 * curl),
        r * (0.83 + (0.38 + 0.13 * curl) * g),
      );
      c.quadraticCurveTo(0.018 * r, r * 0.83, 0.23 * r, r * 0.48);
      c.fill();
      c.restore();
    }
  }
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(0, r * (0.49 - 0.125 * i));
    c.rotate(-0.23 + i * 0.218);
    const a = t * (2.77 + 0.65 * i) + i * 2;
    const q = r * (0.84 + 0.126 * g + i * 0.066);
    for (let j = 0; j < 54; j += 3) {
      const v = a - j * 0.068;
      if (sin(v) > 0 !== front) continue;
      c.beginPath();
      c.ellipse(0, 0, q, q * 0.267, 0, v - 0.21, v + 0.01);
      c.strokeStyle = i === 0 ? '#fffbd1' : i === 1 ? color : '#ffdd5b';
      c.lineWidth = (1 - j / 54) * r * 0.037 * g;
      c.globalAlpha = g * 0.94;
      c.stroke();
    }
    if (sin(a) > 0 === front) star(c, q * cos(a), q * 0.267 * sin(a), r * 0.078 * g, 'white', a);
    c.restore();
  }
  if (!front)
    for (let i = 0; i < 26; i++) {
      let a = (sfc(i + 5) + t * (0.53 + sfc(i + 3) * 0.59)) % 1;
      c.globalAlpha = g;
      star(
        c,
        (i % 2 ? 1 : -1) * r * (0.74 + sfc(i + 2) * 0.45 + 0.062 * sin(t * 5 + i)),
        r * (0.76 - a * 2.14),
        sin(a * PI) * r * (0.011 + sfc(i) * 0.047),
        i % 3 ? '#fffad1' : color,
      );
    }
  c.restore();
}
export function glory(c: Paint, x: number, y: number, r: number, t: number, k: number, p: number) {
  if (p <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.rotate(0.17 * t);
  c.globalAlpha = 0.72 * p;
  const g = c.createRadialGradient(0, 0, 0.37, 0, 0, 1.22);
  g.addColorStop(0, colors[k]);
  g.addColorStop(0.74, '#fff28a');
  g.addColorStop(1, colors[k] + '00');
  c.fillStyle = g;
  c.fillRect(-1.3, -1.3, 2.6, 2.6);
  for (let i = 0; i < 24; i++) {
    c.rotate(PI / 12);
    c.beginPath();
    c.moveTo(0, 0.73);
    c.quadraticCurveTo(0.15, 0.93, 0, 1.14 + 0.12 * sin(t * 4 + i * 1.3));
    c.quadraticCurveTo(-0.16, 0.93, 0, 0.73);
    c.fillStyle = i % 3 ? '#fff2a0be' : '#ffae28';
    c.fill();
    c.beginPath();
    c.arc(0, 0, 0.981, 0, 0.224);
    c.strokeStyle = '#ffffd1';
    c.lineWidth = 0.012;
    c.stroke();
  }
  c.restore();
}

// Map the festival catch choreography to the real source cell and the projected jaw.
export function bitePose(a: FestivalPose, v: number, dir: number) {
  const focus = ease(0.01, 0.52, v) * (1 - ease(1.65, 1.93, v));
  const catchIt = ease(1.105, 1.255, v) * (1 - ease(1.562, 1.77, v));
  const chew = arc(1.22, 1.63, v),
    swallow = arc(1.46, 1.79, v);
  const tracking = ease(0.08, 0.42, v) * (1 - ease(0.86, 1.09, v)),
    chomp = arc(1.087, 1.424, v);
  const lift = arc(0.586, 1.49, v);
  a.dip = 0.65 * arc(0.26, 0.769, v);
  a.hop = lift;
  a.y += a.scale * (a.dip * 25 - lift * 49 - swallow * 14 + chomp * 16);
  a.scale *= 1 + focus * (0.36 - 0.23 * a.g);
  a.bite = catchIt;
  a.swallow = swallow;
  a.chew = chew;
  a.breath = chomp * 18 - 18 * swallow;
  a.look = dir * tracking;
  a.gaze = tracking * 0.99;
  a.ry = dir * tracking * 0.151;
  a.rx = 0.158 * tracking - 0.127 * lift + 0.18 * chomp - 0.212 * swallow;
  a.roar = 0.15 + 0.85 * ease(0.5, 0.913, v) * (1 - ease(1.11, 1.219, v)) + 0.66 * ease(1.65, 1.89, v);
  a.blink = max(
    ease(1.107, 1.204, v) * (1 - ease(1.305, 1.389, v)),
    ease(1.43, 1.497, v) * (1 - ease(1.605, 1.754, v)),
  );
  a.roll = (a.roll ?? 0) * (1 - 0.8 * focus) - dir * 0.09 * arc(1.39, 1.89, v);
  a.stride = 0.47 * arc(0.36, 1.51, v);
}
export function drawBell(
  c: Paint,
  icons: HTMLImageElement,
  k: number,
  mouth: { x: number; y: number; scale: number },
  roll: number,
  event: Catch,
  w: number,
  h: number,
) {
  const { x, y, scale: sc } = mouth,
    t = event.time;
  const sx = w * event.x,
    sy = h * event.y;
  const dir = sx > x ? -1 : 1;
  const progress = cl((t - 0.08) / 1.01),
    advance = 1 - (1 - progress) ** 1.82;
  const curve = (u: number) => ({
    x: sx + (x - sx) * u + dir * w * 0.105 * sin(u * PI),
    y: sy + (y - sy) * u - w * 0.165 * sin(u * PI),
  });
  const { x: X, y: Y } = curve(advance);
  const into = ease(1.077, 1.263, t);
  if (t > 0.08 && t < 1.263) {
    const size =
      (w * 0.115 * (1 - advance) + 101 * sc * advance + w * 0.066 * sin(progress * PI)) *
      (1 - into * 0.85) *
      ease(0.08, 0.21, t);
    for (let i = 0; i < 12; i++) {
      const u = cl(progress - 0.018 * i),
        point = curve(1 - (1 - u) ** 1.82);
      star(
        c,
        point.x + w * 0.012 * sin(t * 19 + i * 4),
        point.y,
        sin(progress * PI) * w * (0.009 - i * 0.0005),
        i % 3 ? '#fff69b' : colors[k],
        t * 3,
      );
    }
    c.save();
    c.translate(X, Y);
    c.rotate(roll);
    // Top teeth and lip close over the bell on the last part of its path.
    if (t > 0.98) {
      const d = (1 - into) * sc;
      c.beginPath();
      c.moveTo(-80 * d, -31 * d);
      c.lineTo(-41 * d, -31 * d);
      c.lineTo(-32 * d, -18 * d);
      c.lineTo(-26 * d, -31 * d);
      c.quadraticCurveTo(0, -37 * d, 25 * d, -31 * d);
      c.lineTo(31 * d, -18 * d);
      c.lineTo(41 * d, -31 * d);
      c.lineTo(81 * d, -31 * d);
      c.lineTo(81 * d, 43 * d);
      c.lineTo(-80 * d, 43 * d);
      c.closePath();
      c.clip();
    }
    c.rotate(dir * (TAU * (ease(0.18, 0.97, t) - 1) + 0.07));
    c.drawImage(icons, [13, 370, 717][k], 699, 362, 362, -size / 2, -size / 2, size, size);
    c.restore();
  }
  if (t > 1.16 && t < 1.68) {
    const p = ease(1.16, 1.68, t);
    for (let s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const vx = x + s * (68 + p * (107 + i * 15)) * sc,
          vy = y + (-88 + i * 44) * p * sc;
        star(c, vx, vy, Math.sin(p * PI) * (14 + i * 4) * sc, i % 2 ? '#fff7ba' : colors[k], p * 1.3);
      }
  }
  if (t > 1.46 && t < 1.93)
    flash(c, x, y + 72 * sc * ease(1.46, 1.86, t), 60 * sc, colors[k], 0.64 * arc(1.46, 1.86, t));
}
