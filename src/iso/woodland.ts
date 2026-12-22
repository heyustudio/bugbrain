import {
  Color, CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, MirroredRepeatWrapping,
  Object3D, Raycaster, SRGBColorSpace, Texture, Vector3,
} from 'three';
import { edgeKey, HALF_CELL, Terrain, twigReach } from '../game/terrain';
import { GridPoint } from '../game/types';
import { group, oval, paint, part, rod } from './shapes';
import { surfaceGeometry } from './surface';

function wood(texture: Texture, tint: number) {
  texture.wrapS = texture.wrapT = MirroredRepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return new MeshStandardMaterial({ map: texture, color: new Color(tint), roughness: .89, side: DoubleSide });
}

function rail(parent: Object3D) {
  // The rail crosses the last few centimetres of the branch. Its two stakes
  // disappear into the wood rather than floating in the next empty cell.
  const dark = paint(0x67301a);
  const post = paint(0xc27032);
  const stripe = paint(0xffedbc);
  for (const z of [-.25, .25]) {
    part(parent, new CylinderGeometry(.081, .075, .365, 12), dark, -.064, .135, z);
    part(parent, new CylinderGeometry(.077, .08, .025, 12), post, -.064, .32, z);
  }
  rod(parent, post, new Vector3(-.075, .205, -.314), new Vector3(-.075, .205, .314), .085);
  for (const z of [-.17, 0, .17]) {
    const band = part(parent, new CylinderGeometry(.089, .089, .064, 12), stripe, -.075, .205, z);
    band.rotation.x = Math.PI / 2;
  }
}

function twig(parent: Object3D, length: number, bark: MeshStandardMaterial) {
  const pivot = group(parent, -.083, -.157, 0);
  const end = twigReach(length) - HALF_CELL + .083;
  const wood = paint(0xeeaf66);
  const branch = new CylinderGeometry(.095, .186, end, 16, 5);
  const { uv } = branch.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * .65, uv.getX(i) * .35);
  const stem = part(pivot, branch, bark, end * .5, .018);
  stem.rotation.z = -Math.PI / 2 + .042;
  const tip = part(pivot, new CylinderGeometry(.09, .096, .027, 16), wood, end, .018 + end * .5 * .042);
  tip.rotation.z = Math.PI / 2;
  const fork = group(pivot, .55 * end, .052, 0);
  const splinter = part(pivot, new CylinderGeometry(.155, .168, .048, 14), wood, end * .26, .026);
  splinter.rotation.z = Math.PI / 2 + .14;
  for (const [x, y, z] of [[.48, .49, -.067], [.36, .1, .418]]) {
    const reach = new Vector3(x, y, z);
    const tip = reach.clone().normalize();
    const arm = part(fork, new CylinderGeometry(.052, .094, reach.length(), 12), bark);
    arm.position.copy(reach).multiplyScalar(.5);
    arm.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), tip);
    const cut = part(fork, new CylinderGeometry(.055, .053, .034, 12), wood, x, y, z);
    cut.quaternion.copy(arm.quaternion);
  }
  // A short broken stub stays put when the rest gives way.
  const base = part(parent, new CylinderGeometry(.155, .205, .36, 14), wood, -.158, -.219);
  base.rotation.z = -Math.PI / 2;
  return pivot;
}

function berries(parent: Object3D, p: GridPoint) {
  const bunch = group(parent, p.gx, 0, p.gy);
  const red = paint(0xf31641, .18);
  const green = paint(0x89b43d);
  for (const sign of [-1, 1]) {
    oval(bunch, red, sign * .117, .131, sign * -.05, .142);
    rod(bunch, green, new Vector3(sign * .12, .21, sign * -.05), new Vector3(.01, .36, -.05), .015);
  }
  oval(bunch, green, .105, .358, -.084, .148, .035, .076).rotation.z = -.27;
  return bunch;
}

export function woodland(parent: Object3D, terrain: Terrain, fruit: GridPoint[], heartwood: Texture, barkMap: Texture) {
  const upper = wood(heartwood, 0xffe1c5);
  const bark = wood(barkMap, 0xefcdac);
  const surface = surfaceGeometry(terrain);
  const crown = part(parent, surface.top, upper);
  part(parent, surface.sides, bark);
  const probe = new Raycaster(new Vector3(0, 1, 0), new Vector3(0, -1, 0));
  function heightAt(x: number, z: number) {
    probe.ray.origin.set(x, 1, z);
    return probe.intersectObject(crown, false)[0]?.point.y;
  }
  const twigs: { key: string; hinge: Group; rest: number }[] = [];
  for (const end of terrain.ends.values()) {
    const node = group(parent, end.gx, 0, end.gy);
    node.rotation.y = -end.dir * Math.PI / 2;
    const socket = group(node, HALF_CELL, 0, 0);
    if (end.kind === 'stop') rail(socket);
    else {
      const hinge = twig(socket, end.length, bark);
      twigs.push({ key: edgeKey(end, end.dir), hinge, rest: hinge.position.y });
    }
  }
  const signs = fruit.map(p => berries(parent, p));
  return { twigs, signs, upper, bark, heightAt };
}
