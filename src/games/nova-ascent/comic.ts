import * as T from 'three';
import { smooth } from './director';

// A single draw call for glossy accents. Each instance has a world-space
// center and an independently rotating billboard that stays legible in a bank.
export function makeComicPops(atlas: T.Texture) {
  const cap = 100;
  const pose = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage);
  const style = new T.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(T.DynamicDrawUsage);
  const quad = new T.PlaneGeometry();
  const geo = new T.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  geo.setAttribute('pose', pose);
  geo.setAttribute('style', style);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { atlas: { value: atlas } },
    vertexShader: `
      attribute vec4 pose;
      attribute vec2 style;
      varying vec2 tile;
      varying float opacity;
      void main(){
        vec4 center=modelViewMatrix*vec4(pose.xy,.12,1.);
        float c=cos(pose.w),s=sin(pose.w);
        center.xy+=mat2(c,s,-s,c)*position.xy*pose.z;
        gl_Position=projectionMatrix*center;
        // Keep clear of adjacent tiles on the lowest mip levels.
        tile=(vec2(mod(style.x,2.),1.-floor(style.x*.5))+.025+.95*uv)*.5;
        opacity=style.y;
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 tile;
      varying float opacity;
      void main(){
        gl_FragColor=texture2D(atlas,tile);
        gl_FragColor.a*=opacity;
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 16;
  let count = 0;

  function pop(tile: number, x: number, y: number, size: number, rotation: number, alpha = 1) {
    if (count >= cap || alpha <= 0 || size <= 0) return;
    pose.setXYZW(count, x, y, size, rotation);
    style.setXY(count++, tile, alpha);
  }

  // Alternating arcs around the porthole, with the last pair falling back.
  function collect(x: number, y: number, age: number) {
    if (age < 0 || age > 0.73) return;
    for (let j = 0; j < 6; j++) {
      const u = (age - 0.021 * j) / 0.62;
      if (u < 0 || u >= 1) continue;
      const side = j % 2 ? 1 : -1;
      const d = 1 - Math.exp(-6 * u);
      const size = (j < 2 ? 0.29 : 0.19) * smooth(0, 0.16, u) * (1 - smooth(0.56, 1, u));
      pop(
        j === 1 ? 3 : j < 4 ? 0 : 2,
        x + side * (0.28 + (0.23 + 0.036 * j) * d),
        y + (0.83 - 0.19 * j) * d + 0.34 * u - 1.35 * u * u,
        size,
        side * (u * (j === 1 ? 0.55 : 4.2) - 0.4),
      );
    }
  }

  function plume(x: number, pad: number, age: number, launching: boolean) {
    if (age < 0 || age >= 1) return;
    const radius = launching ? 1.62 : 0.66;
    for (let j = 0; j < 12; j++) {
      const side = j % 2 ? 1 : -1;
      const f = (age - (j % 6) * 0.032) / 0.84;
      if (f < 0 || f > 1) continue;
      const d = 1 - Math.exp(-4 * f);
      const puff = j < 8;
      const height = (puff ? 0.09 + 0.028 * j : 0.55 + 0.12 * (j - 8)) * d;
      const size = (puff ? 0.43 : 0.23) * radius * smooth(0, 0.21, f) * (1 - smooth(0.45, 1, f));
      pop(
        puff ? 1 : j < 10 ? 3 : 0,
        x + side * radius * (0.14 + 0.115 * (j % 4) + 0.55 * d),
        pad + radius * (height - 0.17 * f * f),
        size,
        side * (f * (puff ? 1 : 3) - 0.2),
        1 - smooth(0.55, 1, f),
      );
    }
  }
  function finish() {
    mesh.visible = count > 0;
    geo.instanceCount = count;
    if (count) pose.needsUpdate = style.needsUpdate = true;
    count = 0;
  }
  return {
    mesh,
    pop,
    collect,
    plume,
    finish,
    dispose() {
      mat.dispose();
      geo.dispose();
      quad.dispose();
    },
  };
}
