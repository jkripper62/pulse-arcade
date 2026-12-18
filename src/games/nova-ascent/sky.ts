import * as T from 'three';

// The horizon travels down through the climb. Sun glints, comet trails,
// the slipstream and the eclipse are evaluated in camera space.
export function makeSky(plate: T.Texture) {
  const uniforms = {
    plate: { value: plate },
    time: { value: 0 },
    aspect: { value: 1 },
    night: { value: 0 },
    solar: { value: 0 },
    rise: { value: 0 },
    impact: { value: 0 },
    phase: { value: 0 },
    glance: { value: 0 },
    eclipse: { value: new T.Vector2(0, 0.29) },
  };
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 coord;
 void main(){coord=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `varying vec2 coord;
 uniform sampler2D plate;
 uniform float time,aspect,night,solar,rise,impact,phase,glance;
 uniform vec2 eclipse;
 float hash(vec2 p){
   vec3 p3=fract(vec3(p.xyx)*.1031);
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
 }
 void main(){
 vec2 xy=(coord-.5)*vec2(aspect,1.);
 vec2 s=xy-eclipse;
 float r=length(s);
 float shock=1.-smoothstep(.0,.035,abs(length(xy-vec2(0.,.21))-.78*impact));
 float wide=smoothstep(.58,1.55,aspect);
 vec2 uv=vec2(.5+(coord.x-.5)*mix(.626,.985,wide),1.-(1.-coord.y)*mix(1.69,1.065,wide));
 uv+=vec2(.025*glance,.004*sin(time*.72)+.44*rise)+xy*shock*.016;
 uv.x=clamp(uv.x,.001,.999);
 float thaw=smoothstep(.0,.26,uv.y);
 vec3 col=texture2D(plate,uv).rgb;
 col=mix(vec3(.002,.005,.041),col,.28+.72*thaw);
 // The illustration crops the planet's upper limb. Complete the curve
 // against the stratosphere as the camera climbs past the top of the plate.
 float altitude=max(0.,uv.y-1.);
 float arc=length((uv-vec2(.486,.782))*vec2(5.70,4.09));
 float limb=1.-smoothstep(.986,1.004,arc);
 vec3 sky=mix(vec3(.002,.047,.50),vec3(.002,.004,.055),smoothstep(.0,.4,altitude));
 vec3 cap=mix(vec3(.007,.087,.57),vec3(.25,.88,1.),smoothstep(.398,.593,uv.x));
 cap=mix(cap,vec3(.82,.98,1.),smoothstep(.91,.994,arc)*.8);
 vec3 upper=mix(sky,cap,limb)+vec3(.65,.95,1.)*exp(-abs(arc-.995)*85.);
 col=mix(col,upper,smoothstep(.979,1.009,uv.y));
 vec2 sun=(uv-vec2(.273,.719))*vec2(1.5,1.);
 float flare=exp(-abs(sun.y)*430.-abs(sun.x)*14.)+exp(-length(sun)*24.);
 col+=vec3(.26,.75,1.)*flare*(.43+.25*sin(time*2.1));
 // Shooting stars stay in the sky and fade before they cross the planets.
 float trail=fract(time*.144);
 vec2 meteor=(uv-vec2(.036+trail*.289,.66+.57*trail))*vec2(1.5,1.);
 float glint=exp(-abs(meteor.x-.76*meteor.y)*555.-abs(meteor.y)*30.);
 col+=vec3(.77,.94,1.)*glint*step(meteor.y,.002)*sin(trail*3.14159);
 col*=1.-.58*smoothstep(.31,1.16,abs(xy.x));
 float horizon=smoothstep(.25,.61,coord.y);
 vec3 space=mix(vec3(.009,.035,.117),vec3(.0015,.004,.03),horizon);
 space+=col*mix(.12,.012,horizon);
 vec2 u=(xy+vec2(.002*time,0.))*208.;
 float k=hash(floor(u));
 float v=(1.-smoothstep(0.,.24,length(fract(u)-.5)))*step(.971,k)*(.65+.35*sin(k*430.+time*2.));
 space+=vec3(.66,.8,1.)*v;
 col=mix(col,space,max(night,smoothstep(.05,.49,altitude)));
 vec2 delta=xy-vec2(0.,.15);
 float azimuth=atan(delta.y,delta.x);
 float lane=floor(azimuth*34.);
 float raySeed=hash(vec2(lane,11.));
 float lengthR=length(delta);
 float trailTip=fract(raySeed+time*(1.8+raySeed));
 float dash=(1.-smoothstep(.0,.07,abs(fract(azimuth*34.)-.5)))*
        smoothstep(.12,.35,lengthR)*smoothstep(.7,.93,raySeed)*
        (1.-smoothstep(.0,.29,abs(lengthR*1.4-trailTip)));
 col+=mix(vec3(.12,.62,1.),vec3(.54,.29,1.),raySeed)*dash*rise*1.55;
 float radius=mix(.11,.178,solar);
 float d=r-radius;
 float corona=exp(-abs(d)*135.)+.28*exp(-abs(d)*26.);
 float az=atan(s.y,s.x);
 float ray=pow(.5+.5*sin(az*67.+sin(az*19.-time*.33)*4.),5.);
 vec3 orb=vec3(.035,.44,1.)*corona*(1.5+ray*.45);
 orb+=vec3(.28,.96,1.)*exp(-abs(d)*430.)*3.;
 float point=length(s-vec2(radius*.708,radius*.707));
 orb+=vec3(.69,.98,1.)*exp(-point*61.)*4.;
 orb+=vec3(.44,.92,1.)*exp(-abs(s.y-radius*.707)*700.)*exp(-point*16.);
 col=mix(col, mix(vec3(.002,.004,.021),col,smoothstep(-.002,.002,d))+orb,solar);
 float pulse=1.-smoothstep(.0,.09,abs(coord.y-phase-.22*abs(xy.x)));
 col+=vec3(.58,.82,1.)*pulse*rise;
 col+=vec3(.22,.13,.04)*shock;
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return {
    mesh,
    u: uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
