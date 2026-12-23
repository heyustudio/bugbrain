import { describe, expect, it } from 'vitest';
import { createBrainState } from '../../engine/brain';
import { BrainGraph } from '../../engine/types';
import { contact, fallTime, footPhase, movement } from '../../iso/motion';
import { starterBrain, wire } from '../circuits';
import { CHAPTER_1_LEVELS } from '../levels';
import { isTileUnderHawk, createInitialWorldState, runCanopySimulation, sampleSensors, stepCanopyWorld } from '../simulator';
import { advance, compileTerrain, HALF_CELL } from '../terrain';
import { Direction } from '../types';

const walking: BrainGraph = {
  nodes: [
    { id: 'drive', kind: 'bias', biasValue: 1, x: 0, y: 0 },
    { id: 'feet', kind: 'output', key: 'walk', x: 2, y: 0 },
  ],
  wires: [wire('drive', 'feet')],
};

describe('Every directed exit of the canopy', () => {
  it.each(CHAPTER_1_LEVELS)('$title reads binary 0/1 sensors and takes the same exit', level => {
    const terrain = compileTerrain(level);
    const initial = createInitialWorldState(level, terrain);
    const state = createBrainState(walking);
    // Test all four headings at each site during a gap in the hawk patrol.
    for (const tile of level.deck) {
      let tick = 0;
      while (tick < level.maxTicks && isTileUnderHawk(level, tile.gx, tile.gy, tick)) tick++;
      for (let d = 0; d < 4; d++) {
        const dir = d as Direction;
        const { gx, gy } = tile;
        const origin = { ...initial, tick, ladybug: { ...initial.ladybug, gx, gy, dir } };
        const probe = sampleSensors(level, terrain, gx, gy, dir, tick);
        const { nextWorld: next } = stepCanopyWorld(level, walking, origin, state, terrain);
        const exit = terrain.exit(tile, dir);
        expect(probe.skyShadow).toBe(0);
        for (const value of Object.values(probe)) {
          expect(value === 0 || value === 1).toBe(true);
        }
        expect(next.ladybug.action).toBe(exit === 'solid' ? 'walk' : 'fall');
        expect(probe.branchAhead).toBe(exit === 'solid' ? 1 : 0);
        if (exit === 'edge') {
          expect(next.failReason).toBe('fall');
          const impact = advance(tile, dir, HALF_CELL);
          expect(contact(next)).toEqual(impact);
          for (const speed of [1, 2, 4]) {
            const frame = (t: number) => movement(next, fallTime * t, 480 / speed);
            const hit = frame(.42);
            expect(hit.x).toBeCloseTo(impact.gx);
            expect(hit.z).toBeCloseTo(impact.gy);
            expect(hit.drop).toBe(0);
            expect(frame(.76).y).toBeLessThan(hit.y);
          }
        }
      }
    }
  });

  it('a positive hawk wire still moves Ruby and the hawk catches her', () => {
    const level = CHAPTER_1_LEVELS[4];
    const wrong = starterBrain(level);
    wrong.wires.push(wire('in_shadow', 'out_walk', 1));
    expect(runCanopySimulation(level, wrong).finalWorld.failReason).toBe('hawk');
  });

  it('gives Walk priority over Turn so Ruby walks off corners without extra brakes', () => {
    const corner = CHAPTER_1_LEVELS[1];
    const { history, finalWorld } = runCanopySimulation(corner, corner.hintSolution);
    expect(finalWorld.status).toBe('won');
    // At the corner after turning south, both Ahead (Walk) and Right (TurnR) are active; Walk wins.
    const postTurn = history.find(w => w.ladybug.gx === 3 && w.ladybug.gy === 1)!;
    expect(postTurn.ladybug.action).toBe('walk');
    expect(postTurn.trace?.outputs.walk).toBe(1);
    expect(postTurn.trace?.outputs.turnR).toBe(1);
  });

  it('each stride and pivot has one planted tripod without sliding', () => {
    for (const beats of [4, 6]) {
      for (let i = 0; i < beats; i++) {
        const planted = (i + 1) % 2;
        const start = footPhase((i + .02) / beats, planted, beats);
        const end = footPhase((i + .98) / beats, planted, beats);
        expect(start.lift).toBe(0);
        expect(end).toEqual(start);
        expect(footPhase((i + .5) / beats, 1 - planted, beats).lift).toBeGreaterThan(.99);
      }
      for (const foot of [0, 1]) {
        expect(footPhase(0, foot, beats).travel).toBe(0);
        expect(footPhase(1, foot, beats).travel).toBe(1);
      }
    }
  });
});
