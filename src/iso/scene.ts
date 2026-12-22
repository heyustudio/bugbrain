import {
  DirectionalLight, HemisphereLight, InstancedMesh, Material, Mesh, MeshStandardMaterial, PCFShadowMap,
  Scene, Sprite, Texture, TextureLoader, WebGLRenderer,
} from 'three';
import { compileTerrain, edgeKey } from '../game/terrain';
import { CanopyLevelSpec, CanopyWorldState } from '../game/types';
import { aphid, ladybug } from './critters';
import { effects } from './effects';
import { owl, shadowOnWood } from './hawk';
import { biteTime, catchTime, movement, smooth } from './motion';
import { swoopPose } from './swoop';
import { footprint, frameTerrain, View } from './projection';
import { tree } from './tree';
import { woodland } from './woodland';

export function createScene(level: CanopyLevelSpec) {
  const terrain = compileTerrain(level);
  const scene = new Scene();
  const surroundings = new Scene();
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.dataset.testid = 'isometric-canvas';
  canvas.setAttribute('aria-label', level.title + '. ' + level.briefing);

  const ambient = new HemisphereLight(0xfff9f7, 0xffc7a2, 1.73);
  const sun = new DirectionalLight(0xffebc4, 2.35);
  const rim = new DirectionalLight(0xffdea5, 2.62);
  rim.position.set(-.3, .74, -.96);
  const sky = new DirectionalLight(0xb2d6ff, .88);
  sky.position.set(1, .65, -.66);
  scene.add(ambient, sun, sun.target, rim, sky);
  const sunlight = new DirectionalLight(0xffedd7, 1.94);
  sunlight.position.set(.24, .83, .69);
  surroundings.add(ambient.clone(), sunlight, rim.clone());

  const tiles = [...terrain.cells.values()];
  const xs = tiles.map(tile => tile.gx), zs = tiles.map(tile => tile.gy);
  const radius = .5 * Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 1.35;
  sun.target.position.set((Math.max(...xs) + Math.min(...xs)) / 2, 0, (Math.max(...zs) + Math.min(...zs)) / 2);
  sun.position.set(-.66, 1.55, .67).multiplyScalar(radius + 3).add(sun.target.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { top: radius, bottom: -radius, left: -radius, right: radius, far: 5 * radius + 18 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .012;
  sun.shadow.bias = -.0002;
  sun.shadow.radius = 2;

  const loader = new TextureLoader();
  let dirty = true;
  const texture = (path: string) => loader.load(path, () => { dirty = true; });
  const { twigs, signs, upper, bark, heightAt } = woodland(scene, terrain, level.berrySigns,
    texture('/assets/forest/heartwood.webp'), texture('/assets/forest/bark.webp'));
  tree(surroundings, terrain, bark, footprint(terrain).yaw);
  const shadows = shadowOnWood(upper, level.hawks);
  const birds = level.hawks.map((patrol, i) => owl(scene, patrol, shadows[i]));
  const bugs = level.aphids.map((p, i) => aphid(scene, p, i));
  const ruby = ladybug(scene, heightAt);
  const particles = effects(scene, level.maxTicks);
  let view: View;

  function resize(width: number, height: number) {
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const extra = Math.ceil(height * .26);
    renderer.setSize(width, height + extra, false);
    view = frameTerrain(terrain, width, height, extra);
    dirty = true;
  }

  function draw(world: CanopyWorldState, trail: CanopyWorldState[] | undefined,
    elapsed: number, tickMs: number, time: number, still: boolean, route: CanopyWorldState[]) {
    if (!view) return;
    const motion = movement(world, elapsed, tickMs);
    const t = world.ladybug.action === 'caught' ? elapsed / catchTime : motion.t;
    const pose = swoopPose(world, route, t, level.hawks, view.elevation);
    ruby(world, motion, pose, elapsed, tickMs, time, still, view.yaw, view.elevation);
    const bug = world.ladybug;
    const edge = edgeKey({ gx: bug.prevGx, gy: bug.prevGy }, bug.prevDir);
    for (const { key, hinge, rest } of twigs) {
      const broken = key === edge && !!world.snappedTwig;
      const release = broken ? smooth((motion.drop - .28) / .72) : 0;
      hinge.rotation.z = broken ? -motion.breakAngle : 0;
      hinge.position.y = rest - release * 5;
      hinge.visible = release < 1;
    }
    for (const [i, tick] of bugs.entries()) {
      const p = level.aphids[i];
      const eating = world.ateAphidThisTick && p.gx === bug.gx && p.gy === bug.gy;
      const hidden = world.eatenAphidIds.includes(p.id) && (!eating || motion.t >= biteTime);
      tick({ gx: motion.x, gy: motion.z }, time, hidden, view.yaw, view.elevation);
    }
    signs.forEach((sign, i) => {
      const point = level.berrySigns[i];
      sign.visible = Math.hypot(point.gx - motion.x, point.gy - motion.z) > .43;
    });
    for (const bird of birds) bird(world, motion.t, pose, view);
    particles(world, trail, elapsed, tickMs, time, view.unit);
    // Follow the lift only when the owl would leave the top of the frame.
    const camera = view.camera;
    if (pose?.caught) {
      const top = view.project(bug, 1.72 + pose.lift).y;
      const offset = Math.max(0, view.height * .07 - top) * pose.strike;
      const height = (camera.top - camera.bottom) * view.unit;
      if (offset) camera.setViewOffset(view.width, height, 0, -offset, view.width, height);
    }
    // Decorations share the camera, but never occlude a playable surface.
    renderer.clear();
    renderer.render(surroundings, view.camera);
    renderer.clearDepth();
    renderer.render(scene, view.camera);
    if (camera.view?.enabled) camera.clearViewOffset();
    dirty = false;
  }

  function dispose() {
    const materials = new Set<Material>();
    const maps = new Set<Texture>();
    for (const layer of [scene, surroundings]) layer.traverse(item => {
      if (item instanceof Mesh || item instanceof Sprite) {
        item.geometry.dispose();
        if (item instanceof InstancedMesh) item.dispose();
        for (const material of [item.material].flat()) materials.add(material);
      }
    });
    for (const material of materials) {
      if (material instanceof MeshStandardMaterial || 'map' in material) {
        if (material.map instanceof Texture) maps.add(material.map);
      }
      material.dispose();
    }
    for (const map of maps) map.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  return { canvas, resize, draw, dispose, needsRedraw: () => dirty };
}
