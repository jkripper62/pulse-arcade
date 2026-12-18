import * as T from 'three';
import { colors, reelLayout, smooth, type Director } from './director';
import { ROCKET_IDS } from '../triple-rocket/math';
import { makeComicPops } from './comic';

// A swept plume in nozzle space. Project the radial coordinate along the
// camera-facing side of the jet so its incandescent core survives a bank.
export function exhaust(index: number) {
  const geometry = new T.BufferGeometry(),
    v = [],
    uv = [],
    faces = [];
  for (let j = 0; j <= 32; j++) {
    const t = j / 32;
    for (let i = 0; i <= 20; i++) {
      const a = (i * Math.PI) / 10;
      v.push(Math.cos(a), -t, Math.sin(a));
      uv.push(i / 20, t);
      const p = j * 21 + i;
      if (j && i) faces.push(p - 22, p - 21, p, p - 22, p, p - 1);
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  const m = new T.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: {
      hue: { value: new T.Color(colors[index]) },
      time: { value: 0 },
      heat: { value: 0 },
      flight: { value: 0 },
    },
    vertexShader: `
      varying vec2 jet;
      uniform float time, heat, flight;
      void main(){
        float t=uv.y;
        vec3 eye=-modelViewMatrix[3].xyz;
        vec2 view=normalize(vec2(dot(modelViewMatrix[0].xyz,eye),dot(modelViewMatrix[2].xyz,eye)));
        jet=vec2(dot(position.xz,vec2(view.y,-view.x)),t);
        vec3 p=position;
        float bell=.055 + .136*heat;
        float spread=(.026+.094*heat)*sin(t*2.66);
        float freeJet=smoothstep(0.,.07,flight);
        float foot=(1.-freeJet)*(.015+.19*heat*heat)*smoothstep(.62,1.,t);
        p.xz*=(bell+spread+foot)*(1.-freeJet*.76*t);
        p.x+=t*(.005+.019*flight)*sin(t*7.-time*8.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 jet;
      uniform vec3 hue;
      uniform float time, heat, flight;
      void main(){
        float t=jet.y;
        float wave=sin(t*14.-time*15.);
        float r=abs(jet.x+.03*wave*t);
        float power=smoothstep(.46,.92,heat);
        float grounded=power*(1.-smoothstep(0.,.085,flight));
        // A candle tip gradually opens into a flared column at the pad.
        float width=mix(.91*(1.-t),.62+.13*smoothstep(.42,1.,t),grounded);
        width+=.04*wave*sin(t*3.14159);
        float tooth=.5+.5*cos(jet.x*27.+1.1*wave);
        float edge=width-r;
        float alpha=smoothstep(-.055,.035,edge);
        float light=smoothstep(.065,.14,edge-.115*t*tooth);
        float core=smoothstep(.25,.34,edge-.08*t*tooth);
        vec3 ink=mix(vec3(1.,.065,.004),hue,power);
        vec3 glow=mix(vec3(1.,.63,.01),mix(hue,vec3(1.),.27),power);
        vec3 lit=mix(mix(ink,glow,light),vec3(1.,1.,.86),core);
        gl_FragColor=vec4(lit,alpha);
        #include <colorspace_fragment>
        gl_FragColor.rgb=gl_FragColor.rgb*alpha + ink*max(0.,edge+.27)*.24;
      }`,
  });
  const mesh = new T.Mesh(geometry, m);
  mesh.position.y = -0.498;
  mesh.renderOrder = 3;
  // Screen-facing flares spread from the pad under the rising engine.
  const sheet = new T.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: {
      hue: m.uniforms.hue,
      time: m.uniforms.time,
      heat: m.uniforms.heat,
      power: { value: 0 },
      age: { value: 100 },
    },
    vertexShader: `
      varying vec2 p;
      void main(){
        p=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform vec3 hue;
      uniform float time, heat, power, age;
      float spike(vec2 point,vec2 tip,float thickness){
        float f=clamp(dot(point,tip)/dot(tip,tip),0.,1.);
        return thickness*(1.-f)-length(point-f*tip);
      }
      void main(){
        float full=smoothstep(.86,1.,power);
        float blast=1.-smoothstep(0.,.68,age);
        float x=abs(p.x), y=p.y;
        float flare=exp(-abs(y)*32.-x*(6.-3.7*power));
        float corona=exp(-length(p*vec2(3.,4.5)));
        float strength=smoothstep(.44,1.,power);
        float scale=.38+.45*strength+.13*full+.21*blast;
        float beat=sin(time*14.+sign(p.x)*2.);
        vec2 q=vec2(x,y)/scale;
        float jet=spike(q,vec2(.76+.06*beat,.17),.135);
        jet=max(jet,spike(q,vec2(.66,.53+.08*beat),.16));
        jet=max(jet,spike(q,vec2(.41,.78-.09*beat),.137));
        jet=max(jet,.34-length(q*vec2(.6,1.42)));
        float a=smoothstep(-.018,.008,jet)*smoothstep(-.084,.035,y)*strength;
        vec3 shell=mix(hue,vec3(1.),smoothstep(.035,.09,jet));
        float crest=length(vec2(p.x,p.y*4.3));
        float wave=fract(time*1.86);
        float ripple=exp(-abs(crest-.12-.76*wave)*39.)*(1.-wave)*full;
        float radius=length(vec2(p.x,p.y-.2));
        float shock=exp(-abs(radius-.08-.9*(1.-exp(-age*4.6)))*40.)*blast;
        float light=(.77*flare+.23*corona+.51*ripple)*heat*heat;
        vec3 hot=mix(vec3(1.,.41,.05),hue,strength);
        vec3 color=hot*light+vec3(1.,.88,.57)*(flare*(.14+full*.54)+shock+blast*corona);
        gl_FragColor=vec4(shell,a);
        #include <colorspace_fragment>
        gl_FragColor.rgb=(gl_FragColor.rgb*a+color)*(1.-smoothstep(.82,1.,max(x,abs(y))));
      }`,
  });
  const wash = new T.Mesh(new T.PlaneGeometry(), sheet);
  wash.renderOrder = 4;
  return {
    mesh,
    wash,
    update(t: number, flight: number, hit: number, pressure: number, surge: number, tail: number) {
      const heat = pressure + 0.15 * surge + hit * 0.3;
      mesh.visible = pressure > 0 || flight > 0;
      m.uniforms.time.value = t + index * 1.47;
      m.uniforms.flight.value = flight;
      m.uniforms.heat.value = Math.max(heat, flight);
      mesh.scale.y = T.MathUtils.lerp(tail, 2.23, flight);
    },
    outwash(x: number, y: number, size: number, power: number, age: number) {
      wash.visible = power > 0.25;
      if (!wash.visible) return;
      wash.position.set(x, y, 0.19);
      wash.scale.setScalar(size);
      sheet.uniforms.power.value = power;
      sheet.uniforms.age.value = age;
    },
    dispose() {
      wash.geometry.dispose();
      sheet.dispose();
      geometry.dispose();
      m.dispose();
    },
  };
}

