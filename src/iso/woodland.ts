import {
  Color, DoubleSide, MeshStandardMaterial, MirroredRepeatWrapping,
  Object3D, Raycaster, SRGBColorSpace, Texture, Vector3,
} from 'three';
import { Terrain } from '../game/terrain';
import { GridPoint } from '../game/types';
import { group, oval, paint, part, rod } from './shapes';
import { surfaceGeometry } from './surface';

function wood(texture: Texture, tint: number) {
  texture.wrapS = texture.wrapT = MirroredRepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return new MeshStandardMaterial({ map: texture, color: new Color(tint), roughness: .89, side: DoubleSide });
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
  const signs = fruit.map(p => berries(parent, p));
  return { signs, upper, bark, heightAt };
}
