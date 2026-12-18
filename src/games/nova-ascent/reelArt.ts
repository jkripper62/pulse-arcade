import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  Path,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector4,
  type Texture,
} from 'three';
import { ROCKET_ALL_SYMBOLS, type HoldAndWinState, type RocketSymbolId } from '../triple-rocket/math';

// Native pixel silhouettes from the approved Galaxy Blast plate. The sheet
// only holds its reel window. Keep holes in the extrusions so the moving
// field, contact shadows and payline can show through both letters.
type Cut = { outline: number[]; hole?: number[]; width: number };
const amethyst = {
  outline: [
    724, 1086, 738, 1092, 739, 1082, 741, 1069, 750, 1048, 753, 1047, 776, 1060, 782, 1031, 837, 998, 840,
    998, 858, 1046, 853, 1062, 871, 1059, 874, 1061, 874, 1090, 869, 1098, 876, 1103, 874, 1115, 868, 1125,
    874, 1130, 876, 1138, 871, 1143, 852, 1146, 825, 1149, 771, 1149, 743, 1147, 729, 1144, 724, 1140, 725,
    1135, 735, 1122, 725, 1110, 722, 1091,
  ],
  width: 0.895,
};
const cuts: Record<Exclude<RocketSymbolId, 'WHEEL'>, Cut> = {
  ROCKET_PURPLE: amethyst,
  ROCKET_RED: amethyst,
  ROCKET_GREEN: {
    outline: [
      41, 1077, 62, 1081, 58, 1066, 72, 1034, 75, 1034, 102, 1049, 106, 1028, 154, 998, 157, 998, 176, 1048,
      170, 1075, 190, 1069, 193, 1073, 193, 1102, 185, 1112, 194, 1133, 193, 1139, 187, 1142, 164, 1149, 80,
      1150, 59, 1146, 44, 1140, 41, 1135, 52, 1119, 41, 1103, 39, 1081,
    ],
    width: 0.895,
  },
  A: {
    outline: [
      95, 869, 96, 858, 100, 851, 105, 849, 149, 849, 154, 852, 158, 860, 189, 946, 194, 951, 196, 963, 193,
      971, 188, 975, 127, 975, 122, 972, 121, 964, 124, 955, 123, 953, 103, 953, 99, 957, 98, 967, 92, 974,
      46, 975, 39, 971, 36, 966, 37, 955, 40, 951, 48, 944,
    ],
    hole: [118, 899, 109, 915, 121, 915],
    width: 0.903,
  },
  Q: {
    outline: [
      38, 1252, 41, 1235, 48, 1218, 56, 1206, 70, 1194, 86, 1185, 103, 1179, 127, 1177, 144, 1179, 160, 1187,
      174, 1199, 184, 1215, 189, 1231, 189, 1249, 185, 1266, 178, 1280, 171, 1288, 186, 1291, 189, 1298, 187,
      1309, 181, 1317, 168, 1326, 156, 1330, 142, 1328, 128, 1318, 106, 1320, 85, 1317, 65, 1309, 54, 1299,
      44, 1286, 39, 1274,
    ],
    hole: [
      98, 1265, 97, 1250, 102, 1234, 109, 1223, 117, 1218, 125, 1220, 130, 1226, 131, 1240, 126, 1258, 113,
      1257, 103, 1261,
    ],
    width: 0.872,
  },
  J: {
    outline: [
      454, 1182, 522, 1182, 528, 1189, 530, 1198, 528, 1205, 522, 1213, 512, 1276, 506, 1291, 499, 1300, 486,
      1311, 470, 1318, 447, 1322, 426, 1320, 412, 1315, 401, 1307, 393, 1297, 389, 1286, 389, 1275, 392, 1264,
      400, 1256, 412, 1250, 427, 1248, 434, 1253, 437, 1263, 436, 1275, 441, 1277, 447, 1273, 451, 1256, 458,
      1213, 449, 1208, 445, 1204, 445, 1191, 449, 1185,
    ],
    width: 0.824,
  },
  K: {
    outline: [
      565, 867, 567, 854, 571, 850, 630, 850, 635, 856, 636, 868, 640, 867, 643, 853, 648, 850, 698, 850, 703,
      855, 704, 865, 700, 872, 659, 904, 690, 943, 699, 948, 704, 956, 703, 967, 698, 974, 643, 975, 637, 970,
      618, 939, 617, 946, 620, 954, 619, 969, 614, 975, 564, 975, 558, 970, 557, 961, 558, 954, 565, 946, 576,
      879, 569, 875,
    ],
    width: 0.87,
  },
  DRUM: {
    outline: [
      214, 890, 222, 877, 231, 872, 246, 870, 255, 865, 266, 864, 266, 854, 271, 847, 278, 846, 290, 834, 294,
      834, 305, 846, 313, 847, 318, 854, 318, 864, 330, 865, 339, 870, 350, 872, 359, 877, 366, 885, 369, 895,
      368, 908, 363, 917, 355, 929, 350, 943, 349, 951, 350, 962, 345, 970, 334, 975, 310, 979, 271, 979, 247,
      975, 237, 970, 232, 964, 234, 951, 230, 937, 224, 925, 216, 913, 212, 900,
    ],
    width: 0.905,
  },
  FROG: {
    outline: [
      210, 1079, 217, 1067, 220, 1056, 226, 1041, 235, 1029, 246, 1021, 263, 1013, 282, 1008, 289, 1000, 292,
      1000, 299, 1008, 316, 1013, 334, 1021, 347, 1033, 357, 1049, 364, 1067, 370, 1076, 370, 1080, 364, 1087,
      361, 1100, 354, 1115, 344, 1128, 332, 1139, 316, 1147, 299, 1151, 291, 1158, 288, 1158, 280, 1151, 267,
      1147, 251, 1140, 236, 1128, 226, 1115, 219, 1099, 216, 1087,
    ],
    width: 0.925,
  },
  FAN: {
    outline: [
      742, 854, 748, 847, 763, 839, 785, 835, 803, 833, 823, 835, 843, 840, 858, 849, 862, 856, 862, 870, 855,
      882, 852, 901, 853, 930, 855, 941, 861, 952, 863, 966, 859, 973, 845, 979, 822, 983, 781, 983, 759, 979,
      746, 974, 741, 969, 741, 959, 749, 941, 752, 922, 752, 891, 748, 880, 742, 875,
    ],
    width: 0.735,
  },
  ENVELOPE: {
    outline: [
      380, 940, 381, 929, 388, 916, 396, 908, 399, 889, 405, 877, 414, 866, 424, 856, 439, 848, 453, 844, 470,
      844, 486, 848, 499, 855, 529, 855, 536, 859, 541, 867, 541, 878, 537, 888, 525, 901, 526, 918, 523, 932,
      516, 946, 504, 960, 490, 969, 473, 974, 451, 975, 433, 968, 414, 954, 390, 953, 382, 949,
    ],
    width: 0.93,
  },
  WILD: {
    outline: [
      383, 1086, 387, 1079, 404, 1079, 406, 1061, 413, 1047, 423, 1036, 438, 1028, 454, 1024, 467, 1024, 481,
      1028, 495, 1036, 506, 1048, 512, 1061, 515, 1078, 525, 1078, 535, 1085, 540, 1096, 539, 1112, 533, 1123,
      520, 1128, 490, 1128, 474, 1132, 452, 1134, 434, 1130, 423, 1127, 418, 1123, 412, 1128, 391, 1131,
    ],
    width: 0.93,
  },
};

