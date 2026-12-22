import { CanopyLayout, CanopyLevelSpec, Direction, DIR_VECTORS, GridPoint } from './types';

// One unit separates cell centers. The surface and the actor use the same
// boundary, including when a foot steps off an unguarded edge.
export const HALF_CELL = .5;
export const cellKey = ({ gx, gy }: GridPoint) => `${gx},${gy}`;

export function advance(p: GridPoint, dir: Direction, distance = 1): GridPoint {
  const { dx, dy } = DIR_VECTORS[dir];
  return { gx: p.gx + dx * distance, gy: p.gy + dy * distance };
}

export type Exit = 'solid' | 'edge';

type Layout = CanopyLayout & Partial<Pick<CanopyLevelSpec, 'start' | 'aphids' | 'berrySigns' | 'dewSigns' | 'nest'>>;

export function compileTerrain(layout: Layout) {
  const cells = new Map<string, GridPoint>();
  const occupied = (p: GridPoint) => cells.has(cellKey(p));

  for (const tile of layout.deck) {
    if (!Number.isInteger(tile.gx) || !Number.isInteger(tile.gy) || occupied(tile)) {
      throw new Error(`Invalid or duplicate terrain cell at ${cellKey(tile)}`);
    }
    cells.set(cellKey(tile), tile);
  }
  if (!cells.size) throw new Error('Missing terrain');
  const actors = [layout.start, layout.nest, ...(layout.aphids ?? []), ...(layout.berrySigns ?? []), ...(layout.dewSigns ?? [])];
  for (const point of actors) {
    if (point && !occupied(point)) throw new Error(`Missing ground at ${cellKey(point)}`);
  }

  function exit(p: GridPoint, dir: Direction): Exit {
    return occupied(advance(p, dir)) ? 'solid' : 'edge';
  }

  return { cells, occupied, exit };
}

export type Terrain = ReturnType<typeof compileTerrain>;
