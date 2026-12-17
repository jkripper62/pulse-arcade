import * as T from 'three';

// The raised emerald throttle faces the player. Match the DOM hit area and
// sides of the console to the same camera projection as the reels.
export function makeIgnition(atlas: T.Texture) {
  const mesh = new T.Group();
  const deck = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      vertexShader: `varying vec2 v;
      void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v;
      float strip(float d,float w){return 1.-smoothstep(w,w+.004,abs(d));}
      void main(){
        vec2 p=vec2(abs(v.x-.5),v.y);
        float f=p.x-.12*p.y;
        vec3 ink=vec3(.001,.004,.038),blue=vec3(.004,.065,.55);
        vec3 col=mix(blue,ink,.69+.26*cos(p.y*11.));
        float seam=p.y-.19+.84*max(0.,p.x-.3);
        col+=vec3(.02,.17,.47)*strip(seam,.008);
        col+=vec3(.04,.31,.81)*strip(seam-.32,.004);
        float rim=p.x-.39-.24*abs(p.y-.4);
        col=mix(col,blue*(.48+.45*p.y),smoothstep(.0,.009,rim));
        col+=vec3(.05,.34,.68)*strip(rim,.004);
        float slot=abs(p.y-.042);
        float ramp=p.x-.37-.41*(p.y-.04);
        float slats=strip(ramp,.012)+strip(ramp-.036,.012)+strip(ramp-.072,.012);
        col=mix(col,vec3(1.,.54+.37*p.y,.009),slats*strip(slot,.028));
        col=mix(col,ink,.76*smoothstep(.68,.87,v.y));
        float rail=abs(p.y-.982);
        col+=vec3(.0,.34,.94)*strip(rail,.009);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  deck.position.set(0, -3.994, -0.06);
  mesh.add(deck);

  const cap = new T.PlaneGeometry(1, 1, 28, 18);
  const pos = cap.attributes.position,
    uv = cap.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    const lip = Math.max(Math.pow(2 * x, 6), Math.pow(2 * y, 6));
    pos.setZ(i, 0.045 * (1 - lip));
    uv.setXY(i, (58 + (x + 0.5) * 578) / 1254, 1 - (876 + (0.5 - y) * 346) / 1254);
  }
  const coat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      atlas: { value: atlas },
      time: { value: 0 },
      busy: { value: 0 },
      down: { value: 0 },
    },
    vertexShader: `varying vec2 local, tex;
      void main(){
        local=position.xy; tex=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 local, tex;
      uniform sampler2D atlas;
      uniform float time, busy, down;
      void main(){
        vec4 tone=texture2D(atlas,tex);
        float sweep=fract(time*.32)*3.6-1.1;
        float flare=exp(-abs(local.x-.3*local.y-sweep)*16.);
        tone.rgb=mix(tone.rgb,vec3(.96,.09,.014)*(.25+tone.g*.86),busy*step(tone.r,tone.g));
        tone.rgb=tone.rgb*(1.04-.25*down)+vec3(.6,.84,1.)*flare;
        gl_FragColor=tone;
        #include <colorspace_fragment>
      }`,
  });
  const key = new T.Mesh(cap, coat);
  mesh.add(key);
  let pressed = 0;
  return {
    mesh,
    update(time: number, dt: number, cab: number, busy: boolean, down: boolean, still: boolean) {
      pressed = still ? 0 : T.MathUtils.damp(pressed, down ? 1 : 0, 32, dt);
      deck.scale.set(cab * 1.004, 2.146, 1);
      coat.uniforms.time.value = time;
      coat.uniforms.down.value = pressed;
      coat.uniforms.busy.value = busy ? 1 : 0;
      const rebound = 1 - 0.045 * pressed + 0.009 * Math.sin(time * 3.35);
      key.scale.set(cab * 0.33 * rebound, 0.958 * rebound, 1);
      key.position.set(0, -4.406 - 0.024 * pressed, 0);
      key.rotation.x = 0.026 * Math.sin(time * 3.35) - pressed * 0.06;
    },
    dispose() {
      cap.dispose();
      coat.dispose();
      deck.material.dispose();
      deck.geometry.dispose();
    },
  };
}
