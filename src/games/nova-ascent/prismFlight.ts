import * as T from 'three';
import { makeShip } from './ships';
import { exhaust } from './particles';
import { prismPose, startFlyby, type Flyby } from './prismMotion';

// The board is HTML. Cut a transparent window in the existing WebGL canvas
// above it, keeping the deck and peripheral sky in the regular camera pass.
export function makePrismFlight(gl: T.WebGLRenderer, fleet: T.Group, pops: T.Texture) {
  const surface = gl.domElement.closest('.na-world');
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
  camera.position.z = 4000;
  function actor(id: 'purple' | 'green') {
    const ship = makeShip(id, fleet);
    const plume = exhaust(id === 'purple' ? 0 : 2);
    ship.body.add(plume.mesh);
    return { ship, plume };
  }
  // A short spray of golden stars from the nozzle. Sample the flight path
  // instead of accumulating particles so skip, Turbo and resize never leave
  // trails on the next board. One instanced draw uses the existing star atlas.
  const quad = new T.PlaneGeometry();
  const uv = quad.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, 0.5 + uv.getY(i) * 0.5);
  const ink = new T.MeshBasicMaterial({ map: pops, transparent: true, depthWrite: false });
  const stars = new T.InstancedMesh(quad, ink, 18);
  stars.frustumCulled = false;
  stars.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const spark = new T.Object3D();
  function wake(flight: Flyby, elapsed: number) {
    const { width, pass } = flight;
    const ms = elapsed / pass.rate;
    let count = 0;
    for (let i = 0; i < 18; i++) {
      const born = (Math.floor(ms / 14) - i) * 14;
      if (born < 0) break;
      const age = (ms - born) / 252;
      const past = prismPose(flight, born * pass.rate);
      if (past.scale < width * 0.09) continue;
      const along = past.scale * (0.61 + age * 0.26);
      const across = Math.sin(born * 0.28) * past.scale * (0.19 + age * 0.09);
      const dx = Math.sin(past.roll),
        dy = Math.cos(past.roll);
      spark.position.set(
        past.x - width / 2 + dx * along + dy * across,
        -past.y - dy * along + dx * across,
        -width,
      );
      spark.rotation.z = 4 * age + born;
      spark.scale.setScalar((0.022 + 0.031 * Math.abs(Math.sin(born * 0.47))) * width * Math.sqrt(1 - age));
      spark.updateMatrix();
      stars.setMatrixAt(count++, spark.matrix);
    }
    stars.count = count;
    stars.instanceMatrix.needsUpdate = true;
  }
  const actors = { purple: actor('purple'), green: actor('green') };
  let current: 'purple' | 'green' | undefined;
  let raised = false;
  function render(flight: Flyby | undefined, width: number, height: number) {
    const time = performance.now();
    if (flight) startFlyby(flight.pass, time);
    const pose = flight && prismPose(flight, time - flight.pass.start);
    const show = !!pose?.visible;
    if (show !== raised) {
      raised = show;
      surface?.classList.toggle('na-front', show);
    }
    if (!flight || !pose?.visible) return;
    const { ship, plume } = actors[flight.pass.ship];
    if (current !== flight.pass.ship) {
      current = flight.pass.ship;
      scene.clear();
      scene.add(ship.body, stars);
    }
    const { x, y, pitch, yaw, roll, scale, flash } = pose;
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = 0;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
    ship.body.position.set(x - flight.width / 2, -y, 0);
    ship.body.rotation.set(pitch, yaw, roll, 'ZXY');
    ship.body.scale.setScalar(scale);
    ship.update(time / 1000, 3, flash, 0.56, 1, 0.5);
    plume.update(time / 1000, 0.16, flash, 1, 0.4, 0.38);
    wake(flight, time - flight.pass.start);
    const left = Math.floor((width - flight.width) / 2);
    const bottom = Math.floor(height - flight.height);
    const alpha = gl.getClearAlpha();
    gl.setScissor(left, bottom, width - 2 * left, height - bottom);
    gl.setScissorTest(true);
    gl.setClearAlpha(0);
    gl.render(scene, camera);
    gl.setClearAlpha(alpha);
    gl.setScissorTest(false);
  }
  return {
    render,
    dispose() {
      surface?.classList.remove('na-front');
      stars.dispose();
      quad.dispose();
      ink.dispose();
      for (const { ship, plume } of Object.values(actors)) {
        ship.dispose();
        plume.dispose();
      }
    },
  };
}