function cutGem({ outline, hole, width }: Cut) {
  const points = (a: number[]) =>
    Array.from({ length: a.length / 2 }, (_, i) => new Vector2(a[2 * i], -a[2 * i + 1]));
  const face = new Shape(points(outline));
  if (hole) face.holes.push(new Path(points(hole)));
  const gem = new ExtrudeGeometry(face, {
    depth: 11,
    bevelThickness: 2.4,
    bevelSegments: 3,
    bevelSize: 0.55,
    steps: 1,
  });
  const pos = gem.getAttribute('position'),
    uv = gem.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - 26) / 864, 1 + (pos.getY(i) + 824) / 520);
  }
  gem.center();
  const box = gem.boundingBox!;
  const scale = width / (box.max.x - box.min.x);
  return gem.scale(scale, scale, 0.0065);
}

// Turn a stepped, reeded rim around the compass-rose die in the finale art.
function medallion() {
  const geo = new BufferGeometry(),
    vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const segments = 96;
  const profile = [
    [0, 0.051],
    [0.34, 0.04],
    [0.362, 0.047],
    [0.386, 0.058],
    [0.429, 0.055],
    [0.444, 0.04],
    [0.444, -0.04],
    [0.429, -0.055],
    [0.386, -0.058],
    [0.34, -0.04],
    [0, -0.051],
  ];
  for (const [ring, [radius, z]] of profile.entries()) {
    for (let i = 0; i < segments; i++) {
      const a = (i * Math.PI * 2) / segments,
        r = radius - (radius === 0.444 && i % 2 ? 0.005 : 0);
      const x = r * Math.cos(a),
        y = r * Math.sin(a);
      vertices.push(x, y, z);
      uv.push((226 + x * 128) / 1024, 1 - (1051 - y * 120) / 1536);
      if (!ring) continue;
      const l = ring * segments + i,
        h = ring * segments + ((i + 1) % segments);
      indices.push(l - segments, l, h, h, h - segments, l - segments);
    }
  }
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// The first three rows hold current award values. The final row has a
// permanent label to distinguish a wheel symbol from the blue compass.
export class CoinLabels {
  private ctx: CanvasRenderingContext2D;
  readonly map: CanvasTexture;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 768;
    this.ctx = canvas.getContext('2d')!;
    this.label('WHEEL', 96, 681, 37, 144, '#ffe636');
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
  }

  private label(s: string, x: number, y: number, size: number, width: number, color: string) {
    const ctx = this.ctx;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = 'italic 900 ' + size + 'px "Arial Black", Arial, sans-serif';
    ctx.strokeStyle = '#070924';
    ctx.lineWidth = 8;
    ctx.strokeText(s, x, y + 3, width);
    ctx.strokeText(s, x, y, width);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y, width);
  }

  // Reuse the coin atlas during Fusion spins. The gold nameplate occupies
  // only the broad base of the crystal so the three facets stay distinct.
  setCrystals(cents: number[]) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, 960, 576);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 48px "Nova Kanit", system-ui, sans-serif';
    const rim = ctx.createLinearGradient(0, -30, 0, 30);
    rim.addColorStop(0, '#fffad2');
    rim.addColorStop(0.25, '#ffdb30');
    rim.addColorStop(0.51, '#e3820b');
    rim.addColorStop(0.83, '#ffeb46');
    rim.addColorStop(1, '#ff8a08');
    const enamel = ctx.createLinearGradient(0, -24, 0, 24);
    enamel.addColorStop(0, '#145bc5');
    enamel.addColorStop(0.44, '#0d3396');
    enamel.addColorStop(0.45, '#04154c');
    enamel.addColorStop(1, '#082a92');
    for (const [cell, amount] of cents.entries()) {
      if (amount <= 0) continue;
      const text = (amount / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
      const width = Math.min(136, Math.max(84, ctx.measureText(text).width + 28));
      ctx.save();
      ctx.translate((cell % 5) * 192 + 96, Math.floor(cell / 5) * 192 + 134);
      ctx.beginPath();
      ctx.roundRect(-width / 2, -29, width, 58, 17);
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#061031';
      ctx.stroke();
      ctx.fillStyle = rim;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-width / 2 + 5, -24, width - 10, 48, 13);
      ctx.fillStyle = enamel;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeText(text, -1, 4, width - 18);
      ctx.fillStyle = '#fffdee';
      ctx.fillText(text, -1, 2, width - 18);
      ctx.restore();
    }
    ctx.restore();
    this.map.needsUpdate = true;
  }

  set(h: HoldAndWinState, previous?: HoldAndWinState) {
    this.ctx.clearRect(0, 0, 960, 576);
    h.cells.forEach((column, c) =>
      column.forEach((cell, r) => {
        if (!cell) return;
        const { kind, mult, boosted } = previous?.cells[c][r] ?? cell;
        const x = c * 192 + 96,
          y = r * 192 + 96;
        const badge =
          kind === 'collector' ? 'COLLECT' : kind === 'cash' ? (boosted ? 'BOOST' : '') : kind.toUpperCase();
        if (badge)
          this.label(
            badge,
            x,
            y - 23,
            29,
            129,
            kind === 'collector' ? '#ffba72' : boosted ? '#f7a4ff' : '#ffe749',
          );
        const value = (mult * h.bet).toLocaleString('en-US', { maximumFractionDigits: 2 });
        this.label(value, x, y + (badge ? 15 : 2), badge ? 47 : 55, 130, '#ffffff');
      }),
    );
    this.map.needsUpdate = true;
  }
}

