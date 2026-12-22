import { describe, expect, it } from 'vitest';
import { createBrainState } from '../../engine/brain';
import { BrainGraph } from '../../engine/types';
import { contact, fallTime, footPhase, movement } from '../../iso/motion';
import { starterBrain, wire } from '../circuits';
import { CHAPTER_1_LEVELS } from '../levels';
import { createInitialWorldState, runCanopySimulation, sampleSensors, stepCanopyWorld } from '../simulator';
import { advance, cellKey, compileTerrain, HALF_CELL } from '../terrain';
import { Direction } from '../types';

const walking: BrainGraph = {
  nodes: [
    { id: 'drive', kind: 'bias', biasValue: 1, x: 0, y: 0 },
    { id: 'feet', kind: 'output', key: 'walk', x: 2, y: 0 },
  ],
  wires: [wire('drive', 'feet')],
};

describe('Every directed exit of the canopy', () => {
  it.each(CHAPTER_1_LEVELS)('$title reads and takes the same exit', level => {
    const terrain = compileTerrain(level);
    const initial = createInitialWorldState(level, terrain);
    const state = createBrainState(walking);
    // Test all four headings at each site during a gap in the hawk patrol.
    const tick = level.index === 3 ? 8 : 0;
    for (const tile of level.deck) {
      for (let d = 0; d < 4; d++) {
        const dir = d as Direction;
        const { gx, gy } = tile;
        const origin = { ...initial, tick, ladybug: { ...initial.ladybug, gx, gy, dir } };
        const probe = sampleSensors(level, terrain, gx, gy, dir, tick);
        const { nextWorld: next } = stepCanopyWorld(level, walking, origin, state, terrain);
        const exit = terrain.exit(tile, dir);
        const expected = { solid: 'walk', stop: 'bonk', edge: 'fall', twig: 'fall' }[exit];
        expect(probe.skyShadow).toBe(0);
        expect(next.ladybug.action).toBe(expected);
        expect(probe.bumpNose).toBe(Number(exit === 'stop'));
        expect(probe.branchAhead).toBe({ solid: 2, stop: 0, edge: 0, twig: 1 }[exit]);
        if (exit === 'stop') {
          expect(cellKey(next.ladybug)).toBe(cellKey(tile));
          expect(next.status).toBe('running');
        }
        if (exit === 'twig' || exit === 'edge') {
          expect(next.failReason).toBe(exit === 'twig' ? 'twig' : 'fall');
          const impact = advance(tile, dir, exit === 'twig' ? 1 : HALF_CELL);
          expect(contact(next)).toEqual(impact);
          for (const speed of [1, 2, 4]) {
            const frame = (t: number) => movement(next, fallTime * t, 480 / speed);
            const hit = frame(.42);
            expect(hit.x).toBeCloseTo(impact.gx);
            expect(hit.z).toBeCloseTo(impact.gy);
            expect(hit.drop).toBe(0);
            expect(frame(.76).y).toBeLessThan(hit.y);
            expect(frame(.8).breakAngle > 0).toBe(exit === 'twig');
          }
        }
      }
    }
  });

  it('two different mistakes break the two different level five twigs', () => {
    const level = CHAPTER_1_LEVELS[4];
    const wrong = starterBrain(level);
    wrong.wires.push(wire('in_ahead', 'out_walk'), wire('in_right', 'out_turnR'));
    expect(runCanopySimulation(level, wrong).finalWorld.failReason).toBe('timeout');
    // Without the left signal inhibiting the second turn, Ruby doubles
    // back as soon as the branch behind her becomes the right path.
    const upper = runCanopySimulation(level, {
      ...wrong, wires: [...wrong.wires, wire('in_left', 'out_turnR', -1)],
    }).finalWorld;
    expect(upper.snappedTwig).toEqual({ gx: 1, gy: 2 });
    wrong.wires.push(wire('in_ahead', 'out_turnR', -1), wire('in_left', 'out_turnL'), wire('in_ahead', 'out_turnL', -2));
    const lower = runCanopySimulation(level, wrong).finalWorld;
    expect(lower.snappedTwig).toEqual({ gx: 6, gy: 4 });
    expect(upper.eatenAphidIds).toHaveLength(1);
    expect(lower.eatenAphidIds).toHaveLength(3);
  });

  it('a twig cannot be entered sideways from a neighboring path', () => {
    const terrain = compileTerrain(CHAPTER_1_LEVELS[4]);
    expect(terrain.exit({ gx: 1, gy: 1 }, 1)).toBe('twig');
    expect(terrain.exit({ gx: 2, gy: 2 }, 2)).toBe('edge');
    expect(compileTerrain(CHAPTER_1_LEVELS[5]).exit({ gx: 1, gy: 1 }, 3)).toBe('edge');
  });

  it('reproduces the level five fall with three direct wires and no neurons', () => {
    const level = CHAPTER_1_LEVELS[4];
    const brain = {
      ...level.initialBrain,
      wires: [wire('in_ahead', 'out_walk'), wire('in_left', 'out_turnL'), wire('in_right', 'out_turnR')],
    };
    const { history, finalWorld } = runCanopySimulation(level, brain);
    expect(history.map(frame => frame.ladybug.action)).toEqual(['idle', 'walk', 'turnR', 'fall']);
    expect(finalWorld.snappedTwig).toEqual({ gx: 1, gy: 2 });
    expect(finalWorld.eatenAphidIds).toEqual(['a1']);
  });

  it('a weak inhibitor still moves Ruby and the hawk catches her', () => {
    const level = CHAPTER_1_LEVELS[2];
    const wrong = starterBrain(level);
    wrong.wires.push(wire('in_shadow', 'out_walk', -1));
    expect(runCanopySimulation(level, wrong).finalWorld.failReason).toBe('hawk');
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
