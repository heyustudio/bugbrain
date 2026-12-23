import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { advance, HALF_CELL, Terrain } from '../game/terrain';
import type { Direction } from '../game/types';

interface Segment {
  from: Vector2;
  to: Vector2;
  heading: number;
}

// Walk the exposed faces with solid ground on our right. At a shared corner,
// turn right first so two diagonally touching islands stay separate.
function boundaries(terrain: Terrain) {
  const remaining = new Set<Segment>();
  const outgoing = new Map<string, Segment[]>();
  const key = (p: Vector2) => p.x + ',' + p.y;
  for (const tile of terrain.cells.values()) {
    const points = [
      new Vector2(tile.gx - HALF_CELL, tile.gy - HALF_CELL),
      new Vector2(tile.gx + HALF_CELL, tile.gy - HALF_CELL),
      new Vector2(tile.gx + HALF_CELL, tile.gy + HALF_CELL),
      new Vector2(tile.gx - HALF_CELL, tile.gy + HALF_CELL),
    ];
    points.forEach((from, heading) => {
      if (terrain.occupied(advance(tile, ((heading + 3) % 4) as Direction))) return;
      const edge = { from, to: points[(heading + 1) % 4], heading };
      remaining.add(edge);
      outgoing.set(key(from), [...(outgoing.get(key(from)) ?? []), edge]);
    });
  }

  const rings: Vector2[][] = [];
  for (const first of remaining) {
    const ring = [];
    let edge = first;
    do {
      remaining.delete(edge);
      const options = outgoing.get(key(edge.to))!;
      const next: Segment = options.find(other => other.heading === (edge.heading + 1) % 4) ?? options[0];
      if (next.heading !== edge.heading) ring.push(edge.to);
      edge = next;
    } while (edge !== first);
    rings.push(roundCorners(ring));
  }
  return rings;
}

function roundCorners(points: Vector2[]) {
  const result: Vector2[] = [];
  points.forEach((corner, i) => {
    const before = points[(i + points.length - 1) % points.length].clone().sub(corner).normalize();
    const after = points[(i + 1) % points.length].clone().sub(corner).normalize();
    const r = before.cross(after) < 0 ? .483 : .24;
    const center = corner.clone().addScaledVector(before, r).addScaledVector(after, r);
    for (let j = 0; j <= 8; j++) {
      const theta = j * Math.PI / 16;
      result.push(center.clone().addScaledVector(after, -r * Math.cos(theta))
        .addScaledVector(before, -r * Math.sin(theta)));
    }
  });
  return result;
}

function contains(ring: Vector2[], p: Vector2) {
  let inside = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

function mesh(positions: number[], uvs: number[], indices: number[]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Build a cylindrical shoulder around the inset crown, following the entire
// contour. The first row joins the crown and the last reaches the cell edge.
const shoulder = [
  [-.365, 0], [-.295, -.004], [-.221, -.016], [-.156, -.04],
  [-.098, -.076], [-.053, -.127], [-.02, -.191], [0, -.27],
];
const underside = [
  [0, -.27], [.006, -.358], [-.002, -.458], [-.035, -.551], [-.095, -.65],
  [-.18, -.722], [-.295, -.779], [-.417, -.804],
];

function normal(ring: Vector2[], i: number) {
  const previous = ring[(i + ring.length - 1) % ring.length], next = ring[(i + 1) % ring.length];
  const tangent = ring[i].clone().sub(previous).normalize().add(next.clone().sub(ring[i]).normalize()).normalize();
  return new Vector2(tangent.y, -tangent.x);
}

export function surfaceGeometry(terrain: Terrain) {
  const rings = boundaries(terrain);
  const crown = rings.map(ring => ring.map((p, i) => p.clone().addScaledVector(normal(ring, i), shoulder[0][0])));
  const shells = crown.filter(r => ShapeUtils.area(r) > 0).sort((a, b) => ShapeUtils.area(a) - ShapeUtils.area(b));
  const holes = crown.filter(r => ShapeUtils.area(r) < 0);
  const owners = holes.map(h => shells.find(s => contains(s, h[0])));
  const top: number[] = [], uv: number[] = [], faces: number[] = [];
  for (const shell of shells) {
    const openings = holes.filter((_, i) => owners[i] === shell);
    const triangles = ShapeUtils.triangulateShape(shell, openings);
    const base = top.length / 3;
    for (const p of [shell, ...openings].flat()) {
      top.push(p.x, 0, p.y);
      uv.push(p.x / 5.4, p.y / 2.7);
    }
    for (const [a, b, c] of triangles) faces.push(base + c, base + b, base + a);
  }

  function sweep(profile: number[][], positions: number[], uvs: number[], indices: number[], isTop: boolean) {
    const stride = profile.length;
    for (const ring of rings) {
      let length = 0;
      for (let j = 0; j <= ring.length; j++) {
        const i = j % ring.length, p = ring[i];
        if (j) length += p.distanceTo(ring[j - 1]);
        const out = normal(ring, i);
        const start = positions.length / 3;
        profile.forEach(([offset, y], k) => {
          const q = p.clone().addScaledVector(out, offset);
          positions.push(q.x, y, q.y);
          if (isTop) uvs.push(q.x / 5.4, q.y / 2.7);
          else uvs.push(length / 3.85, 1 + y * 1.16);
          if (j && k) {
            const v = start + k;
            indices.push(v - stride - 1, v - 1, v, v - stride - 1, v, v - stride);
          }
        });
      }
    }
    return mesh(positions, uvs, indices);
  }

  // Test a circle against the same rounded outline the shader paints on,
  // including the inside edges of holes in the branch.
  function overlaps(x: number, z: number, radius: number) {
    const center = new Vector2(x, z);
    const edge = new Vector2();
    const offset = new Vector2();
    return rings.some(ring => ring.some((a, i) => {
      edge.subVectors(ring[(i + 1) % ring.length], a);
      offset.subVectors(center, a);
      const t = Math.max(0, Math.min(1, offset.dot(edge) / edge.lengthSq()));
      return offset.addScaledVector(edge, -t).lengthSq() <= radius * radius;
    })) || rings.filter(ring => contains(ring, center)).length % 2 === 1;
  }

  return { top: sweep(shoulder, top, uv, faces, true), sides: sweep(underside, [], [], [], false), overlaps };
}
