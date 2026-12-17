import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { ROCKET_IDS, type RocketId } from '../triple-rocket/math';
import { colors } from './director';

// A single opaque lighting pass shared by the mirrored wings, hull, visor,
// fan and pad. The GLB livery atlas stores the finishes in four rows of four.
const vertexShader = `
  varying vec2 tile;
  varying vec3 nrm, eye, local;
  void main(){
    vec4 view = modelViewMatrix * vec4(position, 1.);
    local = position;
    tile = uv;
    nrm = normalMatrix * normal;
    eye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }`;
const fragmentShader = `
  uniform vec3 dye, power;
  uniform float clock;
  uniform sampler2D livery;
  varying vec2 tile;
  varying vec3 nrm, eye, local;

  float sq(float x) {return x*x;}
  float flare(float x, float w){return exp(-sq(x/w));}
  vec3 visor(vec2 uv, vec3 view) {
    // The apparent position of sky and sun move as the canopy banks.
    vec2 p=uv+vec2(.075*view.x+.014*sin(clock*1.3),.04*view.y+.006*sin(clock*1.75));
    float horizon=.61-.53*sq(1.92*p.x-1.08);
    float sky=flare(p.x-.78,.3)*smoothstep(.1,.95,p.y);
    vec3 c=mix(vec3(.0015,.003,.046),vec3(.004,.28,1.),sky);
    c+=vec3(.0,.105,.49)*flare(p.y-horizon,.022);
    c+=vec3(.004,.05,.19)*smoothstep(horizon-.08,horizon+.17,p.y);
    c+=vec3(.0,.25,.62)*flare(p.x-.095-.17*sq(p.y),.028);
    vec2 glint=p-vec2(.742,.69);
    float s=length(vec2(glint.x+.41*glint.y,glint.y*.58));
    c+=vec3(.03,.48,1.)*flare(s,.10);
    c+=vec3(1.)*(1.-smoothstep(.067,.082,s));
    c+=vec3(.72,.97,1.)*(1.-smoothstep(.017,.025,length(glint+vec2(-.064,.161))));
    float arc=p.x-.069-.26*sq(p.y+.15);
    c+=vec3(.83,.93,1.)*flare(arc,.013)*smoothstep(.55,.82,p.y);
    return c;
  }
  void main(){
    float heat=power.x, hit=power.y;
    vec3 n=normalize(nrm);
    vec3 v=normalize(eye);
    if(dot(n,v)<0.) n=-n;
    vec3 reflection=reflect(-v,n);
    float f=max(dot(n,v),0.);
    float sun=dot(n,normalize(vec3(-.46,.72,.71)));
    vec2 field=tile*4.;
    float index=floor(field.x)+4.*floor(field.y);
    vec2 uv=(fract(field)-.09375)/.8125;
    vec3 enamel=texture2D(livery,tile).rgb;
    float edge=smoothstep(.015,.20,f);
    float hot=flare(length(reflection-vec3(-.74,.56,.38)),.27);
    float cut=reflection.x+.20*n.y;
    vec3 light=enamel;
    if(index<4.) {
      // Hard, vibrant transitions at the edge of the key and bounce light.
      float value=.12+.68*smoothstep(-.76,.75,sun)+.43*smoothstep(.12,.193,sun);
      light*=value;
      light+=enamel*.34*flare(f-.34,.15);
      float stripe=flare(f-.245,.062)*smoothstep(-.39,.45,n.y);
      light+=vec3(.97,.82,.63)*stripe*1.02;
      light+=vec3(1.,.94,.77)*hot*1.13;
      light+=vec3(.67,.75,1.)*.53*flare(cut-.905,.042)*smoothstep(-.1,.74,n.y);
      light+=vec3(1.,.82,.61)*.34*smoothstep(.78,.975,n.y);
      light*=.08+.92*edge;
    } else if(index<6.){
      float band=.78*flare(cut,.21)+.86*flare(cut-.87,.14)+.69*flare(cut+.76,.13);
      float glint=flare(local.x-.008,.021)+.62*flare(abs(local.x)-.172,.009);
      float gold=clamp(.16+.56*sun+.32*band+.12*(index-4.),0.,1.);
      light=mix(vec3(.28,.026,.001),vec3(1.,.6,.001),gold);
      light+=vec3(1.,.67,.053)*.34*smoothstep(.32,.82,gold);
      light+=vec3(1.,.83,.61)*(.64*smoothstep(.65,.86,band)+glint);
      light*=.27+.73*edge;
    } else if(index<7.){
      float l=.51+.18*sun+.15*reflection.y-.56*uv.y+.26*uv.x;
      light=enamel*vec3(1.,.58,.32)*(.04+1.41*smoothstep(.14,.89,l))*smoothstep(.12,.63,uv.x);
      light+=vec3(1.,.54,.035)*.36*(1.-uv.y)*heat;
      light*=1.-.68*smoothstep(.78,.98,uv.y);
    } else if(index<8.){
      light=enamel*vec3(1.,.73,.25)*(.12+1.06*smoothstep(-.21,.86,sun))+vec3(1.,.86,.28)*max(hot,heat*.57);
    } else if(index==10.){
      light=visor(uv,v);
    } else {
      light*=.54+.77*smoothstep(-.28,.87,sun);
      light+=vec3(.27,.36,.6)*hot;
      if(index==11.) light+=dye*heat*(1.14+.17*sin(17.*clock));
    }
    if(index>=12.&&index<15.){
      float radius=length(local.xz);
      float wake=fract(radius*4.-power.z);
      float ring=exp(-abs(wake-.48)*15.)*smoothstep(.04,.16,radius);
      float inner=exp(-radius*(28.-15.*heat));
      light+=dye*(heat*4.*inner+heat*heat*ring*1.5);
    }
    if(index==14.) light+=vec3(.91,.29,.03);
    float sweep=dot(local,vec3(.53,1.,.25))+.05*n.x;
    float sheen=flare(sweep-(fract(clock*.23)*1.92-.91),.048);
    light+=vec3(.75,.95,1.)*sheen*(.048+.13*heat)+hit*(.24+enamel*.52);
    gl_FragColor=vec4(light,1.);
    #include <colorspace_fragment>
  }`;

