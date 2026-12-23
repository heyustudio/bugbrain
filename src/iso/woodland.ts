import {
  Color, DoubleSide, LatheGeometry, MeshStandardMaterial, MirroredRepeatWrapping,
  Object3D, Raycaster, SRGBColorSpace, Texture, TorusGeometry, Vector2, Vector3,
} from 'three';
import { Terrain } from '../game/terrain';
import { CanopyLevelSpec, GridPoint } from '../game/types';
import { flat, group, oval, paint, part, rod } from './shapes';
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

function dewdrop(parent: Object3D, p: GridPoint) {
  const drop = group(parent, p.gx, 0, p.gy);
  const profile = [[0, .015], [.11, .035], [.175, .09], [.2, .17], [.19, .25],
    [.145, .34], [.075, .44], [.024, .54], [0, .64]];
  const glass = paint(0x09ccff, .09);
  glass.emissive.setHex(0x006fa7);
  part(drop, new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 24), glass);
  const shine = flat(0xe2ffff);
  oval(drop, shine, -.077, .347, .12, .028, .105, .024).rotation.x = -.6;
  oval(drop, shine, -.111, .212, .167, .028);
  oval(drop, flat(0x8dffff), .09, .115, .14, .055, .021, .036).rotation.z = .32;
  return drop;
}

function leafNest(parent: Object3D, p: GridPoint) {
  const nest = group(parent, p.gx, 0, p.gy);
  const leaf = paint(0x97d930), light = paint(0xffe566);
  const twigs = [paint(0x9e4e18), paint(0xe28a27)];
  for (let i = 0; i < 3; i++) {
    const ring = part(nest, new TorusGeometry(.42 + i * .042, .049, 6, 30), twigs[i % 2], 0, i * .055);
    ring.rotation.x = Math.PI / 2 + .06 * (i - 1);
    ring.rotation.y = i * .033;
  }
  for (let i = 0; i < 12; i++) {
    const sprig = group(nest);
    sprig.rotation.y = i * Math.PI / 6;
    oval(sprig, i % 3 ? leaf : light, .46, .12, 0, .19, .038, .105).rotation.z = .51;
  }
}

export function woodland(parent: Object3D, terrain: Terrain, level: CanopyLevelSpec, heartwood: Texture, barkMap: Texture) {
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
  const signs = [
    ...level.berrySigns.map(point => ({ point, mesh: berries(parent, point) })),
    ...level.dewSigns.map(point => ({ point, mesh: dewdrop(parent, point) })),
  ];
  if (level.nest) leafNest(parent, level.nest);
  return { signs, upper, bark, heightAt, overlaps: surface.overlaps };
}