const vertex = `
attribute vec4 pulse;
varying vec4 vPulse;
varying vec3 vPos, vNormal;
varying vec2 vBoard, vArt;
void main(){
  vPulse = pulse;
  // Preserve the native aspect ratio of each gem while allowing the reel wells
  // to fit a tall or wide display. In particular, coins must stay circular.
  vec2 cell = vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
  vec2 fit = min(cell.x,cell.y) / cell;
  if(pulse.z == -1. || pulse.z>=15.) fit=min(vec2(1.),fit*1.08);
  vec4 p = instanceMatrix * vec4(position.xy * fit,position.z,1.);
  vBoard = p.xy;
  vNormal = mat3(instanceMatrix) * normal;
  vArt = uv;
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`;

const fragment = `
uniform sampler2D art, numbers;
uniform float time;
uniform bool crimson;
varying vec4 vPulse;
varying vec3 vPos, vNormal;
varying vec2 vBoard, vArt;
void main(){
  if(abs(vBoard.x)>2.5 || abs(vBoard.y)>1.5) discard;
  vec3 n = normalize(vNormal);
  vec3 color = texture2D(art,vArt,-.55).rgb;
  if(vPulse.y>0.01) {
    vec2 dv = vec2(0.,.011*vPulse.y);
    color = .22*color + .18*(texture2D(art,vArt+dv).rgb+texture2D(art,vArt-dv).rgb)
      + .13*(texture2D(art,vArt+2.*dv).rgb+texture2D(art,vArt-2.*dv).rgb)
      + .08*(texture2D(art,vArt+3.*dv).rgb+texture2D(art,vArt-3.*dv).rgb);
  }
  // Preserve white highlights when turning the third crystal into a ruby.
  if(crimson) {
    float value=max(color.r,color.b);
    vec3 red=vec3(value,color.g+.073*max(0.,color.r-color.b),max(color.g,.028*value));
    color=mix(color,red,smoothstep(.002,.08,value-color.g));
  }
  vec3 gold = vec3(1.,.56,.18);
  float edge = smoothstep(.0,.3,.95-abs(n.z));
  float gloss = pow(abs(dot(n,normalize(vec3(.22,-.85,.34)))),8.);
  color = mix(color, vec3(.006,.002,.012)+gold*(.08*max(n.y,0.)+.75*gloss),edge);
  // Half-step keeps interpolated crystal slot 15 out of the medallion range.
  if((vPulse.z>=0. && vPulse.z<14.5) || vPulse.z< -1.5){
    // A negative index below -1 identifies a wheel on the base reels.
    // Moving blank medallions have no label or apparent payout.
    bool wheel=vPulse.z< -1.5;
    float slot=floor(vPulse.z+.5);
    float col=floor(slot/3.);
    vec2 tile=wheel ? vec2(0.) : vec2(col,3.-(slot-3.*col));
    vec4 digits=texture2D(numbers,(tile+vPos.xy+.5)/vec2(5.,4.),-.55);
    float radius=length(vPos.xy);
    vec2 normal=vPos.xy/max(.0001,radius);
    float sheen=.5+.5*dot(normal,vec2(-.41,.91));
    float a=atan(vPos.y,vPos.x+.00001);
    vec3 enamel=mix(vec3(.001,.005,.058),vec3(.003,.11,.76),sheen*sheen);
    if(wheel){
      float wedge=sin(a*5.+.37);
      enamel=mix(vec3(.002,.046,.67),vec3(.95,.004,.006),step(.0,wedge));
      enamel*=.67+.51*sheen;
      enamel=mix(enamel,gold,1.-smoothstep(.01,.18,abs(wedge)));
      enamel=mix(gold,enamel,smoothstep(.095,.105,radius));
    }
    // Chamfered gold with a dark return, a ring of inlaid studs, a glossy
    // upper arc and radial flashes from the launch pad's strip lighting.
    float lip=exp(-abs(radius-.324)*129.);
    float bevel=1.-smoothstep(.381,.407,radius);
    float roll=.5+.5*sin(5.*a+2.*sin(a+time*.69));
    float stud=length(vec2(radius-.359,.046*sin(a*8.)));
    vec3 rim=mix(vec3(.21,.032,.001),vec3(1.,.406,.004),bevel);
    rim+=vec3(.8,.48,.034)*roll*roll;
    rim+=vec3(.58,.52,.25)*pow(roll,13.)*bevel;
    rim=mix(rim,vec3(.33,.04,.002),1.-smoothstep(.013,.025,stud));
    rim=mix(rim,vec3(1.,.92,.52),1.-smoothstep(.008,.018,stud));
    rim+=vec3(1.,.6,.17)*exp(-abs(radius-.403)*178.);
    color=mix(enamel+.036*color,rim+.08*color,smoothstep(.307,.324,radius));
    color+=lip*vec3(1.,.71,.17);
    color*=1.-.985*smoothstep(.411,.429,radius);
    color=mix(color,digits.rgb,digits.a);
  }
  float sweep = fract(.177*time+.043*vBoard.x);
  float light = 1.-smoothstep(.0,.16,abs((sweep-.5)*5.-vPos.x-.46*vPos.y));
  color += (.31*light + vPulse.w*.45)*(.08+color)*vec3(1.,.945,.71);
  color*=vPulse.x;
  if(vPulse.z>=14.5){
    // A stopped crystal keeps its printed amount legible through the line
    // dimmer and flash. Its tag lives on the actual moving gem geometry.
    float slot=floor(vPulse.z+.5)-15.;
    float col=floor(slot/3.);
    vec2 tile=vec2(col,3.-(slot-3.*col));
    vec4 label=texture2D(numbers,(tile+vPos.xy+.5)/vec2(5.,4.),-.55);
    color=mix(color,label.rgb,label.a);
  }
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}`;

