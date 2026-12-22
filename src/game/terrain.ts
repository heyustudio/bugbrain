import { BranchEnd, CanopyLayout, CanopyLevelSpec, Direction, DIR_VECTORS, GridPoint } from './types';

// One unit separates cell centers. The surface and the actor use the same
// boundary, including when a foot steps off an unguarded edge.
export const HALF_CELL = .5;
// The first weak cell carries the break point. A fork projects past it.
export const twigReach = (length: number) => length + .72;
export const cellKey = ({ gx, gy }: GridPoint) => `${gx},${gy}`;
export const edgeKey = (p: GridPoint, dir: Direction) => `${cellKey(p)}:${dir}`;

export function advance(p: GridPoint, dir: Direction, distance = 1): GridPoint {
  const { dx, dy } = DIR_VECTORS[dir];
  return { gx: p.gx + dx * distance, gy: p.gy + dy * distance };
}

export type Exit = 'solid' | 'edge' | 'stop' | 'twig';

type Layout = CanopyLayout & Partial<Pick<CanopyLevelSpec, 'start' | 'aphids' | 'berrySigns'>>;

export function compileTerrain(layout: Layout) {
  const cells = new Map<string, GridPoint>();
  const ends = new Map<string, BranchEnd>();
  const occupied = (p: GridPoint) => cells.has(cellKey(p));

  for (const tile of layout.deck) {
    if (!Number.isInteger(tile.gx) || !Number.isInteger(tile.gy) || occupied(tile)) {
      throw new Error(`Invalid or duplicate terrain cell at ${cellKey(tile)}`);
    }
    cells.set(cellKey(tile), tile);
  }
  if (!cells.size) throw new Error('Missing terrain');
  const actors = [layout.start, ...(layout.aphids ?? []), ...(layout.berrySigns ?? [])];
  for (const point of actors) {
    if (point && !occupied(point)) throw new Error(`Missing ground at ${cellKey(point)}`);
  }
  const fragile = new Set<string>();
  for (const end of layout.ends) {
    const key = edgeKey(end, end.dir);
    if (!occupied(end) || occupied(advance(end, end.dir)) || ends.has(key)) {
      throw new Error(`Expected a free outer edge at ${key}`);
    }
    if (end.kind === 'twig') {
      if (!Number.isInteger(end.length) || end.length < 1) throw new Error(`Invalid twig length at ${key}`);
      for (let step = 1; step <= end.length; step++) {
        const at = advance(end, end.dir, step);
        if (occupied(at) || fragile.has(cellKey(at))) throw new Error(`Overlapping twig at ${key}`);
        fragile.add(cellKey(at));
      }
    }
    ends.set(key, end);
  }

  function exit(p: GridPoint, dir: Direction): Exit {
    return ends.get(edgeKey(p, dir))?.kind ?? (occupied(advance(p, dir)) ? 'solid' : 'edge');
  }

  return { cells, ends, occupied, exit };
}

export type Terrain = ReturnType<typeof compileTerrain>;
