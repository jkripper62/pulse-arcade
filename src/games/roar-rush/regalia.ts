import type { Group } from 'three';
import { part, sheet, tex } from './festivalMesh';

type Paint = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
type Piece = ReturnType<typeof part>;
type Pair = [number, Piece];
// Wardrobe of the three dancers. The cape has a pinned yoke and two weighted hems.
const { sin, cos, PI } = Math;
const palette = [
  ['#260646', '#610585', '#ad29e5', '#f29fff', '#54e6ff', '#1769c3'],
  ['#4e041a', '#a3081c', '#ff3033', '#ff9872', '#55ffe1', '#008b7e'],
  ['#002e33', '#00633a', '#07cb59', '#abff81', '#ff5996', '#ba1243'],
];
const bronze = ['#7d290c', '#d05b16', '#ffa11b', '#fff389', '#ffbf19', '#cb5b0d', '#ffda55'];
const gold = ['#ffeb86', '#ff9d03', '#fff9ab', '#ffcf26', '#ff9013', '#b44c0e', '#fff77b'];
function grad(c: Paint, x: number, y: number, u: number, v: number, stops: string[]) {
  const g = c.createLinearGradient(x, y, u, v);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function path(c: Paint, d: string, fill: Ink | null, line?: Ink, w = 2) {
  const a = new Path2D(d);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (fill) {
    c.fillStyle = fill;
    c.fill(a);
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = w;
    c.stroke(a);
  }
  return a;
}
function orb(c: Paint, x: number, y: number, r: number, shades = gold) {
  const g = c.createRadialGradient(x - r * 0.28, y - r * 0.4, r * 0.05, x, y, r);
  ['#fffdee', ...shades].forEach((s, i) => g.addColorStop(i / shades.length, s));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, PI * 2);
  c.fill();
}
function jewel(c: Paint, x: number, y: number, r: number, p: string[]) {
  orb(c, x, y, r + 3, ['#ffc24b', '#ac4d03', '#5f2107']);
  orb(c, x, y, r, ['#ffdc30', '#fff899', '#ff9b04']);
  orb(c, x, y, r * 0.71, [p[4], p[5], p[4]]);
  c.fillStyle = '#fff';
  c.beginPath();
  c.ellipse(x - r * 0.26, y - r * 0.31, r * 0.167, r * 0.115, -0.53, 0, PI * 2);
  c.fill();
}
// An unadorned forelock sits in the same head UV space as the eye sockets.
// Preserve the cub's brows as pale fur, reserving the gilt material for the adult.
export function cubFur(c: Paint, k: number, conf: { jewel: number[] }, atlas: HTMLImageElement) {
  const [x, y] = conf.jewel,
    p = palette[k];
  c.save();
  c.translate(x, y);
  const d =
    'M-139 -12 Q-121 -72 -60 -72 Q-20 -98 43 -75 Q105 -83 120 -23 Q106 26 62 41 Q47 65 12 80 Q-16 72 -52 44 Q-94 21 -139 -12Z';
  path(c, d, grad(c, 0, -72, 0, 76, [p[1], p[2], p[1], p[0]]));
  const lock = (x: number, y: number, angle: number, w: number, h: number, mirror: boolean) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(((mirror ? -1 : 1) * w) / 100, h / 100);
    const hair =
      'M-49 -6 Q-34 -62 7 -53 Q57 -45 53 5 Q46 35 16 52 Q19 34 2 31 Q-35 24 -52 45 Q-41 22 -48 12Z';
    const a = path(c, hair, grad(c, -20, -49, 17, 39, [p[3], p[2], p[1], p[0]]));
    c.clip(a);
    const mid = [422, 383, 367][k];
    c.drawImage(atlas, 724 * k + mid - 62, [51, 43, 45][k], 124, 58, -65, -58, 126, 101);
    c.fillStyle = grad(c, 0, 4, 0, 44, [p[0] + '00', p[0] + 'dd']);
    c.fillRect(-60, -50, 120, 108);
    for (let i = 0; i < 49; i++) {
      const v = i * 2.71 - 64,
        b = sin(i * 9);
      c.globalAlpha = 0.061 + 0.047 * cos(4 * i);
      c.strokeStyle = i % 3 ? p[3] : '#fff6d6';
      c.lineWidth = 1.42 + 0.94 * b;
      c.beginPath();
      c.moveTo(-54 + v * 0.3, -24 + v * 0.58);
      c.bezierCurveTo(
        -36 + v * 0.55,
        -78 + v * 0.52,
        24 + v * 0.84,
        -57 + v * 0.7,
        32 + v * 0.8,
        -16 + v * 0.75,
      );
      c.stroke();
    }
    c.restore();
  };
  lock(-65, -21, -0.48, 137, 117, false);
  lock(62, -21, 0.55, 137, 116, true);
  lock(-3, 6, -0.14, 146, 125, false);
  c.restore();
  const [X, Y] = conf.jewel;
  // Select a fur finish over the two ceremonial brow ridges.
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(X + (k === 0 ? 8 : 7), Y);
    c.scale(sign, 1);
    const arch = 'M12 70 Q28 6 81 -1 Q116 -6 122 -30 Q188 31 127 55 C93 42 61 51 45 87 Q29 73 12 70Z';
    const a = path(
      c,
      arch,
      grad(c, 46, -25, 87, 73, ['#fffceb', '#ffe4b9', '#fffbec', '#f4b58a', '#ac462a']),
      p[1],
      2.3,
    );
    c.clip(a);
    for (let j = 0; j < 28; j++) {
      c.globalAlpha = 0.31;
      c.lineWidth = 1.4 + 0.48 * sin(j);
      c.strokeStyle = j % 3 === 0 ? '#ca6729' : '#fff9d8';
      c.beginPath();
      c.moveTo(18 + j * 1.12, 80);
      c.bezierCurveTo(43, 2 + j * 1.37, 132, 25 + j * 1.21, 120 + j * 0.84, -32 + j * 0.76);
      c.stroke();
    }
    c.restore();
  }
}
function cloak(c: Paint, k: number, long: boolean) {
  const p = palette[k],
    edge = grad(c, 13, 0, 222, 310, gold);
  const silk =
    'M1 0 Q103 4 147 75 C208 155 190 228 311 305 Q294 322 270 316 Q234 355 191 340 Q152 389 83 355 Q31 348 5 294Z';
  c.save();
  const a = path(
    c,
    silk,
    grad(c, 44, 236, 252, 128, [p[0], p[1], p[2], p[1], p[0], p[2], p[3], p[1]]),
    '#551435',
    9,
  );
  c.clip(a);
  path(
    c,
    'M38 16 C177 130 74 219 178 389 L108 382 Q48 265 38 16',
    grad(c, 77, 255, 174, 219, [p[1], p[2], p[3], p[2], p[0]]),
  );
  path(
    c,
    'M82 22 C193 156 155 234 279 350 L238 369 Q160 269 82 22',
    grad(c, 147, 215, 247, 167, [p[1], p[2], p[3], p[2], p[0]]),
  );
  path(c, 'M83 33 C138 58 181 243 214 272 C158 232 155 131 83 33', '#fff1ac38');
  if (long) {
    for (let i = 0; i < 6; i++) {
      c.save();
      c.translate(109 + 23 * i, 136 + i * 29);
      c.scale(0.6 + i * 0.076, 0.6 + i * 0.076);
      c.rotate(-0.54);
      path(
        c,
        'M-32 0 Q-18 -22 0 -14 Q14 -7 5 1 Q-4 9 -9 -3 Q-9 -10 -3 -6 M14 8 Q40 6 31 -8 Q26 -14 19 -9 M-39 7 L2 7 M-16 16 L14 16',
        null,
        '#ffda7975',
        2.9,
      );
      c.restore();
    }
    const hem = 'M12 252 Q60 323 87 310 Q153 345 190 293 Q227 310 263 263 Q289 272 319 247 L328 375 L11 394Z';
    path(c, hem, grad(c, 116, 333, 209, 236, ['#39081e', '#d02421', '#6a0e2d']), edge, 5);
    path(c, 'M49 302 Q135 373 189 309 Q237 328 269 280L309 277', null, edge, 4);
    for (const [x, y] of [
      [139, 346],
      [206, 319],
      [256, 296],
    ])
      jewel(c, x, y, 9, p);
    path(
      c,
      'M210 169 C231 252 186 253 170 241 Q196 274 230 236 L244 278 Q193 315 164 269 Q137 229 171 207 Q195 192 201 215 Q208 237 186 232 Q178 230 182 220',
      null,
      edge,
      6,
    );
  }
  c.restore();
  path(c, silk, null, edge, long ? 12 : 6);
  path(c, silk, null, '#fff4b6', 1.7);
}
function tiara(c: Paint, k: number) {
  const p = palette[k],
    g = grad(c, 0, 0, 0, 163, gold);
  path(
    c,
    'M-96 95 L-152 26 Q-105 85 -66 40 L-37 78 L0 16 L37 78 L66 40 Q105 85 152 26 L96 95Z',
    grad(c, 0, 27, 15, 127, [p[1], p[2], p[0]]),
    '#811f0d',
    7,
  );
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    path(
      c,
      'M2 97 Q70 99 81 25 Q98 57 79 76 Q124 67 151 25 L133 99 Q106 108 91 132 L12 120Z',
      g,
      '#903410',
      4,
    );
    path(c, 'M48 106 Q94 96 136 61 L114 94 Q87 94 80 120Z', p[1]);
    for (const [x, y, r] of [
      [151, 23, 13],
      [80, 28, 10],
      [98, 85, 7],
    ])
      orb(c, x, y, r, ['#fffc9b', '#ffab06', '#a43209']);
    c.restore();
  }
  path(c, 'M-105 111Q0 81 105 111L89 143Q0 117 -89 143Z', g, '#8c3108', 4);
  path(c, 'M-93 121Q0 94 93 121', null, '#812011', 5);
  path(c, 'M-51 110 C-58 59 -19 40 0 9 C18 45 57 59 51 110L0 144Z', g, '#a24110', 4);
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      orb(c, s * (47 + 17 * i), 111 + 0.094 * i * 20, 6, ['#fffec2', '#ffcd00', '#b2420a']);
  jewel(c, 0, 87, 41, p);
  orb(c, 0, 15, 11, ['#ffffce', '#ffa010', '#ae580d']);
}
function crest(c: Paint, k: number) {
  const p = palette[k];
  for (let i = 0; i < 3; i++) {
    c.save();
    c.rotate(0.46 * i);
    c.translate(8 * i, 4 * i);
    path(
      c,
      'M-20 4 C-50 -37 -2 -84 6 -117 Q51 -89 26 -45 Q18 -19 0 6Z',
      grad(c, -23, -20, 37, -60, bronze),
      '#9d360d',
      3,
    );
    path(c, 'M-5 -8 Q-13 -43 9 -96 Q34 -61 -5 -8', grad(c, 2, -85, 14, -12, [p[3], p[2], p[0]]));
    path(c, 'M-9 -5L13 -83', null, '#fffcc8', 3);
    c.restore();
  }
  jewel(c, 0, 0, 26, p);
}
export function costume(k: number, root: Group, head: Group) {
  const p = palette[k],
    items: Pair[] = [];
  function piece(
    parent: Group,
    order: number,
    x: number,
    y: number,
    w: number,
    h: number,
    ox: number,
    oy: number,
    art: (c: Paint) => void,
    depth = 20,
    res = 22,
  ) {
    const c = sheet(w * 2, h * 2);
    c.scale(2, 2);
    c.translate(ox, oy);
    art(c);
    const obj = part(parent, tex(c.canvas), order, [-ox, -oy, w, h], [0, 0], depth, res);
    obj.position.set(x, y, 0);
    return obj;
  }
  const sash = piece(root, 9.5, 13, 78, 306, 137, 153, 47, (c) => {
    path(
      c,
      'M-140 -33Q0 36 140 -33L120 22Q0 32 0 86Q-20 36 -124 20Z',
      grad(c, 0, -35, 0, 77, ['#7e0c14', '#ff4934', '#f61918', '#8e091f', '#ff8645']),
      '#790b2d',
      4,
    );
    path(c, 'M-121 -2Q-2 49 109 0', null, '#ff9983', 3);
  });
  const knot = piece(root, 14.01, -103, 104, 210, 184, 168, 63, (c) => {
    const silk = grad(c, -56, -23, -22, 52, ['#7e1322', '#ff803e', '#ee2b21', '#9e0c19', '#ff4941']);
    path(
      c,
      'M-3 -10 C-63 -82 -105 -55 -111 11 Q-65 -20 -38 22 C-112 8 -93 83 -151 86 Q-77 143 -9 47 L5 2Z',
      silk,
      '#900c29',
      5,
    );
    path(c, 'M-98 -13 Q-67 -39 -13 -4 M-116 85 Q-80 93 -50 51', null, '#ff9f61', 5);
    path(c, 'M-31 -7 Q-22 -26 5 -17 Q22 0 5 26 Q-14 36 -36 16Z', silk, '#a61023', 4);
  });
  const beadwork = piece(root, 14.1, 17, 115, 221, 93, 110, 44, (c) => {
    for (let j = -5; j <= 5; j++) {
      let x = j * 18;
      orb(c, x, -0.0036 * x * x, 11, ['#fff4bf', '#ffbb15', '#c94c11', '#ffcd2e']);
    }
  });
  const crown = piece(
    head,
    12.3,
    0,
    -171,
    354,
    164,
    177,
    140,
    (c) => {
      c.translate(0, -140);
      tiara(c, k);
    },
    24,
  );
  const wings: Pair[] = [],
    cloaks: [number, Piece, boolean][] = [],
    chains: Pair[] = [];
  for (const sign of [-1, 1]) {
    const chain = piece(root, 14.23, 0, 0, 220, 177, 12, 91, (c) => {
      path(c, 'M38 21Q124 46 171 -33 M66 20Q153 65 174 -24', null, '#a33808', 10);
      for (let i = 0; i < 11; i++) {
        let a = i / 10;
        orb(c, 42 + 136 * a, 19 + 22 * a - 75 * a * a, 10.2, ['#fff1a8', '#ffb914', '#b05010', '#ffca31']);
        orb(c, 64 + 112 * a, 20 + 45 * a - 87 * a * a, 8.1, ['#ffd131', '#a04105', '#ffe56a']);
      }
      path(c, 'M144 23L178 22L197 78L174 66L149 80Z', grad(c, 145, 14, 178, 10, bronze), '#a04608', 4);
      jewel(c, 160, 10, 27, p);
    });
    chains.push([sign, chain]);
    const wing = piece(head, 12.1, sign * 177, -66, 240, 212, 73, 169, (c) => crest(c, k), 26);
    wing.position.z = 60;
    wings.push([sign, wing]);
    for (const l of [false, true]) {
      const half = piece(root, 0.23, sign * 34, -77, 350, 408, 14, 12, (c) => cloak(c, k, l), 27, 37);
      half.position.z = -148;
      cloaks.push([sign, half, l]);
    }
    const clasp = piece(root, 14.4, sign * 141, 75, 100, 152, 50, 40, (c) => {
      path(c, 'M-22 -5 L-8 82 L4 73 L27 88 L17 -17Z', grad(c, -20, 22, 19, 25, bronze), '#a73b07', 2);
      jewel(c, 0, 0, 30, p);
      jewel(c, 4, 51, 11, p);
    });
    items.push([sign, clasp]);
  }
  const pendant = piece(root, 15.5, 22, 122, 145, 151, 72, 31, (c) => {
    path(c, 'M-44 39L0 -17L44 39L0 110Z', grad(c, -22, 0, 40, 80, gold), '#81310c', 4);
    jewel(c, 0, 39, 34, p);
    orb(c, 0, 101, 9, ['#fffdd5', '#ffcd14', '#cd5110']);
  });
  return function dress(
    t: number,
    level: number,
    gain: number,
    dip: number,
    fly: number,
    hop: number,
    stride: number,
    swing: number,
    neckY: number,
  ) {
    const bounce = 1 + gain * 0.12,
      royal = level >= 10;
    sash.visible = level >= 2;
    sash.position.y = neckY + 161;
    sash.scale.setScalar(level === 2 || level === 3 ? 1.11 : 0.78 + level * 0.021);
    knot.visible = level === 2 || level === 3;
    knot.position.y = neckY + 177;
    knot.rotation.z = 0.17 * sin(t * 4.4);
    knot.scale.setScalar(0.85 + 0.079 * gain);
    for (const [sign, chain] of chains) {
      chain.visible = level === 6 || level === 7;
      chain.position.y = neckY + 196;
      chain.position.x = sign * 5;
      chain.scale.set(sign, 1, 1);
      chain.rotation.z = sign * (0.07 * sin(t * 4.6) - 0.12 * hop);
    }
    beadwork.visible = level >= 6;
    beadwork.position.y = neckY + 199;
    pendant.visible = royal;
    pendant.position.y = neckY + 187;
    pendant.rotation.z = swing * 0.34;
    crown.visible = royal;
    crown.position.y = -154 + 4 * sin(t * 5.1) - gain * 9;
    crown.rotation.z = 0.048 * sin(t * 4);
    crown.scale.setScalar(0.824 * bounce);
    for (const [sign, wing] of wings) {
      wing.visible = level >= 7;
      const sz = (level === 7 ? 0.68 : level === 8 ? 0.78 : 0.895) * bounce;
      wing.scale.set(sz * sign, sz, sz);
      wing.rotation.z = sign * (0.18 + 0.091 * sin(t * 5) + 0.11 * hop);
    }
    for (const [sign, clasp] of items) {
      clasp.visible = level >= 8;
      clasp.rotation.z = sign * (-0.56 + sin(t * 4) * 0.112);
      clasp.position.y = neckY + 155;
      clasp.position.x = sign * (level >= 9 ? 166 : 143);
      clasp.scale.setScalar((level === 8 ? 0.72 : 1) * bounce);
    }
    for (const [s, cloth, long] of cloaks) {
      cloth.visible = level >= 8 && long === level >= 9;
      if (!cloth.visible) continue;
      const width = royal ? 0.876 : long ? 0.79 : 0.685,
        height = royal ? 1 : long ? 0.84 : 0.745;
      cloth.scale.set(s * width, height, 1);
      cloth.position.y = neckY + 13;
      cloth.rotation.z = -s * (0.104 + 0.045 * sin(t * 3 + s) + 0.157 * hop);
      cloth.bend((x, y, z, i, pos) => {
        const u = Math.min(1, Math.max(0, y / 351)),
          v = x / 318;
        const a = t * 6.2 + s * 0.72 - 4.3 * u - 1.71 * v;
        const ripple = sin(a) * 14 + sin(a * 1.7) * 5;
        pos.setXYZ(
          i,
          x + u * (ripple + 8 * gain - 23 * s * fly * stride),
          y + u * (ripple * 1.45 - 48 * fly - 34 * hop - 19 * dip),
          z + u * (sin(2 * a + v) * 23 - 56 * fly) - (21 * x) / 318,
        );
      });
    }
  };
}