// At most one draw per distinct symbol, including transient reel-strip slots.
export class GemBatch extends InstancedMesh<BufferGeometry, ShaderMaterial> {
  readonly tile: number;
  private pulse: InstancedBufferAttribute;
  private pose = new Object3D();

  constructor(id: RocketSymbolId, atlas: Texture, grand: Texture, labels: Texture) {
    const wheel = id === 'WHEEL';
    const capacity = wheel ? 128 : 20;
    const geometry = wheel ? medallion() : cutGem(cuts[id]);
    const mat = new ShaderMaterial({
      uniforms: {
        art: { value: wheel ? grand : atlas },
        numbers: { value: labels },
        crimson: { value: id === 'ROCKET_RED' },
        time: { value: 0 },
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      side: DoubleSide,
      toneMapped: false,
    });
    super(geometry, mat, capacity);
    this.tile = ROCKET_ALL_SYMBOLS.indexOf(id) + 1;
    this.count = 0;
    this.frustumCulled = false;
    this.instanceMatrix.setUsage(DynamicDrawUsage);
    this.pulse = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.pulse.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('pulse', this.pulse);
    this.name = 'Nova · ' + id;
  }

  place(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    size: number,
    light: number,
    blur: number,
    label: number,
    flash: number,
    bounce = 0,
    bank = 0,
  ) {
    const p = this.pose;
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, bank);
    p.scale.set(size + 0.08 * bounce, size - 0.16 * bounce, size);
    p.updateMatrix();
    this.setMatrixAt(this.count, p.matrix);
    this.pulse.setXYZW(this.count, light, blur, label, flash);
    this.count++;
  }

