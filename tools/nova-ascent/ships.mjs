/**
 * NOVA ASCENT • Galaxy Blast. Rebuild with Node 22.15+ from the checkout:
 * node tools/nova-ascent/ships.mjs
 *
 * Original single-seat racers, profiled against the approved B concept.
 * Local +Y up, +Z forward, one metre from the jet exit to the nose tip.
 * Each moving assembly is a single draw. All paint maps travel in the GLB.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import {
  Group,
  BufferGeometry,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Vector3,
  DoubleSide,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const { sin, cos, PI, sqrt, abs, max, min, exp } = Math,
  tau = PI * 2;
const point = (x, y, z) => new Vector3(x, y, z);
const polar = (r, a, h) => point(r * sin(a), h, r * cos(a));
const mix = (a, b, t) => a + (b - a) * t;
const saturate = (x) => max(0, min(1, x));
const gaussian = (x) => exp(-x * x);
const scene = new Scene();
const material = new MeshStandardMaterial({
  name: 'NovaRacing',
  side: DoubleSide,
  metalness: 1,
  roughness: 1,
});

// Finish, shadow, sunlit, roughness, metalness, radiance. The 4×4 tile
// index also identifies specialised finishes in the stage's lighting shader.
const paint = {
  purple: ['lacquer', '7600bb', 'f10cfd', 0.19, 0.25, 0.08],
  red: ['lacquer', 'b30017', 'ff1610', 0.19, 0.24, 0.08],
  green: ['lacquer', '008321', '01da28', 0.18, 0.25, 0.08],
  pearl: ['lacquer', 'b8c4db', 'fffdf5', 0.18, 0.24, 0.05],

  gold: ['gold', 'd47b00', 'ffe839', 0.23, 0.81, 0.12],
  edge: ['gold', 'e99f07', 'fff396', 0.16, 0.77, 0.16],
  rotor: ['blade', 'ffa611', 'ffec42', 0.26, 0.62, 0.07],
  hub: ['hub', 'ffa400', 'ffff7b', 0.2, 0.69, 0.12],

  ink: ['alloy', '050823', '0a1131', 0.25, 0.48, 0.02],
  steel: ['alloy', '122255', '6075a8', 0.21, 0.6, 0.03],
  canopy: ['glass', '040c38', '018dff', 0.08, 0.39, 0.23],
  rim: ['alloy', '0e1530', '52546c', 0.22, 0.42, 0.02],

  pad: ['alloy', '102564', '2d5ec1', 0.25, 0.44, 0.05],
  apron: ['alloy', '2e3b73', '667ac4', 0.25, 0.36, 0.04],
  beacon: ['lamp', 'ff9712', 'fff56f', 0.18, 0.25, 0.58],
  strut: ['alloy', '490f0b', '982c01', 0.29, 0.66, 0.04],
};
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const tile = 128,
  size = tile * 4,
  pad = 12;
const maps = Array.from({ length: 3 }, () => Buffer.alloc(3 * size * size));
const layout = Object.keys(paint);
function glaze([kind, base, body, r, m, e], slot) {
  const [a, b] = [base, body].map(rgb);
  for (let y = 0; y < tile; y++)
    for (let x = 0; x < tile; x++) {
      const u = saturate((x - pad) / (tile - 2 * pad)),
        v = saturate((y - pad) / (tile - 2 * pad));
      let g = 0.3 + 0.7 * v;
      if (kind === 'gold')
        g = 0.25 + 0.56 * gaussian((u - 0.51) / 0.085) + 0.5 * gaussian((u - 0.74) / 0.062) + 0.26 * v;
      if (kind === 'blade') g = 0.1 + 0.85 * u;
      if (kind === 'hub' || kind === 'lamp') g = 0.85;
      if (kind === 'glass') {
        const line = 0.73 - 0.57 * ((u - 0.55) * 2) ** 2;
        g =
          0.035 +
          0.86 * gaussian((u - 0.83) / 0.22) * v +
          0.32 * gaussian((u - 0.21) / 0.16) * v +
          0.9 * gaussian((v - line) / 0.025);
      }
      const idx = 3 * ((y + tile * (slot >> 2)) * size + x + tile * (slot % 4));
      for (let ch = 0; ch < 3; ch++) {
        const val = mix(a[ch], b[ch], saturate(g));
        maps[0][idx + ch] = Math.round(val);
        maps[2][idx + ch] = Math.round(val * sqrt(e));
      }
      maps[1][idx] = 255;
      maps[1][idx + 1] = Math.round(255 * r);
      maps[1][idx + 2] = Math.round(255 * m);
    }
}
Object.values(paint).forEach(glaze);

// Sample multiple parametric patches into one indexed mesh per pivot.
class Mould {
  positions = [];
  uv = [];
  indices = [];
  surface(finish, columns, rows, sample, uv) {
    const slot = layout.indexOf(finish);
    if (slot < 0) throw Error('Unknown livery ' + finish);
    const offset = this.positions.length / 3,
      stride = columns + 1;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const u = i / columns,
          v = j / rows;
        const p = sample(u, v);
        const [s, t] = uv ? uv(p, u, v) : [u, v];
        this.positions.push(p.x, p.y, p.z);
        this.uv.push(
          (tile * (slot % 4) + pad + saturate(s) * (tile - 2 * pad)) / size,
          (tile * (slot >> 2) + pad + saturate(t) * (tile - 2 * pad)) / size,
        );
        if (i && j) {
          const n = offset + (j - 1) * stride + i - 1;
          this.indices.push(n, n + 1, n + stride, n + stride, n + 1, n + stride + 1);
        }
      }
  }
  turn(finish, profile, sections = 40, transform = (p) => p) {
    this.surface(finish, sections, profile.length - 1, (u, v) => {
      const [r, h] = profile[Math.round(v * (profile.length - 1))];
      return transform(polar(r, (u - 0.5) * tau, h));
    });
  }
  // A rounded section follows the glazing gasket and the wing's leading edge.
  wire(finish, path, radius, steps = 22, sides = 8) {
    const pts = Array.from({ length: steps + 1 }, (_, i) => path(i / steps));
    const frames = [];
    let ref = point(0, 0, 1);
    for (let i = 0; i <= steps; i++) {
      const tangent = pts[min(steps, i + 1)]
        .clone()
        .sub(pts[max(0, i - 1)])
        .normalize();
      if (abs(ref.dot(tangent)) > 0.98) ref = point(0, 1, 0);
      const right = ref.clone().cross(tangent).normalize();
      ref = tangent.clone().cross(right);
      frames.push([right, ref]);
    }
    this.surface(finish, sides, steps, (u, v) => {
      const i = Math.round(v * steps);
      const [right, up] = frames[i],
        r = typeof radius === 'number' ? radius : radius(v);
      return pts[i]
        .clone()
        .addScaledVector(right, r * cos(tau * u))
        .addScaledVector(up, r * sin(tau * u));
    });
  }
  bake(name, parent = scene) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    g.setAttribute(
      'uv',
      new Uint16BufferAttribute(
        this.uv.map((n) => Math.round(n * 65535)),
        2,
        true,
      ),
    );
    g.setIndex(this.indices);
    g.computeVertexNormals();
    const mesh = new Mesh(g, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
}
function bezier(a, b, c, d, t) {
  const m = 1 - t;
  return a * m * m * m + 3 * b * t * m * m + 3 * c * m * t * t + d * t * t * t;
}

// Cubic Hermite stations (height, radius, slope). An almost circular
// plump midsection tapers to a swept tip and a tucked nozzle shoulder.
const stations = [
  [-0.435, 0.075, 1.65],
  [-0.352, 0.2, 1.06],
  [-0.18, 0.297, 0.26],
  [-0.032, 0.315, 0],
  [0.144, 0.285, -0.36],
  [0.3, 0.205, -0.68],
  [0.43, 0.094, -1.05],
  [0.492, 0.018, -1.47],
  [0.5, 0.0002, -2.3],
];
function radius(y) {
  const index = stations.findIndex((s) => s[0] >= y);
  if (index === 0) return stations[0][1];
  if (index < 0) return stations.at(-1)[1];
  const [y0, r0, m0] = stations[index - 1],
    [y1, r1, m1] = stations[index];
  const h = y1 - y0,
    t = (y - y0) / h;
  return mix(r0, r1, t * t * (3 - 2 * t)) + t * (1 - t) * h * ((1 - t) * m0 - t * m1);
}
function hull(id, parent) {
  const m = new Mould();
  const shell = (a, y, d = 0) => polar(radius(y) + d, a, y);
  m.surface(id, 56, 36, (u, v) => shell((u - 0.5) * tau, mix(-0.435, 0.5, v)));
  for (const side of [-1, 1]) {
    // Parallel race stripes moulded to the full fuselage.
    for (const offset of [0, PI]) {
      m.surface('pearl', 6, 25, (u, v) =>
        shell(offset + side * (0.05 + 0.307 * u), mix(-0.36, 0.17, v), 0.0024),
      );
    }
    m.wire('ink', (v) => shell(side * (0.9 + 0.42 * v), mix(-0.35, 0.18, v), 0.0005), 0.0024, 18, 4);
    m.wire(
      'gold',
      (v) => shell(side * (1.39 - 0.56 * v), mix(0.045, 0.495, v), 0.0004),
      (v) => 0.002 + 0.006 * sin(PI * v),
      18,
      6,
    );
  }
  m.wire('ink', (u) => shell(u * tau, -0.328, 0.001), 0.0028, 52, 4);

  // A tapered, double-curved visor. Map the sky reflected in the glass
  // in physical coordinates to avoid squeezing highlights near the apex.
  const dome = (u, v) => {
    const k = 2 * u - 1;
    const x = k * bezier(0.206, 0.212, 0.124, 0.0001, v);
    const y = bezier(0.061, 0.256, 0.411, 0.411, v) + 0.036 * (1 - k * k) * (1 - v);
    return point(x, y, sqrt(max(0, radius(y) ** 2 - x * x)) + 0.018 + 0.056 * (1 - k * k) * (1 - v * v));
  };
  m.surface('canopy', 26, 20, dome, (p) => [0.5 + p.x / 0.415, (p.y - 0.058) / 0.355]);
  const arch = (t) => dome(t < 0.5 ? 0 : 1, 1 - abs(2 * t - 1));
  for (const path of [arch, (u) => dome(u, 0)]) {
    const steps = path === arch ? 46 : 23;
    m.wire('ink', path, 0.027, steps, 8);
    m.wire('gold', (t) => path(t).add(point(0, 0, 0.013)), 0.022, steps, 10);
  }
  // The bell's interior remains unlit while the engine is cold.
  m.turn('ink', [
    [0.001, -0.5],
    [0.136, -0.5],
    [0.149, -0.492],
    [0.141, -0.46],
    [0.13, -0.426],
    [0.129, -0.397],
  ]);
  m.turn('rim', [
    [0.139, -0.501],
    [0.151, -0.497],
    [0.15, -0.487],
    [0.146, -0.482],
    [0.141, -0.48],
  ]);
  m.turn('gold', [
    [0.138, -0.46],
    [0.159, -0.449],
    [0.168, -0.426],
    [0.163, -0.404],
    [0.138, -0.397],
    [0.132, -0.385],
  ]);
  m.turn('edge', [
    [0.147, -0.459],
    [0.163, -0.451],
    [0.165, -0.443],
    [0.159, -0.44],
  ]);
  intake(id, parent, m);
  m.bake(id + 'Hull', parent);
}

// The tilted intake casts its own shadow onto the nose. All twelve
// twisted fan blades rotate together in the local plane behind the lip.
function intake(id, parent, hull) {
  const pitch = 0.48,
    centre = point(0, -0.245, 0.325);
  const mount = (p) =>
    point(p.x, -p.z * cos(pitch) - p.y * sin(pitch), -p.z * sin(pitch) + p.y * cos(pitch)).add(centre);
  hull.turn(
    'ink',
    [
      [0.115, -0.19],
      [0.185, -0.09],
      [0.21, -0.058],
      [0.204, -0.02],
      [0.197, 0.003],
      [0.157, 0.008],
      [0.146, -0.015],
      [0.146, -0.055],
      [0.0001, -0.055],
    ],
    48,
    mount,
  );
  hull.turn(
    'gold',
    [
      [0.198, -0.079],
      [0.21, -0.048],
      [0.207, -0.033],
      [0.199, 0.006],
      [0.184, 0.016],
      [0.16, 0.015],
      [0.153, 0.008],
      [0.151, -0.034],
    ],
    48,
    mount,
  );
  hull.turn(
    'edge',
    [
      [0.197, 0.003],
      [0.197, 0.009],
      [0.186, 0.017],
      [0.18, 0.017],
    ],
    48,
    mount,
  );
  hull.turn(
    'strut',
    [
      [0.158, 0.013],
      [0.155, 0.01],
      [0.149, -0.006],
      [0.148, -0.036],
    ],
    48,
    mount,
  );
  const fan = new Mould();
  for (let blade = 0; blade < 12; blade++) {
    fan.surface('rotor', 3, 4, (u, v) => {
      const angle = (tau / 12) * (blade + 0.91 * u + v * v * 0.18);
      const r = mix(0.018, 0.153, v);
      return point(r * cos(angle), r * sin(angle), -0.025 + 0.012 * sin(PI * u) + 0.01 * u - 0.007 * v);
    });
  }
  fan.turn(
    'hub',
    [
      [0.043, -0.03],
      [0.044, -0.006],
      [0.04, 0.006],
      [0.033, 0.014],
      [0.015, 0.019],
      [0.0002, 0.021],
    ],
    24,
    (p) => point(p.x, -p.z, p.y),
  );
  const rotor = fan.bake(id + 'Fan', parent);
  rotor.position.copy(centre);
  rotor.rotation.x = pitch;
}

function wings(id, parent) {
  const m = new Mould();
  // Elliptic sections taper spanwise to a swept, radiused tip.
  const wing = (u, v) => {
    const relief = 0.03 + 0.97 * cos(v * PI * 0.5);
    const half = 0.199 * relief ** 0.61;
    const x = bezier(0.162, 0.442, 0.625, 0.553, v);
    const y = bezier(-0.069, -0.09, -0.227, -0.344, v);
    const a = (u - 0.5) * tau;
    const tip = 0.013 * v;
    return point(x + tip * sin(a), y + half * sin(a), 0.139 * relief ** 0.67 * cos(a) - 0.066 * v);
  };
  // Ivory speed flash and an ochre return wrap under the trailing edge.
  for (const [color, lo, hi, n] of [
    [id, 0, 0.321, 7],
    ['gold', 0.321, 0.359, 3],
    ['edge', 0.359, 0.368, 1],
    [id === 'green' ? 'gold' : 'pearl', 0.368, 0.44, 4],
    ['ink', 0.44, 0.446, 1],
    [id, 0.446, 1, 14],
  ]) {
    m.surface(color, n, 16, (u, v) => wing(mix(lo, hi, u), v * 0.9375));
  }
  m.wire(
    'edge',
    (v) => wing(0.735, v),
    (v) => 0.0055 * (0.48 + 0.52 * sin(v * PI)),
    20,
    6,
  );
  m.wire('ink', (u) => wing(u, 0.54), 0.0017, 28, 4);
  m.surface('gold', 32, 3, (u, v) => wing(u, 0.9375 + 0.0625 * v));
  const tip = wing(0.5, 1).lerp(wing(0, 1), 0.5);
  m.surface('gold', 32, 1, (u, v) => wing(u, 1).lerp(tip, v * 0.997));
  const starboard = m.bake(id + 'Starboard', parent);
  starboard.geometry.translate(-0.19, 0.055, 0);
  starboard.position.set(0.19, -0.055, 0);
  const port = starboard.clone();
  port.position.x = -0.19;
  port.scale.x = -1;
  port.name = id + 'Port';
  parent.add(port);

  // A pair of lower stabilisers deploy together below the wings.
  const m2 = new Mould();
  for (const side of [-1, 1]) {
    const foil = (u, v) => {
      const a = (u - 0.5) * tau;
      const x = bezier(0.216, 0.25, 0.307, 0.335, v);
      const y = bezier(-0.18, -0.29, -0.415, -0.476, v);
      const r = 1.001 - v ** 2.2;
      return point(side * (x + 0.074 * r * sin(a)), y - 0.043 * r * sin(a), -0.01 + 0.081 * r * cos(a));
    };
    m2.surface(id, 16, 10, foil);
    m2.surface('gold', 5, 10, (u, v) => foil(0.64 + 0.29 * u, v).add(point(side * 0.004, -0.004, 0.005)));
    m2.wire('edge', (v) => foil(0.64, v).add(point(0, 0, 0.007)), 0.004, 11, 5);
  }
  const tail = m2.bake(id + 'Vanes', parent);
  tail.geometry.translate(0, 0.19, 0);
  tail.position.y = -0.19;
}

function launchPad() {
  const m = new Mould();
  m.turn(
    'ink',
    [
      [0.001, -0.06],
      [0.376, -0.06],
      [0.38, -0.051],
      [0.379, -0.042],
      [0.35, -0.028],
      [0.34, 0.02],
      [0.34, 0.026],
    ],
    64,
  );
  m.turn(
    'pad',
    [
      [0.379, -0.045],
      [0.38, -0.034],
      [0.345, 0.028],
      [0.336, 0.033],
    ],
    64,
  );
  m.turn(
    'steel',
    [
      [0.378, -0.05],
      [0.382, -0.046],
      [0.385, -0.035],
      [0.381, -0.029],
    ],
    64,
  );
  m.turn(
    'pearl',
    [
      [0.347, 0.023],
      [0.345, 0.034],
      [0.334, 0.041],
      [0.302, 0.041],
    ],
    64,
  );
  m.turn(
    'ink',
    [
      [0.335, 0.035],
      [0.328, 0.042],
      [0.222, 0.039],
      [0.186, 0.044],
      [0.118, 0.035],
      [0.102, 0.027],
      [0.001, 0.025],
    ],
    64,
  );
  m.turn(
    'apron',
    [
      [0.19, 0.042],
      [0.171, 0.045],
      [0.132, 0.043],
      [0.128, 0.041],
    ],
    48,
  );
  m.turn(
    'gold',
    [
      [0.244, 0.041],
      [0.223, 0.045],
      [0.213, 0.046],
      [0.209, 0.041],
    ],
    64,
  );
  for (let j = 0; j < 6; j++) {
    const a = (tau * j) / 6;
    m.surface('beacon', 6, 3, (u, v) => polar(0.38 - 0.0285 * v, a + (u - 0.5) * 0.237, -0.027 + 0.052 * v));
    m.surface('gold', 8, 2, (u, v) => polar(0.218 + 0.093 * v, a + (u - 0.5) * 0.905, 0.0445));
  }
  m.bake('LaunchPad');
}

for (const id of ['purple', 'red', 'green']) {
  const body = new Group();
  body.name = id;
  scene.add(body);
  hull(id, body);
  wings(id, body);
}
launchPad();

// Pack generated channels into the GLB directly, keeping the build browser-free.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
function encodePNG(raw) {
  function word(value) {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(value);
    return b;
  }
  function chunk(type, bytes) {
    const data = Buffer.concat([Buffer.from(type), bytes]);
    return Buffer.concat([word(bytes.length), data, word(crc32(data))]);
  }
  const lines = Buffer.alloc((size * 3 + 1) * size);
  for (let i = 0; i < size; i++) raw.copy(lines, i * (size * 3 + 1) + 1, i * size * 3, (i + 1) * size * 3);
  return new Blob(
    [
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', Buffer.concat([word(size), word(size), Buffer.from([8, 2, 0, 0, 0])])),
      chunk('IDAT', deflateSync(lines, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ],
    { type: 'image/png' },
  );
}
const exporter = new GLTFExporter();
exporter.register((writer) => ({
  async writeMaterialAsync(_source, target) {
    const doc = writer.json;
    doc.images = [];
    doc.textures = [];
    for (const map of maps) {
      const bufferView = await writer.processBufferViewImage(encodePNG(map));
      doc.textures.push({ source: doc.images.length });
      doc.images.push({ bufferView, mimeType: 'image/png' });
    }
    target.pbrMetallicRoughness.baseColorTexture = { index: 0 };
    target.pbrMetallicRoughness.metallicRoughnessTexture = { index: 1 };
    target.emissiveTexture = { index: 2 };
    target.emissiveFactor = [1, 1, 1];
  },
}));
const glb = await exporter.parseAsync(scene, { binary: true, trs: true });
const dir = new URL('../../public/assets/nova-ascent/ships/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('fleet.glb', dir), new Uint8Array(glb));
console.log('NOVA ASCENT fleet.glb', glb.byteLength, 'bytes');