// A single point batch for the stardust, charging arcs, launch spray and bursts.
export function makeSparks(atlas: T.Texture) {
  const comic = makeComicPops(atlas);
  const cap = 1600;
  const position = new T.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage);
  const data = new T.BufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage);
  const g = new T.BufferGeometry();
  g.setAttribute('position', position);
  g.setAttribute('spark', data);
  const m = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    uniforms: { px: { value: 1 } },
    vertexShader: `attribute vec4 spark; varying vec3 light;uniform float px;
    void main(){light=spark.rgb;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_PointSize=clamp(spark.a*px,1.,148.);}`,
    fragmentShader: `varying vec3 light;
   void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);
   if(r>1.)discard;
   float glare=pow(1.-r,3.)+.21*exp(-66.*abs(p.x*p.y))*(1.-r);
   gl_FragColor=vec4(light,glare);
   }`,
  });
  const mesh = new T.Points(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  mesh.add(comic.mesh);
  const dyes = colors.map((c) => new T.Color(c));
  const gold = new T.Color(1, 0.69, 0.25),
    ice = new T.Color(0.35, 0.85, 1),
    white = new T.Color(1, 0.96, 0.83);
  const rnd = Array.from({ length: cap }, (_, i) => {
    const r = Math.sin(i * 91.613) * 451.25;
    return r - Math.floor(r);
  });
  let n = 0;
  function spark(x: number, y: number, c: T.Color, s: number, l: number) {
    if (n === cap || l <= 0) return;
    position.setXYZ(n, x, y, 0.12);
    data.setXYZW(n++, c.r * l, c.g * l, c.b * l, s);
  }
  function update(
    t: number,
    dir: Director,
    width: number,
    screen: number,
    pixels: number,
    ships: T.Group[],
    pressure: number[],
    pad: number,
    flight: number,
    still: boolean,
  ) {
    n = 0;
    m.uniforms.px.value = pixels / 1000;
    const time = still ? 0 : t;
    for (let i = 0; i < 156; i++) {
      const x = (((i * 0.61803) % 1) - 0.5) * screen + 0.15 * Math.sin(time * 0.52 + i);
      const y = ((rnd[i] * 10 + time * 0.14) % 10) - 5;
      if (dir.wheel || (!dir.flight && !dir.award && y < pad)) continue;
      spark(x, y, i % 4 ? white : ice, i % 13 ? 5 : 16, 0.48 + 0.34 * Math.sin(i + time * 1.8));
    }
    if (!still) {
      for (const { event, start, duration } of dir.trails) {
        const ix = ROCKET_IDS.indexOf(event.id);
        const u = (t - start) / duration;
        const x0 = (event.col - 2) * width * reelLayout.pitch,
          y0 = reelLayout.y + (1 - event.row) * reelLayout.row;
        for (let j = 0; j < 34; j++) {
          const p = u - j * 0.009;
          if (p < 0 || p > 1) continue;
          const f = p * p * (3 - 2 * p);
          const x = x0 + (ships[ix].position.x - x0) * f + Math.sin(p * Math.PI) * 0.45 * (ix === 2 ? -1 : 1);
          const y = y0 + (ships[ix].position.y - y0) * p + 0.48 * Math.sin(p * Math.PI);
          spark(x, y, dyes[ix], (1 - j / 36) * (j === 0 ? 138 : 71), 1.32 - j / 34);
          if (j === 0 || j === 12 || j === 23) {
            comic.pop(j ? 0 : 2, x, y, j ? 0.13 : 0.34, p * 3 + j);
          }
          if (j < 9) spark(x, y, white, 30 - j * 2, 1.2);
        }
      }
      for (let i = 0; i < 3; i++) {
        const h = t - dir.hit[i],
          ship = ships[i];
        if (!ship.visible) continue;
        if (dir.flight?.ids.includes(ROCKET_IDS[i])) {
          comic.plume(
            (i - 1) * width * 0.324,
            pad - 27 * flight * flight - 3.2 * smooth(0.07, 0.24, flight),
            flight * 4.9,
            true,
          );
        }
        if (!dir.flight && !dir.award) comic.collect(ship.position.x, ship.position.y, h);
        if (h >= 0 && h < 0.45) {
          spark(ship.position.x, ship.position.y, white, 180, 1 - h / 0.45);
          for (let j = 0; j < 47; j++) {
            const d = (0.2 + rnd[j]) * (1 - Math.exp(-7 * h));
            spark(
              ship.position.x + d * Math.cos(j * 3.3),
              ship.position.y + d * Math.sin(j * 3.3) - 0.7 * h * h,
              dyes[i],
              17,
              1 - h / 0.45,
            );
          }
        }
        if (!dir.flight && !dir.award) {
          const y = ship.position.y - ship.scale.y * 0.5;
          const force = pressure[i],
            surge = Math.exp(-6 * h);
          if (force <= 0) continue;
          const size = ship.scale.y * 50;
          spark(ship.position.x, y, dyes[i], size * (0.23 + 1.24 * force), 0.15 + force * 0.74);
          spark(ship.position.x, y, white, 9 + force * 26, 0.47 + 0.32 * force + surge);
          spark(ship.position.x, pad, dyes[i], size * (0.27 + 1.3 * force), force * 0.84 + surge);
          const age = t - dir.ignition[i];
          comic.plume(ship.position.x, pad, age, false);
          if (force > 0.55) {
            for (let j = 0; j < 4; j++) {
              const u = (time * 1.16 + j * 0.25 + i * 0.42) % 1;
              const side = j % 2 ? 1 : -1;
              const r = 0.14 * Math.sin(Math.PI * u) * force;
              comic.pop(
                j === 1 ? 0 : 2,
                ship.position.x + side * (0.29 + 0.34 * u),
                pad + 0.04 + u * (0.49 + 0.11 * j) * force,
                r,
                side * u * 2.6,
              );
            }
          }
          if (age >= 0 && age < 0.76) {
            const f = age / 0.76;
            for (let j = 0; j < 85; j++) {
              const a = j * 2.39996;
              const r = (0.34 + rnd[100 * i + j]) * (1 - Math.exp(-6 * f));
              spark(
                ship.position.x + 0.68 * Math.cos(a) * r,
                pad + 0.12 + r * Math.abs(Math.sin(a)) - 0.59 * f * f,
                j % 3 ? dyes[i] : gold,
                (13 + 29 * rnd[j]) * (1 - f),
                1.92 * (1 - f),
              );
            }
          }
          // Hot gas deflects off the deck. Its sparks first race outwards,
          // then curl back up beside the wings before losing their light.
          const count = Math.floor(72 * force * force + 21 * surge);
          for (let j = 0; j < count; j++) {
            const seed = rnd[81 * i + j];
            const f = (seed + time * (1.22 + rnd[j + 12] * 0.87)) % 1;
            const d = (0.13 + 0.21 * force + 0.09 * surge) * (1 - Math.exp(-4 * f)) * ship.scale.y;
            const side = (j % 2 ? 1 : -1) * (0.47 + 0.56 * rnd[j + 51]);
            const rise = (0.13 + 0.99 * force) * (0.25 + rnd[j + 35]);
            spark(
              ship.position.x + side * d + 0.035 * Math.sin(f * 10 + j),
              pad + rise * f * f + 0.065 * Math.sin(f * 6 + j),
              j % 3 ? dyes[i] : j % 2 ? gold : white,
              (7 + rnd[j + 58] * 16) * (1 - 0.6 * f),
              (0.37 + 1.24 * force + surge) * (1 - f * f),
            );
          }
        }
      }
      const splash = (flight - 0.38) / 0.4;
      if (splash > 0 && splash < 1) {
        for (let i = 0; i < 22; i++) {
          const a = i * 2.39996,
            d = (0.8 + 4.8 * rnd[i]) * splash;
          comic.pop(
            i % 3 ? 0 : 2,
            d * Math.cos(a),
            2.45 + d * Math.sin(a) - 4.8 * splash * splash,
            (0.19 + 0.27 * rnd[i + 41]) * Math.sin(Math.PI * splash),
            i + splash * 4,
          );
        }
        for (let i = 0; i < 440; i++) {
          const a = i * 2.39996,
            d = (0.65 + rnd[i] * 5.5) * splash;
          spark(
            d * Math.cos(a),
            2.45 + d * Math.sin(a) - splash * splash * 4.8,
            i % 3 ? ice : white,
            3 + rnd[i + 50] * 12,
            smooth(0.0, 0.21, splash) * (1 - splash),
          );
        }
      }
      const et = dir.stormAge(t);
      if (et >= 0 && et < 7)
        for (let i = 0; i < 580; i++) {
          const b = i % 7;
          const life = et - b * 0.295;
          if (life < 0 || life > 2.1) continue;
          const r = (0.35 + rnd[i + 6]) * 1.8 * (1 - Math.exp(-2.2 * life));
          const a = i * 2.39996;
          const x = width * 0.46 * Math.sin(b * 4.7) + r * Math.cos(a);
          const y = 2.1 + 1.2 * Math.cos(b * 6.9) + r * Math.sin(a) - 1.15 * life * life;
          spark(x, y, i % 3 ? gold : white, 5 + rnd[i + 83] * 15, 1 - smooth(0.33, 2.1, life));
        }
    }
    comic.finish();
    g.setDrawRange(0, n);
    position.needsUpdate = data.needsUpdate = true;
  }
  return {
    mesh,
    update,
    dispose() {
      comic.dispose();
      g.dispose();
      m.dispose();
    },
  };
}