  commit(time: number) {
    this.visible = this.count > 0;
    if (!this.visible) return;
    this.material.uniforms.time.value = time;
    this.instanceMatrix.needsUpdate = true;
    this.pulse.needsUpdate = true;
  }
}

export function prepareGems(atlas: Texture, grand: Texture, labels: Texture) {
  return Object.fromEntries(
    ROCKET_ALL_SYMBOLS.map((id) => [id, new GemBatch(id, atlas, grand, labels)]),
  ) as Record<RocketSymbolId, GemBatch>;
}

// Four-point stars skim the corners of each paid symbol or landed coin.
// All bursts share one draw and use the same clock as the line or coin.
export class ReelGlints extends InstancedMesh<PlaneGeometry, ShaderMaterial> {
  private pose = new Object3D();

  constructor() {
    super(
      new PlaneGeometry(),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
        vertexShader: `
          varying vec2 v, board;
          void main(){
            v=uv*2.-1.;
            vec2 cell=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
            vec4 p=instanceMatrix*vec4(position,1.);
            vec2 center=instanceMatrix[3].xy;
            p.xy=center+(p.xy-center)*min(cell.x,cell.y)/cell;
            board=p.xy;
            gl_Position=projectionMatrix*modelViewMatrix*p;
          }`,
        fragmentShader: `
          varying vec2 v, board;
          void main(){
            if(abs(board.x)>2.5 || abs(board.y)>1.5) discard;
            vec2 star=pow(abs(v),vec2(.59));
            float d=star.x+star.y;
            float aa=max(.02,.56*fwidth(d));
            float cover=1.-smoothstep(.96-aa,.96+aa,d);
            vec3 gold=vec3(1.,.34,.005);
            vec3 color=mix(vec3(1.,1.,.81),gold,smoothstep(.69-aa,.69+aa,d));
            gl_FragColor=vec4(color,cover);
            #include <colorspace_fragment>
          }`,
      }),
      4 * 15,
    );
    this.count = 0;
    this.frustumCulled = false;
    this.renderOrder = 6;
    this.instanceMatrix.setUsage(DynamicDrawUsage);
  }

  burst(x: number, y: number, life: number, seed: number) {
    if (life <= 0 || life >= 1) return;
    const radius = 0.28 + 0.29 * (1 - (1 - life) ** 3);
    const size = 0.24 * Math.sin(Math.PI * life) ** 0.65;
    const p = this.pose;
    for (let j = 0; j < 4; j++) {
      const angle = ((j + 0.5) * Math.PI) / 2 + Math.sin(seed * 1.5 + j) * 0.21 + life * 0.17;
      p.position.set(x + radius * Math.cos(angle), y + radius * Math.sin(angle) - 0.055 * life * life, 0.25);
      p.scale.setScalar(j % 2 ? size * 0.74 : size);
      p.rotation.z = life * 0.8 - 0.4;
      p.updateMatrix();
      this.setMatrixAt(this.count++, p.matrix);
    }
  }
}

