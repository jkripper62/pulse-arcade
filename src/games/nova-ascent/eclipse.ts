import * as T from 'three';
import { GRAND_WHEEL_WEDGES as prizes } from '../triple-rocket/math';

const tau = Math.PI * 2;
const step = tau / prizes.length;
const s = Math.sin,
  c = Math.cos;

// UVs address the two studio plates in their original pixel coordinates.
// Every similarly textured part of the moving dial shares one geometry.
type Vertex = [number, number, number, number, number];
class Relief {
  private positions: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];
  draw(cols: number, rows: number, sample: (u: number, v: number) => Vertex) {
    const start = this.positions.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const [x, y, z, u, v] = sample(i / cols, j / rows);
        this.positions.push(x, y, z);
        this.uvs.push(u, v);
        if (i < cols && j < rows) {
          const n = start + (cols + 1) * j + i;
          this.indices.push(n, n + 1, n + cols + 1, n + cols + 1, n + 1, n + cols + 2);
        }
      }
  }
  geometry() {
    const mesh = new T.BufferGeometry();
    mesh.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    mesh.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2));
    mesh.setIndex(this.indices);
    mesh.computeVertexNormals();
    return mesh;
  }
}

// Ink for the convex enamel panels, including a bevel and dark keyline.
function inscriptions() {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  function engrave(label: string, y: number, size: number, w: number, gold: boolean) {
    ctx.font = 'italic 900 ' + size + 'px "Nova Kanit", "Arial Black", system-ui, sans-serif';
    const fill = ctx.createLinearGradient(0, y - size * 0.45, 0, y + size * 0.45);
    fill.addColorStop(0, '#fff');
    fill.addColorStop(0.49, gold ? '#fffc54' : '#fff');
    fill.addColorStop(0.5, gold ? '#ffb400' : '#b4eaff');
    fill.addColorStop(1, gold ? '#fff018' : '#fff');
    ctx.strokeStyle = '#030934';
    ctx.lineWidth = 11;
    ctx.strokeText(label, 128, y + 4, w);
    ctx.strokeText(label, 128, y, w);
    ctx.fillStyle = gold ? '#e25201' : '#1784f1';
    ctx.fillText(label, 128, y + 4, w);
    ctx.fillStyle = fill;
    ctx.fillText(label, 128, y, w);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  function paint() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    prizes.forEach((p, i) => {
      ctx.save();
      ctx.translate((i % 5) * 256, Math.floor(i / 5) * 256);
      const tier = p.tier ?? (p.kind === 'upgrade_all' ? 'BOOST' : 'BET');
      engrave(tier, 73, 60, 174, p.kind !== 'cash');
      engrave(p.mult + '×', 137, 67, 135, p.kind === 'cash');
      ctx.restore();
    });
    map.needsUpdate = true;
  }
  paint();
  const typeface = 'italic 900 60px "Nova Kanit"';
  if (!document.fonts.check(typeface)) {
    let active = true;
    map.addEventListener('dispose', () => {
      active = false;
    });
    void document.fonts.load(typeface).then(
      () => {
        if (active) paint();
      },
      () => {},
    );
  }
  return map;
}