export function makeShower(atlas: T.Texture) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  // Revolved reeded edge with two distinct engraved faces using the compass motif.
  const profile = [
    [0, 0.077],
    [0.86, 0.077],
    [0.9, 0.111],
    [0.974, 0.111],
    [1, 0.082],
    [1, -0.082],
    [0.974, -0.111],
    [0.9, -0.111],
    [0.86, -0.077],
    [0, -0.077],
  ];
  for (let j = 0; j < profile.length; j++)
    for (let i = 0; i <= 56; i++) {
      const [r, z] = profile[j],
        a = (i * Math.PI) / 28,
        x = r * Math.cos(a),
        y = r * Math.sin(a);
      pos.push(x, y, z);
      uv.push((225 + x * 56) / 1024, 1 - (1052 - y * 56) / 1536);
      const k = j * 57 + i;
      if (i && j) idx.push(k - 58, k - 1, k, k - 58, k, k - 57);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({
    map: atlas,
    metalness: 0.56,
    roughness: 0.26,
    emissive: 0x4a2d0f,
    emissiveMap: atlas,
    side: T.DoubleSide,
  });
  const mesh = new T.InstancedMesh(g, m, 60);
  mesh.frustumCulled = false;
  const tmp = new T.Object3D();
  function update(elapsed: number, width: number, grand: boolean) {
    const duration = grand ? 5.2 : 2.6;
    mesh.visible = elapsed < duration && elapsed >= 0;
    if (!mesh.visible) return;
    mesh.count = grand ? 60 : 30;
    for (let i = 0; i < mesh.count; i++) {
      const p = elapsed - (i / mesh.count) * (duration - 2.14);
      const a = Math.sin(i * 683.2),
        b = Math.cos(i * 31.337);
      tmp.position.set(
        (i % 2 ? 1 : -1) * (width * (0.42 - 0.13 * Math.sin(p * 2.3)) + 0.44 * a + 0.52 * p * b),
        -5 + (14 + 1.5 * a) * p - 7.8 * p * p,
        1 + 0.49 * b + 1.25 * p,
      );
      tmp.rotation.set(i + 5 * p, 2 * i + 4 * p * (a + 0.8), p * 3 + i);
      tmp.scale.setScalar(p < 0 ? 0 : (0.145 + 0.06 * a) * smooth(0, 0.18, p));
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.dispose();
      g.dispose();
      m.dispose();
    },
  };
}