const auraColors: Record<RocketSymbolId, string> = {
  A: '#7908ff',
  K: '#02c53d',
  Q: '#ed0617',
  J: '#0491ff',
  DRUM: '#3411ff',
  FROG: '#083dff',
  FAN: '#f78e16',
  ENVELOPE: '#ff0e02',
  ROCKET_PURPLE: '#ae08ff',
  ROCKET_RED: '#ff1004',
  ROCKET_GREEN: '#01fc84',
  WILD: '#ff850a',
  WHEEL: '#ff850a',
};

// Bake just the penumbra of the existing gem cuts once. A single texture
// lookup follows the actual silhouette, even inside the A and Q apertures.
function gemHalos() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.shadowOffsetX = canvas.width;
  ctx.shadowBlur = 9;
  ROCKET_ALL_SYMBOLS.forEach((id, i) => {
    const x = (i % 4) * 128 + 64 - canvas.width;
    const y = Math.floor(i / 4) * 128 + 64;
    ctx.shadowColor = auraColors[id];
    ctx.beginPath();
    if (id === 'WHEEL') {
      ctx.ellipse(x, y, 42, 42, 0, 0, Math.PI * 2);
    } else {
      const { outline, hole, width } = cuts[id];
      const xs = outline.filter((_, j) => j % 2 === 0);
      const ys = outline.filter((_, j) => j % 2 === 1);
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
      const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      const scale = (96 * width) / (Math.max(...xs) - Math.min(...xs));
      const trace = (path: number[]) => {
        ctx.moveTo(x + scale * (path[0] - cx), y + scale * (path[1] - cy));
        for (let j = 2; j < path.length; j += 2) {
          ctx.lineTo(x + scale * (path[j] - cx), y + scale * (path[j + 1] - cy));
        }
        ctx.closePath();
      };
      trace(outline);
      if (hole) trace(hole);
    }
    ctx.fill('evenodd');
  });
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.premultiplyAlpha = true;
  return map;
}