function makeFaces() {
  const panels = new Relief();
  const tint: number[] = [];
  const sectors: number[] = [];
  prizes.forEach((wedge, i) => {
    const color = new T.Color(
      wedge.tier
        ? {
            MINI: '#00bd59',
            MINOR: '#9143ff',
            MAJOR: '#fa2472',
            SUPER: '#ff7900',
            GRAND: '#f10b27',
          }[wedge.tier]
        : wedge.kind === 'cash'
          ? '#0751df'
          : '#04c4bc',
    );
    panels.draw(12, 4, (u, v) => {
      const a = (u - 0.5) * step;
      const radius = 0.218 + 0.62 * v;
      tint.push(color.r, color.g, color.b);
      sectors.push(i);
      return [s(i * step + a) * radius, c(i * step + a) * radius, 0.027 + 0.012 * s(v * Math.PI), u, v];
    });
  });
  const geometry = panels.geometry();
  geometry.setAttribute('pigment', new T.Float32BufferAttribute(tint, 3));
  geometry.setAttribute('sector', new T.Float32BufferAttribute(sectors, 1));
  const labels = inscriptions();
  const material = new T.ShaderMaterial({
    uniforms: {
      labels: { value: labels },
      phase: { value: 0 },
      winner: { value: -1 },
      arc: { value: step },
    },
    vertexShader: `
     attribute vec3 pigment;
     attribute float sector;
     varying vec4 enamel;
     varying vec2 st;
     void main(){
       enamel=vec4(pigment,sector);
       st=uv;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `
     uniform sampler2D labels;
     uniform float phase,winner,arc;
     varying vec4 enamel;
     varying vec2 st;
     void main(){
       float a=(st.x-.5)*arc;
       float r=.218+.62*st.y;
       float bright=1.-step(.25,abs(winner-enamel.w));
       float selected=step(-.5,winner);
       float inc=phase+a+arc*enamel.w;
       float sheen=pow(.5+.5*cos(inc*3.+r*2.),10.);
       float border=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
       float cut=1.-smoothstep(.0,.045,border);
       float line=1.-smoothstep(.003,.013,abs(border-.05));
       vec3 base=enamel.rgb;
       float radial=smoothstep(.01,.56,st.y);
       vec3 col=base*(.25+.61*radial+.18*sheen);
       // Hard upper glint and a pair of racing stripes pointing to the prize.
       float reflection=smoothstep(.71,.74,st.y+.26*a);
       col+=.14*reflection*vec3(.89,.94,1.)+.08*sheen;
       float chevron=st.y-abs(st.x-.5)*.27;
       col+=.27*(1.-smoothstep(.008,.026,abs(chevron-.106)));
       col+=.13*(1.-smoothstep(.004,.02,abs(chevron-.05)));
       col=mix(col,vec3(.003,.01,.088),cut);
       col+=.47*line*(base+.13);
       col+=bright*vec3(1.,.54,.015)*(.15+1.24*line+.76*cut+.2*sheen);
       // Cartesian coordinates in the sector preserve the lettering's aspect.
       vec2 local=(vec2(r*sin(a),r*cos(a)-.598)/.52)+.5;
       float slot=floor(enamel.w+.5);
       vec2 cell=vec2(mod(slot,5.),1.-floor(slot/5.));
       vec4 ink=texture2D(labels,(cell+clamp(local,.01,.99))/vec2(5.,2.));
       col=mix(col,ink.rgb*1.16,ink.a);
       col*=1.-.65*selected*(1.-bright);
       gl_FragColor=vec4(col,1.);
       #include <colorspace_fragment>
     }`,
  });
  return { mesh: new T.Mesh(geometry, material), labels };
}

function gilt(dial: Relief, profile: number[][]) {
  dial.draw(100, profile.length - 1, (u, v) => {
    const [radius, z, texel] = profile[Math.round((profile.length - 1) * v)];
    const x = s(tau * u),
      y = c(tau * u);
    return [x * radius, y * radius, z, (627 + texel * x) / 1254, 1 - (300 - texel * y) / 1254];
  });
}

// The five tips and valleys rise into a softly inflated centre on the rim.
function star(dial: Relief, a: number, r: number, size: number, z: number) {
  dial.draw(40, 5, (u, v) => {
    const edge = Math.pow((1 + c(5 * tau * u)) * 0.5, 2);
    const b = (0.56 + 0.44 * edge) * (1 - v * 0.996);
    const dx = s(tau * u) * b * size,
      dy = c(tau * u) * b * size + r;
    return [dx * c(a) + dy * s(a), dy * c(a) - dx * s(a), z + size * (1 - b * b) * 0.38, v, -1];
  });
}

// The artwork supplies the wing cap and polished edge reflections. Push
// those reflections into broad yellow bands and chase the actual bulbs.
function raceTrim(deck: T.Texture) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      paint: { value: deck },
      clock: { value: 0 },
      winner: { value: -1 },
      spacing: { value: step },
    },
    vertexShader: `
      varying vec3 point, tilt;
      varying vec2 st;
      void main(){
        point=position; st=uv; tilt=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 point, tilt;
      varying vec2 st;
      uniform sampler2D paint;
      uniform float clock,winner,spacing;
      void main(){
        vec3 navy=vec3(.003,.012,.082);
        vec3 yellow=vec3(1.,.75,.006);
        vec3 orange=vec3(.99,.15,.001);
        float radius=length(point.xy);
        vec3 n=normalize(tilt);
        float d=dot(vec3(-.35,.62,.71), n*sign(n.z));
        float a=atan(point.x,point.y);
        float shine=pow(max(0.,cos(3.*a+clock*2.)),16.);
        vec3 col;
        if(st.y<-.5){
          float face=st.x;
          if(st.y< -2.5){
            // Red and gold pointer, outlined to stay visible over any prize.
            col=mix(navy,yellow,smoothstep(.01,.11,st.x));
            col=mix(col,vec3(.96,.007,.025),smoothstep(.20,.28,st.x));
            col+=.35*smoothstep(.82,1.,st.x);
          } else if(st.y< -1.5){
            float lamp=.5+.5*cos(st.x*3.-clock*8.);
            col=mix(vec3(.05,.4,.99),vec3(1.,1.,.8),lamp);
            col+=vec3(1.,.4,.05)*step(-.5,winner)*step(.95,cos(st.x-spacing*winner));
          } else {
            col=mix(orange,yellow,smoothstep(.04,.47,face));
            col+=vec3(.1,.35,.64)*smoothstep(.76,.91,d);
            col=mix(navy,col,smoothstep(.05,.17,face));
          }
        } else {
          vec4 tex=texture2D(paint,st);
          if(tex.a<.35)discard;
          float bright=dot(tex.rgb,vec3(.5,.4,.1));
          float tone=clamp(.65*bright+.55*d+.4*shine,0.,1.);
          col=mix(orange,yellow,smoothstep(.1,.58,tone));
          col+=vec3(.1,.3,.86)*smoothstep(.66,.94,tone);
          if(radius>.88 && radius<.932 && point.z<.068){
            col=mix(navy,vec3(.016,.085,.65),.29+shine*.6);
          }
          if(tex.b>tex.r)col=vec3(.005,.05,.63)+tex.rgb*1.9;
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// A burst of cel-shaded speed lines sits just behind the moving wheel.
// The arc at rest is electric blue. It expands once in gold on settlement.
function speedLines() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { clock: { value: 0 }, age: { value: -1 } },
    vertexShader: `
      varying vec2 pos;
      void main(){
        pos=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 pos;
      uniform float clock, age;
      void main(){
        float r=length(pos);
        if(r<.95||r>1.75)discard;
        float a=atan(pos.y,pos.x)+.064*clock;
        float arrived=step(0.,age);
        float wave=arrived*max(0.,1.-age*1.75);
        float rays=abs(sin(a*22.));
        float focus=.5+.24*cos(a*11.)+.22*sin(a*7.);
        float fade=1.-smoothstep(1.,1.64+.09*wave,r);
        float tips=smoothstep(.71,.77,rays*focus+.85*fade-.42);
        float dash=pow(max(0.,cos(a*34.)),18.)*focus;
        float pulse=.1*cos(4.*clock)+.86;
        vec3 dye=mix(vec3(.19,.55,1.),vec3(1.,.44,.032),arrived);
        float light=fade*(.28*tips+.36*dash+.04)*pulse+.57*pow(fade,7.);
        light+=wave*(1.-smoothstep(.0,.03,abs(r-1.-age*1.05)));
        gl_FragColor=vec4(dye,light);
      }`,
  });
  const rays = new T.Mesh(new T.PlaneGeometry(3.5, 3.5), material);
  rays.position.z = -0.09;
  return rays;
}

export function makeWheel(deck: T.Texture, grand: T.Texture) {
  const group = new T.Group();
  const disc = new T.Group();
  const latch = new T.Group();
  const enamel = makeFaces();
  const bezel = new Relief();
  gilt(bezel, [
    [0.208, -0.057, 216],
    [0.961, -0.057, 218],
    [0.993, -0.02, 244],
    [1, 0.035, 264],
    [0.98, 0.065, 248],
    [0.956, 0.072, 218],
    [0.946, 0.068, 212],
    [0.936, 0.048, 254],
    [0.878, 0.049, 263],
    [0.866, 0.08, 255],
    [0.844, 0.092, 241],
    [0.826, 0.062, 214],
    [0.817, 0.036, 220],
    [0.814, 0.005, 267],
  ]);
  gilt(bezel, [
    [0.26, 0.0, 252],
    [0.25, 0.057, 241],
    [0.234, 0.076, 212],
    [0.21, 0.084, 226],
    [0.188, 0.096, 270],
    [0.185, 0.03, 218],
  ]);
  prizes.forEach((_, i) => {
    const a = (i - 0.5) * step;
    // Tapered spokes and the chase lights share the same rotating relief.
    bezel.draw(4, 2, (u, v) => {
      const w = (u - 0.5) * (0.014 + v * 0.018);
      const y = 0.225 + v * 0.62;
      return [
        c(a) * w + y * s(a),
        -s(a) * w + y * c(a),
        0.046 + 0.021 * s(Math.PI * u),
        (832 + 52 * u) / 1254,
        1 - (259 + 104 * v) / 1254,
      ];
    });
    star(bezel, a, 0.912, 0.092, 0.087);
    for (const offset of [-0.2, 0, 0.2]) {
      const angle = a + step * (0.5 + offset);
      bezel.draw(10, 3, (u, v) => {
        const radius = 0.021 * (1 - v * 0.98);
        const x = s(tau * u) * radius,
          y = c(tau * u) * radius;
        return [0.911 * s(angle) + x, 0.911 * c(angle) + y, 0.069 + 0.018 * v, angle, -2];
      });
    }
  });
  const gold = raceTrim(deck);
  disc.add(new T.Mesh(bezel.geometry(), gold), enamel.mesh);
  const hub = new Relief();
  hub.draw(64, 6, (u, v) => {
    const x = s(tau * u) * v,
      y = c(tau * u) * v;
    return [0.199 * x, 0.199 * y, 0.139 - 0.049 * v * v, (225 + 54 * x) / 1024, 1 - (1052 - 54 * y) / 1536];
  });
  const seal = new T.MeshBasicMaterial({ map: grand, side: T.DoubleSide, toneMapped: false });
  seal.color.setRGB(0.008, 0.38, 1.28);
  const medallion = new T.Mesh(hub.geometry(), seal);
  const boss = new Relief();
  star(boss, 0, 0, 0.174, 0.146);
  const emblem = new T.Mesh(boss.geometry(), gold);
  medallion.add(emblem);

  const hand = new Relief();
  star(hand, 0, -0.006, 0.132, 0.217);
  hand.draw(6, 2, (u, v) => {
    const width = 0.006 + v * 0.186;
    return [(u - 0.5) * width, -0.21 + 0.193 * v, 0.198 + 0.011 * s(u * Math.PI), s(u * Math.PI), -3];
  });
  // Keep the top bearing and its sculpted wings still as the lever deflects.
  const mount = new Relief();
  mount.draw(28, 8, (u, v) => [
    (u - 0.5) * 0.632,
    0.917 + v * 0.203,
    0.182 + 0.012 * s(u * Math.PI),
    (19 + 720 * u) / 1254,
    1 - (1179 - 252 * v) / 1254,
  ]);
  const cap = new T.Mesh(mount.geometry(), gold);
  latch.position.y = 1.008;
  latch.add(new T.Mesh(hand.geometry(), gold));
  const burst = speedLines();
  group.add(disc, medallion, latch, cap, burst);
  let wonAt = -1;
  function update(time: number, angle: number, deflection: number, wonIndex: number) {
    const spin = (angle * Math.PI) / 180;
    disc.rotation.z = -spin;
    latch.rotation.z = deflection * 0.44;
    gold.uniforms.clock.value = time;
    gold.uniforms.winner.value = wonIndex;
    enamel.mesh.material.uniforms.phase.value = spin + time * 0.46;
    enamel.mesh.material.uniforms.winner.value = wonIndex;
    if (wonIndex < 0) wonAt = -1;
    else if (wonAt < 0) wonAt = time;
    const age = wonAt < 0 ? -1 : time === 0 ? 1 : time - wonAt;
    burst.material.uniforms.clock.value = time;
    burst.material.uniforms.age.value = age;
    emblem.rotation.z = 0.1 * s(time * 3);
    emblem.scale.setScalar(age < 0 ? 1 + 0.06 * deflection : 1 + 0.28 * Math.exp(-5 * age) * s(age * 19));
  }
  function dispose() {
    group.traverse((obj) => {
      if (obj instanceof T.Mesh) obj.geometry.dispose();
    });
    gold.dispose();
    seal.dispose();
    burst.material.dispose();
    enamel.mesh.material.dispose();
    enamel.labels.dispose();
  }
  return { group, update, dispose };
}
