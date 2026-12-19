import * as T from 'three';
import { part, sheet, tex } from './festivalMesh';
import { cubFur, costume } from './regalia';
const { sin, cos, PI, hypot } = Math,
  clamp = (x: number) => Math.min(1, Math.max(0, x)),
  mix = (a: number, b: number, p: number) => a + (b - a) * p;
const colors = ['#9912ac', '#da1510', '#038619'],
  dark = ['#500b66', '#830b10', '#07581c'];
export interface FestivalPose {
  x: number;
  y: number;
  scale: number;
  g: number;
  level: number;
  rx?: number;
  ry?: number;
  roll?: number;
  breath?: number;
  hop?: number;
  stride?: number;
  step?: number;
  pace?: number;
  dip?: number;
  roar?: number;
  look?: number;
  gaze?: number;
  blink?: number;
  wink?: number;
  shimmer?: number;
  swipe?: number;
  hand?: number;
  fly?: number;
  aim?: number;
  tx?: number;
  ty?: number;
  swallow?: number;
  bite?: number;
  gain?: number;
  chew?: number;
}
type Atlas = {
  h: number[];
  jaw: number;
  foot: number;
  face: string;
  eyes: [number, number, number, string][];
  paws: number[][];
  bell: number[];
  tail: number[];
  jewel: number[];
};
const suits: Atlas[] = [
  {
    h: [408, 259],
    jaw: 325,
    foot: 0,
    face: 'M160 282 L120 130 L307 23 L486 25 L557 76 L612 163 L606 264 L640 302 L625 375 Q594 423 537 424 Q524 412 517 409 C501 412 498 445 444 451 Q392 455 347 418 Q309 397 258 433 Q193 447 189 378 L166 313Z',
    eyes: [
      [
        338,
        271,
        32,
        'M291 276 C289 250 306 231 332 234 Q364 237 373 279 Q361 285 344 295 C317 308 294 305 291 276Z',
      ],
      [505, 267, 30, 'M476 282 Q470 241 503 237 Q537 229 546 259 Q558 295 520 297 L501 295Z'],
    ],
    paws: [
      [319, 496, 75, 67, -0.68],
      [543, 522, 71, 66, 0.52],
    ],
    bell: [433, 498],
    tail: [139, 438],
    jewel: [413, 175],
  },
  {
    h: [395, 257],
    jaw: 325,
    foot: -10,
    face: 'M155 281 L87 197 L137 92 L348 21 L509 36 L589 84 L601 253 L595 267 L626 326 Q628 401 557 424 L526 425 Q498 425 466 446 Q404 470 353 433 Q308 394 243 425 Q206 435 181 435 Q154 403 157 345 L142 303Z',
    eyes: [
      [318, 271, 33, 'M266 278 Q261 232 302 234 Q338 235 349 280 L335 292 Q273 323 266 278Z'],
      [453 + 32, 254, 32, 'M456 271 Q459 220 497 222 Q528 221 532 252 Q535 291 497 288 L479 284Z'],
    ],
    paws: [
      [304, 499, 78, 65, -0.55],
      [546, 532, 74, 67, 0.48],
    ],
    bell: [429, 505],
    tail: [116, 443],
    jewel: [392, 170],
  },
  {
    h: [398, 259],
    jaw: 324,
    foot: -5,
    face: 'M164 281 L114 198 L150 87 L332 15 L526 38 L586 112 L582 258 L606 304 Q625 387 561 412 L527 422 Q504 427 464 447 Q405 469 354 429 Q295 394 244 434 Q169 446 167 372 L144 307Z',
    eyes: [
      [333, 268, 33, 'M285 272 Q286 235 320 235 Q363 234 369 280 L339 297 Q288 310 285 272Z'],
      [495, 258, 31, 'M469 274 Q468 231 501 226 Q529 225 534 252 Q537 296 502 290 L481 283Z'],
    ],
    paws: [
      [312, 500, 76, 65, -0.56],
      [543, 518, 72, 66, 0.47],
    ],
    bell: [430, 501],
    tail: [128, 440],
    jewel: [403, 173],
  },
];
const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
  const q = new T.Group();
  parent.add(q);
  q.position.set(x, y, z);
  return q;
};
// The original atlas stays read-only. UV windows follow joints in local units.
/** The stage flips world Y. Translate the whole body by the remaining pad-to-target distance. */
export function pinPaw(root: T.Group, arm: T.Group, landing: T.Vector3, aim: number, x: number, y: number) {
  landing.set(0, 0, 28);
  arm.localToWorld(landing);
  root.position.x += aim * (x - landing.x);
  root.position.y += aim * (y + landing.y);
}