// Keep rail glints, impact waves and the active line behind the symbols.
export function reelWell() {
  const well = new Mesh(
    new PlaneGeometry(5.04, 3.03),
    new ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        light: { value: Array.from({ length: 15 }, () => new Vector4()) },
        halos: { value: gemHalos() },
        aura: { value: Array.from({ length: 15 }, () => new Vector4()) },
        trace: { value: new Vector4() },
        hold: { value: false },
        payline: { value: new Float32Array(5).fill(-2) },
      },
      toneMapped: false,
      vertexShader: `
      varying vec2 v, aspect;
      void main(){
        v=position.xy+vec2(2.5,1.5);
        vec2 cell=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
        aspect=cell/min(cell.x,cell.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 v, aspect;
      uniform vec4 light[15];
      uniform sampler2D halos;
      uniform vec4 aura[15]; // tile, scale, spotlight, impulse
      uniform vec4 trace;    // beam tip in columns, brightness, first pass, beat
      uniform float payline[5];
      uniform bool hold;
      uniform float time;
      float glint(vec2 p) {
        vec2 q=abs(p);
        return exp(-length(q)*43.) + .74*exp(-min(q.x,q.y)*91.-max(q.x,q.y)*13.);
      }
      void main(){
        vec2 box=clamp(floor(v),vec2(0.),vec2(4.,2.));
        vec2 p=v-box-.5;
        int slot=int(3.*box.x+2.-box.y);
        vec4 fx=light[slot], halo=aura[slot];
        vec3 ice=vec3(.27,.68,1.);
        vec3 gold=vec3(1.,.52,.075);
        vec3 tint=fx.y==1.?vec3(.66,.023,1.):fx.y==2.?vec3(1.,.028,.03):fx.y==3.?vec3(.025,.89,.23):gold;
        float sparkle=.55+.32*sin(4.*time+v.x+v.y*6.);
        // Rounded ivory enamel wells. Recess the outer edge, then light
        // the beveled navy rails with glints at the four-way intersections.
        vec2 d=.5-abs(p);
        vec2 q=vec2(.095,.086)-d;
        float sdf=length(max(q,0.))+min(max(q.x,q.y),0.)-.08;
        float aa=max(.002,.62*fwidth(sdf));
        float face=1.-smoothstep(-aa,aa,sdf);
        float edge=exp(-abs(sdf+.02)*78.);
        float point=exp(-length(d)*22.);
        vec3 rail=vec3(.002,.01,.059)+vec3(.006,.041,.118)*smoothstep(.35,.7,length(p));
        rail+=ice*point*(.28+.7*sparkle);
        float daylight=1.-smoothstep(.08,.76,length(p-vec2(-.05,.08)));
        vec3 color=mix(vec3(1.,.635,.255),vec3(1.,.964,.816),daylight);
        color+=vec3(.0,.042,.06)*smoothstep(.0,.4,p.y);
        if(hold){
          vec3 inset=vec3(.003,.013,.078);
          color=inset+vec3(.013,.044,.16)*smoothstep(.11,.59,length(p));
          color+=ice*edge*.11;
          color+=tint*fx.x*(edge*.9+smoothstep(.23,.69,length(p))*.44);
          rail*=1.73;
        } else {
          float undercut=exp(-abs(sdf)*45.)*smoothstep(.3,.49,p.y);
          color*=vec3(1.)-vec3(.048,.17,.21)*undercut;
          color+=edge*vec3(.02,.17,.23)*smoothstep(.0,.49,-p.y);
        }
        if (halo.x>0.) {
          // Reuse each gem's traced silhouette for the amber contact
          // shadow and pulsing colored aura. Follow actual icon aspect fit.
          float tile=halo.x-1.;
          vec2 uv=vec2(mod(tile,4.),floor(tile*.25));
          vec2 g=p*max(aspect/1.08,1.);
          vec2 local=.5+g*vec2(.75,-.75)/halo.y;
          vec4 glow=texture2D(halos,(uv+clamp(local,.01,.99))*.25);
          float shade=texture2D(halos,(uv+clamp(local-vec2(.01,.032),.01,.99))*.25).a;
          float veil=1.-smoothstep(-.08,.0,sdf);
          float phase=1.54*time+float(slot)*2.4;
          float crest=.5+.5*sin(phase-6.*g.x+4.*g.y);
          float r=length(g);
          float theta=atan(g.y,g.x+.0001);
          float focus=halo.z;
          float power=.19+.11*crest+.43*fx.z+.46*focus;
          color=mix(color,vec3(.69,.225,.038),shade*.72);
          color+=veil*power*(glow.rgb-.85*glow.a*color);
          float a=phase*.49;
          vec2 orbit=vec2(cos(a),sin(a));
          float flare=glint(g-.436*orbit);
          color+=vec3(1.,1.3,1.7)*veil*flare*(.38*crest+focus);
          if (fx.y==4.) {
            // Broad alternating sunbeams extend the art behind the eclipse.
            float rays=pow(.5+.5*cos(18.*theta-.31*time),4.);
            float outer=.354+.16*rays;
            float haloR=1.-smoothstep(outer,outer+.065,r);
            color=mix(color,vec3(1.,.086,.001),haloR);
            color+=vec3(1.,.66,.07)*(1.-smoothstep(outer-.053,outer,r))*(.83+rays);
            color+=vec3(.94,.82,.72)*exp(-abs(r-.317)*54.);
          }
          if (fx.y>0. && fx.y<4.) {
            color=mix(color,tint,fx.x*.42);
            color+=tint*fx.x*(edge*.9+smoothstep(.25,.63,length(p))*.37);
          }
          if (focus>0.) {
            float spokes=pow(.5+.5*cos(14.*theta+phase),4.);
            float hit=halo.w;
            float flareUp=exp(-abs(sdf+.046)*59.);
            float gleam=glint(g+orbit*.462)+glint(g-orbit.yx*.435);
            color=mix(color,vec3(1.,.449,.011),focus*(.55+.2*spokes));
            color+=gold*focus*(.26+.65*spokes+1.6*flareUp);
            color+=vec3(1.,.97,.74)*(focus*gleam*3.+hit*spokes*1.45);
            rail+=gold*focus*1.1;
          }
        }
        if(fx.z>0.){
          color+=tint*fx.z*1.5*exp(-abs(length(p)-.7*(1.-fx.z))*15.);
        }
        color=mix(rail,color,face);
        int col=int(clamp(floor(v.x-.5),0.,3.));
        float y0=payline[col],y1=payline[col+1];
        if(y0>=0. && y1>=0. && v.x>=.5 && v.x<=4.5) {
          float dy=abs(v.y-mix(y0,y1,clamp(v.x-.5-float(col),.0,1.)))/length(vec2(1.,y1-y0));
          float lead=trace.x+.5-v.x;
          float reveal=trace.z>0.?1.-smoothstep(.0,.16,-lead):1.;
          float comet=exp(-abs(lead)*4.);
          vec3 ink=mix(vec3(.001,.025,.28),vec3(.32,.003,.22),trace.w*.19);
          vec3 beam=ink+ice*(1.-smoothstep(.04,.06,dy));
          beam+=vec3(1.,1.05,.71)*1.84*exp(-dy*57.);
          beam+=ice*comet*exp(-dy*8.);
          float mask=1.-smoothstep(.044,.079,dy);
          color=mix(color,beam,mask*trace.y*reveal);
        }
        gl_FragColor=vec4(color*fx.w,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  well.position.z = -0.09;
  return well;
}
