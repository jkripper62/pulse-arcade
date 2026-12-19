import * as T from 'three';
import { smooth } from './director';
import { ROCKET_IDS, type RocketId } from '../triple-rocket/math';
import { arrivalPose, dockPose, type Formation } from './formation';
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
  function actor(id: RocketId) {
    const ship = makeShip(id, fleet);
    const plume = exhaust(ROCKET_IDS.indexOf(id));
    scene.add(ship.body);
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
      if (past.scale < width * 0.07) continue;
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
      spark.scale.setScalar((0.013 + 0.018 * Math.abs(Math.sin(born * 0.47))) * width * Math.sqrt(1 - age));
      spark.updateMatrix();
      stars.setMatrixAt(count++, spark.matrix);
    }
    stars.count = count;
    stars.instanceMatrix.needsUpdate = true;
  }
  const actors = { purple: actor('purple'), red: actor('red'), green: actor('green') };
  scene.add(stars);
  let raised = false;
  function render(
    formation: Formation | undefined,
    flight: Flyby | undefined,
    width: number,
    height: number,
    still: boolean,
  ) {
    if (!!formation !== raised) {
      raised = !!formation;
      surface?.classList.toggle('na-front', raised);
    }
    if (!formation) return;
    const now = performance.now();
    const clock = still ? 0 : now / 1000;
    if (flight) startFlyby(flight.pass, now);
    const pose = flight && !still ? prismPose(flight, now - flight.pass.start) : undefined;
    const { docks, intro } = formation;
    const progress = still ? 1 : intro?.effect?.getComputedTiming().progress ?? 1;
    const approach = 1 - smooth(0.79, 0.985, progress);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = 0;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
    for (const id of ROCKET_IDS) actors[id].ship.body.visible = false;
    stars.visible = !!pose?.visible;
    for (const [i, dock] of docks.entries()) {
      const { ship, plume } = actors[dock.id];
      const side = Math.sign(i - (docks.length - 1) / 2);
      const flying = flight?.pass.ship === dock.id && pose?.visible;
      const rest = dockPose(dock, side, clock);
      const model = flying ? pose : approach ? arrivalPose(formation, i, progress, rest) : rest;
      const pulse = still ? 0 : 0.5 + 0.5 * Math.sin(9 * clock + i * 2);
      const flash = flying ? pose.flash : 0;
      ship.body.visible = true;
      // Fly in front of the parked fleet as well as the HTML board.
      ship.body.position.set(model.x - formation.width / 2, -model.y, flying ? formation.width : 0);
      ship.body.rotation.set(model.pitch, model.yaw, model.roll, 'ZXY');
      ship.body.scale.setScalar(model.scale);
      ship.update(clock, 3, flash, flying ? 0.36 : approach * 0.21, 1, pulse);
      // Keep thrust attached to the moving nozzle without covering the plaque.
      const tail = (dock.bottom - rest.y) / rest.scale - 0.51;
      plume.update(
        clock,
        flying ? 0.11 : approach * 0.13,
        flash,
        1,
        pulse,
        flying ? 0.22 : T.MathUtils.lerp(tail, 0.1, approach),
      );
    }
    if (flight && pose?.visible) wake(flight, now - flight.pass.start);
    const left = Math.floor((width - formation.width) / 2);
    const bottom = Math.floor(height - formation.height);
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