function actor(stage: T.Scene, atlas: HTMLImageElement, k: number) {
  const conf = suits[k],
    {
      h: [hx, hy],
      jaw,
      foot,
      jewel,
    } = conf;
  const root = group(stage);
  const body = group(root),
    neck = group(root),
    head = group(neck),
    scarf = group(root);
  const source = (
    parent: T.Object3D,
    n: number,
    rect: number[],
    piv: number[],
    z: number,
    mask: string,
    N?: number,
  ) => {
    const [x, y, w, h] = rect;
    const c = sheet(w, h);
    c.translate(-x, -y);
    if (mask) {
      c.save();
      c.clip(new Path2D(mask));
    }
    if (n === 10) {
      c.save();
      c.clip(
        new Path2D(
          [
            'M143 0 H604 V257 L632 341 L596 403 L535 451 L394 458 H210 L199 368 L190 348 L211 292 L152 282Z',
            'M110 0 H594 V252 L607 382 L556 445 L420 461 H180 L172 328 L181 273 L110 265Z',
            'M112 0 H580 V256 L610 360 L562 442 L428 468 H176 L180 360 L174 327 L199 286 L116 272Z',
          ][k],
        ),
      );
    }
    c.drawImage(atlas, -k * 724, 0);
    if (n === 10) c.restore();
    if (mask) c.restore();
    return part(parent, tex(c.canvas), n, rect, piv, z, N);
  };
  const fill = (
    parent: T.Object3D,
    n: number,
    x: number,
    y: number,
    rx: number,
    ry: number,
    depth: number,
    primary: string,
    sec: string,
  ) => {
    const c = sheet(192, 192),
      rad = c.createRadialGradient(84, 64, 10, 96, 96, 95);
    rad.addColorStop(0, primary);
    rad.addColorStop(0.92, sec);
    rad.addColorStop(1, sec + '00');
    c.fillStyle = rad;
    c.fillRect(0, 0, 192, 192);
    const a = part(parent, tex(c.canvas), n, [-rx, -ry, 2 * rx, 2 * ry], [0, 0], depth, 18);
    a.position.set(x, y, 0);
    return a;
  };
  const coat = colors[k],
    deep = dark[k];
  fill(root, 8, -29, 2, 165, 126, 70, coat, deep);
  // Silk strips bend in depth. The knot is held behind the neck.
  const L = k === 0 ? 198 : k === 1 ? 173 : 179,
    R = [617, 608, 598][k];
  fill(scarf, 0, -140, 5, 76, 22, 12, '#f62a2a', '#980524');
  const left = source(
    scarf,
    0,
    [0, 233, L + 18, 170],
    [L, 356],
    12,
    [
      'M46 263H179Q186 352 204 370V393Q125 327 111 349L85 367L71 389L44 379Z',
      'M26 263H155Q149 353 180 376V399Q88 335 70 361L47 388L21 384Z',
      'M36 263H173Q154 341 190 377L184 395 Q96 329 76 361L59 390L33 379Z',
    ][k],
  );
  const right = source(
    scarf,
    0,
    [R - 63, 135, 724 - R + 63, 306],
    [R - 27, 368],
    23,
    'M' +
      R +
      ' 148H' +
      [724, 710, 698][k] +
      'V439H' +
      (R - 63) +
      ' L' +
      (R - 63) +
      ' 419 Q' +
      (R + 15) +
      ' 401 ' +
      (R + 6) +
      ' 319 L' +
      R +
      ' 263Z',
  );
  const [tx, ty] = conf.tail;
  const tail = source(
    body,
    1,
    [tx - 80, ty - 82, 161, 155],
    [tx + 46, ty + 12],
    45,
    'M' +
      (tx - 77) +
      ' ' +
      (ty - 21) +
      'Q' +
      (tx - 68) +
      ' ' +
      (ty - 58) +
      ' ' +
      (tx - 27) +
      ' ' +
      (ty - 63) +
      'L' +
      (tx + 22) +
      ' ' +
      (ty - 63) +
      'L' +
      (tx + 58) +
      ' ' +
      (ty - 33) +
      'L' +
      (tx + 52) +
      ' ' +
      (ty + 5) +
      'L' +
      (tx + 23) +
      ' ' +
      (ty + 7) +
      'L' +
      (tx + 26) +
      ' ' +
      (ty + 22) +
      'L' +
      (tx + 8) +
      ' ' +
      (ty + 66) +
      'H' +
      (tx - 80) +
      'Z',
  );
  fill(body, 0.6, -170, -33, 62, 25, 21, coat, deep).rotation.z = 0.08;
  const legs = [-1, 1].map((s, i) => {
    const p = i ? [284 + foot, 566] : [219 + foot, 503];
    const g = group(body);
    const leg = source(
      g,
      2 + i,
      i ? [176 + foot, 542, 171, 155] : [95 + foot, 456, 157, 177],
      p,
      31,
      i
        ? 'M' +
            (239 + foot) +
            ' 554L' +
            (333 + foot) +
            ' 598L' +
            (323 + foot) +
            ' 615L' +
            (271 + foot) +
            ' 684L' +
            (175 + foot) +
            ' 686L' +
            (188 + foot) +
            ' 621Q' +
            (195 + foot) +
            ' 605 ' +
            (234 + foot) +
            ' 582Z'
        : 'M' +
            (143 + foot) +
            ' 507L' +
            (198 + foot) +
            ' 470L' +
            (240 + foot) +
            ' 554L' +
            (210 + foot) +
            ' 602L' +
            (128 + foot) +
            ' 632L' +
            (75 + foot) +
            ' 599Z',
    );
    fill(g, 1.1, 0, 0, 55, 67, 28, coat, deep);
    return { g, p, leg, s };
  });
  fill(body, 4, -8, 0, 154, 117, 67, coat, deep);
  source(
    body,
    5,
    [158, 398, 376, 212],
    [355, 495],
    83,
    'M226 524L232 534L243 552Q266 583 362 553L384 518L437 509L466 564Q413 617 309 611Q254 604 237 548Z',
  );
  // A soft overlap under the shoulder allows both arms to reach independently.
  fill(body, 6, -38, -13, 106, 85, 67, coat, deep);
  fill(body, 6, 129, -4, 92, 85, 60, coat, deep);
  const hands = conf.paws.map(([px, py, rx, ry, angle], i) => {
    let g = group(root);
    const palm = sheet(216, 216);
    palm.translate(108, 108);
    palm.rotate(angle);
    palm.beginPath();
    palm.ellipse(0, 0, rx + 0.7, ry + 1.5, 0, 0, 2 * PI);
    palm.clip();
    palm.rotate(-angle);
    palm.drawImage(atlas, -k * 724 - px, -py);
    part(g, tex(palm.canvas), 18 + i, [-108, -108, 216, 216], [0, 0], 37);
    const sleeve = fill(root, 8, 0, 0, 71, 82, 54, coat, deep);
    fill(g, 16, 0, -7, 71, 79, 48, coat, deep);
    const elbow = source(
      g,
      17,
      [px - 97, py - 109, 194, 189],
      [px, py],
      42,
      'M' +
        (px - 77) +
        ' ' +
        (py - 36) +
        ' Q' +
        (px - 43) +
        ' ' +
        (py - 108) +
        ' ' +
        (px + 11) +
        ' ' +
        (py - 79) +
        'Q' +
        (px + 87) +
        ' ' +
        (py - 60) +
        ' ' +
        (px + 63) +
        ' ' +
        (py + 28) +
        ' L' +
        (px - 54) +
        ' ' +
        (py + 52) +
        'Z',
    );
    elbow.position.y = 3;
    const furX = [423, 381, 365][k];
    const fur = source(
      g,
      16.2,
      [furX - 68, 46, 136, 103],
      [furX, 107],
      22,
      'M' +
        (furX - 63) +
        ' 103 Q' +
        (furX - 46) +
        ' 51 ' +
        furX +
        ' 47 Q' +
        (furX + 68) +
        ' 49 ' +
        (furX + 65) +
        ' 104 L' +
        (furX + 38) +
        ' 118 L' +
        (furX - 44) +
        ' 118Z',
    );
    fur.position.set(0, -37, 0);
    fur.scale.set(1.05, 1.02, 1);
    return { g, sleeve, s: i ? 1 : -1 };
  });
  const [bx, by] = conf.bell;
  const collar = source(
    body,
    9,
    [337, 414, 172, 72],
    [355, 495],
    12,
    'M359 427H492L473 472Q423 487 380 469Z',
  );
  collar.position.set(0, -11, 0);
  const bell = source(
    root,
    15,
    [bx - 40, by - 44, 80, 85],
    [bx, by - 40],
    19,
    'M' + bx + ' ' + (by - 39) + 'a37.5 38 0 1 1 -.1 0Z',
  );
  const face = source(head, 10, [83, 12, 574, 453], [hx, hy], 117, conf.face, 42);
  const regalia = costume(k, root, head);
  const ornate = face.material.map!;
  const baseHead = sheet(574, 453);
  baseHead.drawImage(ornate.image, 0, 0);
  baseHead.translate(-83, -12);
  cubFur(baseHead, k, conf, atlas);
  const humble = tex(baseHead.canvas);
  // Tint the brow hairs with the coat's lighter tips while the adult crown is off.
  const young = { value: 0 };
  face.material.onBeforeCompile = (shader) => {
    shader.uniforms.cub = young;
    shader.fragmentShader =
      'uniform float cub;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 dyed = diffuseColor.rgb;
      if(cub>.5 && vMapUv.y>.408 && vMapUv.y<.781 && vMapUv.x>.23 && vMapUv.x<.853){
        float strand=smoothstep(.01,.165,dyed.g-dyed.b)*smoothstep(.014,.13,dyed.r-dyed.b);
        diffuseColor.rgb=mix(dyed,vec3(dyed.r,.61*dyed.r+.39*dyed.g,.37*dyed.r+.37*dyed.g+.26*dyed.b),strand);
      }
   `,
      );
  };
  const crown = group(head, jewel[0] - hx, jewel[1] - hy, 126);
  const flare = sheet(80, 80);
  const grd = flare.createRadialGradient(40, 40, 1, 40, 40, 40);
  grd.addColorStop(0, 'white');
  grd.addColorStop(0.16, '#fffccc');
  grd.addColorStop(0.52, '#97edff97');
  grd.addColorStop(1, '#abffff00');
  flare.fillStyle = grd;
  flare.fillRect(0, 0, 80, 80);
  flare.fillStyle = 'white';
  flare.beginPath();
  for (let i = 0; i < 8; i++) {
    let a = (i * PI) / 4,
      r = i % 2 ? 4 : 34;
    flare.lineTo(40 + r * cos(a), 40 + r * sin(a));
  }
  flare.fill();
  const glint = part(crown, tex(flare.canvas), 13, [-32, -32, 64, 64], [0, 0], 1, 2);
  const eyes = conf.eyes.map(([ix, iy, r, path], j) => {
    const c = sheet(126, 112),
      mask = new Path2D(path),
      map = tex(c.canvas);
    const eye = part(head, map, 11, [ix - 63, iy - 56, 126, 112], [hx, hy], 4, 12);
    eye.position.z = 106;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    return (blink: number, look: number, rise: number, t: number) => {
      c.setTransform(1, 0, 0, 1, 63 - ix, 56 - iy);
      c.clearRect(ix - 63, iy - 56, 126, 112);
      c.save();
      c.clip(mask);
      const tone = c.createRadialGradient(ix, iy, 9, ix, iy, 55);
      tone.addColorStop(0, '#ffffff');
      tone.addColorStop(0.7, '#fff5ee');
      tone.addColorStop(1, '#ad6979');
      c.fillStyle = tone;
      c.fillRect(ix - 60, iy - 55, 120, 110);
      const x = ix + look * 7,
        y = iy + rise * 4;
      c.save();
      c.beginPath();
      c.ellipse(x, y, r + 1, r * 1.065, 0, 0, PI * 2);
      c.clip();
      c.drawImage(atlas, -k * 724 + x - ix, y - iy);
      c.restore();
      c.fillStyle = '#ffffffeb';
      c.beginPath();
      c.arc(x + 10, y + 9, 1.6 + sin(t * 3 + j) * 0.5, 0, PI * 2);
      c.fill();
      if (blink > 0.001) {
        let lid = c.createLinearGradient(ix, iy - 39, ix, iy + 45);
        lid.addColorStop(0, deep);
        lid.addColorStop(0.4, coat);
        lid.addColorStop(1, ['#f598ec', '#ff8964', '#a2f673'][k]);
        let mid = iy - 41 + blink * 36;
        const curve = () => {
          c.moveTo(ix - 61, mid + 16);
          c.quadraticCurveTo(ix, mid - 25, ix + 63, mid + 15);
        };
        c.beginPath();
        curve();
        c.lineTo(ix + 65, iy - 65);
        c.lineTo(ix - 65, iy - 65);
        c.fillStyle = lid;
        c.fill();
        c.beginPath();
        c.moveTo(ix - 67, iy + 64);
        c.lineTo(ix - 61, mid + 16 + 87 * (1 - blink));
        c.quadraticCurveTo(ix, mid - 25 + 87 * (1 - blink), ix + 63, mid + 15 + 87 * (1 - blink));
        c.lineTo(ix + 67, iy + 64);
        c.fill();
        c.beginPath();
        curve();
        c.lineWidth = 5 + blink * 3;
        c.strokeStyle = '#310d22';
        c.stroke();
      }
      c.restore();
      map.needsUpdate = true;
    };
  });
  const landing = new T.Vector3();
  const muzzle = new T.Vector3();
  const render = (t: number, P: FestivalPose) => {
    let {
      x = 800,
      y = 396,
      scale = 1,
      rx = 0,
      ry = 0,
      roll = 0,
      g = 1,
      breath = 0,
      hop = 0,
      stride = 0,
      step = 0,
      pace = 0,
      dip = 0,
      roar = 0.4,
      look = 0,
      gaze = 0,
      blink = 0,
      wink = 0,
      shimmer = 0,
      swipe = 0,
      hand = 1,
      fly = 0,
      aim = 0,
      tx: targetX = 0,
      ty: targetY = 0,
    } = P;
    const { level = 5, swallow = 0, bite = 0, gain = 0, chew = 0 } = P;
    const b = t * 4.5 + k * 1.8,
      f = sin(b),
      s = sin(b * 0.48),
      rumble = sin(13 * t + 2 * k);
    const gait = PI * step;
    const spring = pace * sin(gait) ** 2;
    const tilt = roll + 0.018 * s + 0.045 * pace * cos(gait);
    root.position.set(x, y, 0);
    root.scale.set(scale * (1 - spring * 0.04), scale * (1 + 0.065 * spring - 0.058 * dip), scale);
    root.rotation.set(rx, ry, tilt, 'ZXY');
    const factor = 0.74 + 0.26 * g,
      neckY = -84 + dip * 39 + f * 5 - hop * 10 + breath - spring * 27 + pace * 9 * sin(2 * gait - 0.7);
    neck.position.set(8 * s, neckY, 34);
    neck.rotation.set(
      -0.045 * f + gaze * 0.075 + 0.13 * dip - 0.09 * hop,
      0.065 * s + look * 0.116,
      0.034 * sin(b * 0.7) + 0.038 * stride + 0.072 * rumble * shimmer,
      'ZXY',
    );
    head.scale.setScalar(0.924 + 0.076 * g + 0.028 * chew);
    face.material.map = level < 5 ? humble : ornate;
    young.value = level < 5 ? 1 : 0;
    crown.visible = level >= 5;
    collar.visible = level >= 5;
    bell.visible = level >= 3 && level < 10;
    scarf.visible = level >= 4 && level < 9;
    regalia(t, level, gain, dip, fly, hop, stride, roll * 2 + stride + sin(b), neckY);
    const jawAngle = mix(0.88 * (1 - clamp(roar)), 1.447, bite);
    face.bend((px, py, pz, i, p) => {
      // Hinge the lower mandible about the smile line. Outer fur trails the skull.
      const J = Math.max(0, py + hy - jaw + 5 * bite),
        a = jawAngle * clamp((137 - Math.abs(px - 14)) / 70);
      const lip = clamp((J - 98) / 40);
      const hinge = Math.min(J, 99) - bite * (lip * lip * (3 - 2 * lip)) * 58;
      const puff = chew * clamp(1 - Math.abs(py - 88) / 94);
      const shift = swallow * 13 * clamp(J / 70);
      const edge = clamp((hypot(px, py) - 168) / 75);
      const fringe = edge * pace * sin(2 * gait - Math.abs(px) * 0.009 - 1.1) * 11;
      const brow = clamp(1 - Math.abs(py + 66) / 47) * clamp((Math.abs(px) - 22) / 40);
      p.setXYZ(
        i,
        px * (1 + puff * 0.116 + 0.15 * bite * lip) + edge * sin(b * 1.75 + py * 0.024) * (2 + hop * 4),
        py +
          (cos(a) - 1) * hinge +
          edge * 3 * sin(b * 1.21 + px * 0.034) -
          brow * (roar * 5 + f * 2) +
          shift +
          fringe,
        pz + hinge * sin(a) * 0.42 + puff * 28,
      );
    });
    for (let i = 0; i < 2; i++) eyes[i](Math.max(blink, i === 1 ? wink : 0), look, gaze, t);
    glint.material.opacity = 0.16 + shimmer * 0.8 + 0.21 * (1 + sin(b * 1.48));
    glint.position.set(s * 30, -14 + f * 7, 0);
    glint.rotation.z = t * 1.62;
    glint.scale.setScalar(0.61 + shimmer * 0.87);
    body.position.set(-17 - 46 * fly + 9 * s, 117 + 16 * dip + 8 * f - 18 * hop - 26 * spring, -45);
    body.rotation.set(0.06 * f, 0.09 * stride, 0.033 * f + fly * 0.115, 'ZXY');
    body.scale.set(factor * (1 + 0.075 * dip), factor * (1 - 0.113 * dip), factor);
    tail.position.set(tx + 70 - 355, ty + 24 - 495, -43);
    tail.rotation.z = 0.38 * sin(b * 1.38 + 0.3) - 0.21 + 0.32 * dip;
    tail.rotation.y = 0.36 * cos(b * 1.24);
    tail.bend((x, y, z, i, p) => p.setXYZ(i, x, y + 12 * sin(b * 1.3 + 0.02 * x) * clamp(-x / 71), z));
    for (let { g: leg, p, s } of legs) {
      const drive = gait - 0.4 + (s === 1 ? PI : 0);
      leg.position.set(
        pace * 44 * cos(drive) + p[0] - 355 + 22 + (1 - fly) * (s === 1 ? 151 : 84),
        p[1] - 495 - 8 - 45 * pace * Math.max(0, sin(drive)) + (1 - fly) * (s === 1 ? -22 : 34),
        -42 + 29 * pace * cos(drive),
      );
      leg.rotation.set(
        0.18 * stride * s,
        0.26 * stride,
        0.17 * s - 0.509 * (1 - fly) + 0.46 * stride * s + 0.23 * dip,
      );
    }
    for (let [n, s] of [
      [left, -1],
      [right, 1],
    ] as const) {
      n.position.set(s === -1 ? -152 : 159, -3 + dip * 27, -81);
      n.bend((x, y, z, i, p) => {
        const u = clamp((x * s + 6) / 143),
          phase = b * 1.2 - 3 * u + 0.88 * s;
        p.setXYZ(
          i,
          x * (1 + 0.062 * sin(phase)),
          y + u * (sin(phase) * 34 - 43 * hop) + s * 11 * stride * u,
          z + 41 * sin(phase) * u,
        );
      });
    }
    bell.position.set(22 + 11 * s, neckY + 178 + factor * 11, 88);
    bell.rotation.z = sin(b - 0.61) * 0.164 + 0.41 * stride + roll * 0.61;
    bell.scale.setScalar(factor * (level === 3 ? 0.74 : level === 4 ? 0.87 : 1) + swallow * 0.29);
    for (const { g: arm, sleeve, s } of hands) {
      const reach = s === hand ? swipe : 0,
        pull = s !== hand ? swipe : 0;
      const xx =
        s * (99 + 10 * g + 24 * hop + 11 * dip + 23 * reach - 18 * pull) + 21 - 29 * s * pace * cos(gait);
      const yy =
        -60 * pace * Math.max(0, -s * sin(gait)) +
        mix(185, 143, fly) -
        15 * s * stride +
        15 * dip -
        30 * hop +
        6 * f +
        31 * reach -
        37 * pull;
      arm.position.set(xx, yy, 59 + 52 * s * pace * cos(gait) + reach * 146 + fly * 44 - pull * 34);
      arm.rotation.set(
        0.49 * (1 - fly) * (1 - hop) - 0.13 * reach + 0.15 * s * stride,
        -s * 0.26 * (1 - reach),
        s * (0.13 + 0.12 * f - 0.37 * hop) + 0.24 * stride,
      );
      arm.scale.setScalar(factor * (1 + 0.62 * reach - 0.21 * pull + 0.09 * hop));
      sleeve.position.set(xx * 0.83, yy * 0.69, 39);
      sleeve.scale.set(factor, factor * (0.98 + dip * 0.095), factor);
      if (s === hand && aim) {
        pinPaw(root, arm, landing, aim, targetX, targetY);
      }
    }
  };
  return {
    render,
    root,
    ornate,
    humble,
    mouth(P: FestivalPose) {
      muzzle.set([422, 412, 422][k] - hx, 322 - hy + 47 * (1 - (P.bite || 0)), 121);
      head.localToWorld(muzzle);
      return { x: muzzle.x, y: -muzzle.y, scale: head.scale.x * root.scale.x };
    },
  };
}

export function festivalRig(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, atlas: HTMLImageElement) {
  // A remount may reuse the canvas after a 2D texture upload. Three initializes
  // empty 3D textures before it resets these two pixel-store flags.
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  const camera = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 6200);
  camera.position.z = 3100;
  const scene = new T.Scene();
  // Atlas and stage are both measured in CSS pixels, top edge first.
  scene.scale.y = -1;
  const lions = [0, 1, 2].map((k) => actor(scene, atlas, k));
  const layers = lions.map((lion) => {
    const parts: { mesh: T.Mesh; order: number }[] = [];
    lion.root.traverse((node) => {
      if (node instanceof T.Mesh) parts.push({ mesh: node, order: node.renderOrder });
    });
    return parts;
  });
  const ranks = [-1, -1, -1];
  return {
    resize(width: number, height: number, dpr: number) {
      camera.right = width;
      camera.bottom = -height;
      camera.updateProjectionMatrix();
      renderer.setSize(Math.round(width * dpr), Math.round(height * dpr), false);
    },
    draw(time: number, poses: (FestivalPose | undefined)[], front: number) {
      const order = [0, 1, 2].sort((a, b) =>
        a === front ? 1 : b === front ? -1 : (poses[a]?.scale ?? 0) - (poses[b]?.scale ?? 0),
      );
      for (const [rank, k] of order.entries()) {
        const l = lions[k],
          pose = poses[k];
        l.root.visible = !!pose;
        if (!pose) continue;
        if (ranks[k] !== rank) {
          for (const { mesh, order } of layers[k]) mesh.renderOrder = order + rank * 100;
          ranks[k] = rank;
        }
        l.render(time, pose);
      }
      renderer.render(scene, camera);
    },
    mouth(i: number, pose: FestivalPose) {
      return lions[i].mouth(pose);
    },
    dispose() {
      const maps = new Set<T.Texture>();
      for (const l of lions) {
        maps.add(l.ornate);
        maps.add(l.humble);
      }
      for (const parts of layers)
        for (const { mesh } of parts) {
          mesh.geometry.dispose();
          if (mesh.material instanceof T.MeshBasicMaterial) {
            if (mesh.material.map) maps.add(mesh.material.map);
            mesh.material.dispose();
          }
        }
      maps.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