/** Clone only the articulated transforms. useLoader owns the meshes and atlas. */
export function makeShip(id: RocketId, fleet: Object3D) {
  const body = new Group();
  const pad = new Group();
  const ship = fleet.getObjectByName(id)!.clone();
  const platform = fleet.getObjectByName('LaunchPad')!.clone() as Mesh;
  const dye = new Color(colors[ROCKET_IDS.indexOf(id)]);
  const power = new Vector3();
  const livery = (platform.material as MeshStandardMaterial).map;
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    uniforms: {
      dye: { value: dye },
      power: { value: power },
      clock: { value: 0 },
      livery: { value: livery },
    },
  });
  platform.material = material;
  ship.traverse((part) => {
    if (part instanceof Mesh) part.material = material;
  });
  body.add(ship);
  pad.add(platform);

  const port = ship.getObjectByName(id + 'Port')!;
  const starboard = ship.getObjectByName(id + 'Starboard')!;
  const vanes = ship.getObjectByName(id + 'Vanes')!;
  const fan = ship.getObjectByName(id + 'Fan')!;
  const phase = id === 'purple' ? 0 : id === 'red' ? 2 : 4;
  let lastTime = 0,
    speed = 0;
  function update(time: number, form: number, hit: number, flight: number, thrust: number, surge: number) {
    const charge = (form - 1) * 0.5;
    const pressure = thrust * (1 - flight) + flight;
    const dt = Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    const wave = Math.sin(2 * time + phase);
    material.uniforms.clock.value = time + phase;
    power.set(pressure + 0.14 * surge, hit, time * 1.7 + phase);

    // Rotor inertia prevents phase jumps on crystal impact or launch.
    const demand = 0.12 + 2.55 * pressure + 1.1 * surge + 2.58 * hit + 2.8 * flight;
    speed += (demand - speed) * (1 - Math.exp(-7 * dt));
    fan.rotation.z = time === 0 ? 0 : (fan.rotation.z - speed * dt) % (Math.PI * 2);
    // Open both primary wings progressively and deploy the lower vanes
    // in two stages. Fold against the hull on the high-speed climb.
    const open = (0.64 * charge + 0.36 * pressure) * (1 - flight);
    // Both servos initially dip, then spring outwards on each arrival.
    // hit is the director's exponential envelope, so the bounce stays
    // synchronized on dropped frames without another animation clock.
    const rebound = hit > 0.003 ? hit * Math.cos(4.35 * Math.log(hit)) : 0;
    const sweep = -0.077 + 0.17 * open + 0.014 * wave - 0.133 * rebound + 0.029 * surge - 0.065 * flight;
    const feather = 0.326 * (1 - open) + 0.39 * flight;
    port.rotation.set(0.04 * wave, -feather, -sweep);
    starboard.rotation.set(0.04 * wave, feather, sweep);
    const width = 0.968 + 0.024 * open;
    port.scale.x = -width;
    starboard.scale.x = width;
    vanes.rotation.x = 0.44 - 0.35 * open + 0.03 * wave + 0.28 * flight - 0.24 * rebound;
    vanes.scale.x = 0.9 + 0.21 * open + 0.085 * rebound;
    platform.rotation.y = time * 0.13 + phase;
  }
  update(0, 1, 0, 0, 0, 0);
  return {
    body,
    pad,
    update,
    dispose() {
      material.dispose();
    },
  };
}
