import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, TubeGeometry, Vector3,
} from 'three';
import { advance, Terrain, twigReach } from '../game/terrain';
import { GridPoint } from '../game/types';
import { worldPoint } from './projection';
import { part } from './shapes';

function limb(parent: Object3D, bark: MeshStandardMaterial, points: Vector3[], start: number, end: number) {
  const arc = new CatmullRomCurve3(points);
  const shape = new TubeGeometry(arc, 16, 1, 16, false);
  const { position, uv } = shape.attributes;
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const t = uv.getX(i);
    const center = arc.getPointAt(t);
    const radius = start + (end - start) * t;
    p.fromBufferAttribute(position, i).sub(center).multiplyScalar(radius).add(center);
    position.setXYZ(i, p.x, p.y, p.z);
    uv.setXY(i, t * arc.getLength() * .29, uv.getY(i));
  }
  shape.computeVertexNormals();
  part(parent, shape, bark);
}

// A folded blade with a raised midrib. All leaves in a canopy share one
// geometry and draw call. Their stems grow from the sides and underside.
function veins() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 132;
  const c = canvas.getContext('2d')!;
  const wash = c.createLinearGradient(0, 66, 256, 66);
  wash.addColorStop(0, '#82936a');
  wash.addColorStop(.43, '#eff4b6');
  wash.addColorStop(.85, '#fffed6');
  wash.addColorStop(1, '#bce992');
  c.fillStyle = wash;
  c.fillRect(0, 0, 256, 132);
  c.lineWidth = 2.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = 20 + 34 * i;
      c.beginPath();
      c.moveTo(x, 66);
      c.quadraticCurveTo(x + 14, 66 + 39 * side, x + 52, 66 + 59 * side);
      c.strokeStyle = '#68862e77';
      c.stroke();
      c.translate(3, 0);
      c.strokeStyle = '#ffffffbc';
      c.stroke();
      c.translate(-3, 0);
    }
  }
  c.fillStyle = '#fbffc3';
  c.fillRect(0, 63, 252, 6);
  return new CanvasTexture(canvas);
}

function leafBlade() {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [], uv: number[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const w = .34 * (.012 + Math.sin(Math.PI * t) ** .75) * (1.18 - .4 * t);
    for (const [j, z] of [-1, -.55, -.048, .048, .55, 1].entries()) {
      const height = .21 * Math.sin(3.9 * t) - Math.abs(z) * w * .35;
      vertices.push(t, height, w * z);
      uv.push(t, .5 + z * .5);
      const light = Math.abs(z) < .05 ? 1.24 : .76 + t * .25 + z * .06;
      colors.push(light * (.63 + .37 * t), light, light * .76);
      const v = 6 * i + j;
      if (i && j) indices.push(v - 7, v - 1, v, v - 7, v, v - 6);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function tree(parent: Object3D, terrain: Terrain, bark: MeshStandardMaterial, yaw: number) {
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const near = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const up = new Vector3(0, 1, 0);
  const across = (p: GridPoint) => worldPoint(p).dot(right);
  const cells = [...terrain.cells.values()].sort((a, b) => across(a) - across(b));
  const anchor = cells[0];
  const margin = Math.max(0, ...[...terrain.ends.values()].map(end => end.kind === 'twig' ?
    across(anchor) - across(advance(end, end.dir, twigReach(end.length))) : 0));
  // The trunk always sits behind and just left of the playable silhouette,
  // even when the leftmost cell or the reach of a twig changes in the editor.
  const origin = worldPoint(anchor).addScaledVector(right, -1.57 - margin)
    .addScaledVector(near, -1.75);
  function local(x: number, y: number, z: number) {
    return origin.clone().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(near, z);
  }
  const stem = new CylinderGeometry(1, 1, 64, 64, 176, true);
  const { position: pos, uv } = stem.attributes;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const phi = Math.atan2(pos.getZ(i), pos.getX(i));
    const twist = 6 * phi + y * .78;
    const r = 1.27 + .12 * Math.cos(twist) + .047 * Math.sin(twist * 2.4) +
      .15 * Math.cos(y * .9) + .017 * Math.max(0, -y);
    const x = pos.getX(i) * r + .22 * Math.sin(.71 * y);
    const z = pos.getZ(i) * r + .18 * Math.cos(.58 * y);
    pos.setXYZ(i, x, y, z);
    uv.setXY(i, y / 4.1, 4.1 * uv.getX(i) + .062 * Math.sin(y * .65 + phi * 4));
  }
  stem.computeVertexNormals();
  part(parent, stem, bark).position.copy(origin);

  const joint = worldPoint(anchor, -.5);
  const start = local(.18, -3.26, .18);
  const middle = start.clone().lerp(joint, .64).addScaledVector(up, -.15);
  limb(parent, bark, [start, middle, joint], .72, .399);
  const crown = local(3.12, 2.18, -.75);
  limb(parent, bark, [local(.1, .35, 0), local(1.36, 1.54, -.23), crown], .52, .164);

  const clusters: { at: Vector3; radius: number; tilt: number }[] = [];
  function leaves(at: Vector3, radius: number, tilt = 0) {
    clusters.push({ at, radius, tilt });
  }
  leaves(crown, 1.36);
  leaves(local(2, 1.75, -.52), 1.04);
  leaves(local(1, .84, .62), .94);
  leaves(middle.clone().addScaledVector(near, .4), .94, -.13);
  leaves(joint.clone().addScaledVector(up, -.6).addScaledVector(right, -.3), .62, -.19);
  leaves(start.clone().addScaledVector(right, 1.2), 1.31);
  leaves(local(1.05, -3.52, 1.13), 1.52);
  leaves(local(1.12, 3.77, .78), 1.57);
  const spots: Vector3[] = [];
  for (const cell of cells) {
    const pt = worldPoint(cell, -.56);
    if (spots.some(other => pt.distanceTo(other) < 2.12)) continue;
    if ([...terrain.ends.values()].some(end => end.kind === 'twig' &&
      worldPoint(end).distanceTo(pt) < 1.1)) continue;
    if (terrain.occupied(advance(cell, 0)) && terrain.occupied(advance(cell, 1))) continue;
    spots.push(pt);
    leaves(pt.addScaledVector(near, .315), .51 + .08 * Math.cos(cell.gx * 3), -.46);
  }

  const count = 7;
  const foliage = new InstancedMesh(leafBlade(), new MeshStandardMaterial({
    map: veins(), vertexColors: true, roughness: .41, side: DoubleSide,
  }), clusters.length * count);
  const colors = [0x216725, 0x70ad12, 0x338121, 0x9dbf21, 0x356920, 0x489725, 0x79ac17];
  const dummy = new Object3D();
  clusters.forEach(({ at, radius, tilt }, index) => {
    for (let i = 0; i < count; i++) {
      const angle = yaw - Math.PI / 2 + (i - 3) * .54 + .24 * Math.sin(index + i);
      dummy.position.copy(at);
      dummy.rotation.set(.28 * Math.sin(i * 37), angle, tilt + .38 * Math.sin(i * 9 + index), 'YXZ');
      dummy.scale.setScalar(radius * (.82 + .24 * Math.cos(index * 7 + i * 4)));
      dummy.updateMatrix();
      foliage.setMatrixAt(index * count + i, dummy.matrix);
      foliage.setColorAt(index * count + i, new Color(colors[(i * 3 + index) % colors.length]));
    }
  });
  foliage.receiveShadow = true;
  parent.add(foliage);
}
