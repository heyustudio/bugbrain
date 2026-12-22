import { describe, expect, it } from 'vitest';
import { Mesh, Raycaster, Vector3 } from 'three';
import { CHAPTER_1_LEVELS } from '../../game/levels';
import { advance, compileTerrain, HALF_CELL } from '../../game/terrain';
import { CanopyLayout, Direction, GridPoint } from '../../game/types';
import { frameTerrain } from '../projection';
import { surfaceGeometry } from '../surface';

function ground(layout: CanopyLayout) {
  const terrain = compileTerrain(layout);
  const { top } = surfaceGeometry(terrain);
  const floor = new Mesh(top);
  const ray = new Raycaster();
  return (p: GridPoint) => {
    ray.set(new Vector3(p.gx, 2, p.gy), new Vector3(0, -1, 0));
    return ray.intersectObject(floor, false).length > 0;
  };
}

// These are generated at test time. No painted level, number or calibrated
// camera position is available to the renderer.
function grid(rows: string[]): CanopyLayout {
  return {
    ends: [],
    deck: rows.flatMap((row, gy) => [...row].flatMap((symbol, gx) =>
      symbol === '#' ? [{ gx: gx - 4, gy: gy - 3 }] : [])),
  };
}

const examples = [
  grid(['#####.###', '#...#..#.', '#.#.#..#.', '#...#..#.', '#####...#']),
  grid(['###.###', '#.#.#.#', '#.###.#', '###.###']),
  grid(['..#..', '#####', '..#..', '.###.', '.#.#.']),
  grid(['#.#', '.#.', '#.#']),
  grid(['#####', '#.#.#', '#####', '#.#.#', '#####']),
  grid(['##############################']),
];

describe('Geometry generated from layout data', () => {
  for (const [index, layout] of [...CHAPTER_1_LEVELS, ...examples].entries()) {
    it(`layout ${index + 1} has a surface at every solid exit and no surface beyond a free edge`, () => {
      const terrain = compileTerrain(layout);
      const hit = ground(layout);
      for (const tile of layout.deck) {
        expect(hit(tile)).toBe(true);
        for (let d = 0; d < 4; d++) {
          const dir = d as Direction;
          expect(hit(advance(tile, dir, HALF_CELL - .01))).toBe(true);
          expect(hit(advance(tile, dir, HALF_CELL + .01))).toBe(terrain.exit(tile, dir) === 'solid');
        }
      }
    });
  }

  it('projects and picks fractional coordinates on different elevation planes at any viewport size', () => {
    for (const level of [...CHAPTER_1_LEVELS, ...examples]) {
      const terrain = compileTerrain(level);
      for (const [w, h] of [[320, 230], [1280, 480], [414, 530], [932, 190]]) {
        const view = frameTerrain(terrain, w, h);
        const extended = frameTerrain(terrain, w, h, Math.ceil(.26 * h));
        for (const cell of level.deck) {
          const origin = view.project(cell);
          expect(extended.project(cell).y).toBeCloseTo(origin.y, 6);
          expect(origin.x).toBeGreaterThan(0);
          expect(origin.x).toBeLessThan(w);
          expect(origin.y).toBeGreaterThan(0);
          expect(origin.y).toBeLessThan(h);
          const p = { gx: cell.gx + .24, gy: cell.gy - .17 };
          const hit = extended.unproject(view.project(p, .72), .72);
          expect(hit.gx).toBeCloseTo(p.gx, 6);
          expect(hit.gy).toBeCloseTo(p.gy, 6);
        }
      }
    }
  });

  it('rejects duplicate surfaces, intersecting exits and unsupported attachments', () => {
    const plan = grid(['##']);
    const anchor = plan.deck[0];
    expect(() => compileTerrain({ ...plan, deck: [anchor, anchor] })).toThrow(/duplicate/);
    expect(() => compileTerrain({ ...plan, ends: [{ ...anchor, kind: 'stop', dir: 0 }] })).toThrow(/free outer/);
    expect(() => compileTerrain({ ...plan, ends: [{ gx: 0, gy: 0, kind: 'twig', dir: 0, length: 1 }] })).toThrow(/free outer/);
    expect(() => compileTerrain({ ...plan, berrySigns: [{ gx: 0, gy: 0 }] })).toThrow(/Missing ground/);
    expect(() => compileTerrain({ ...grid(['#.#']), ends: [{ ...anchor, kind: 'twig', dir: 0, length: 2 }] })).toThrow(/Overlapping twig/);
  });
});
