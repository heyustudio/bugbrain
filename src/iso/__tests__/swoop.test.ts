import { expect, it } from 'vitest';
import { Box3, Group, Vector3 } from 'three';
import { starterBrain, wire } from '../../game/circuits';
import { CHAPTER_1_LEVELS } from '../../game/levels';
import { createInitialWorldState, getHawkPosition, playback } from '../../game/simulator';
import { compileTerrain } from '../../game/terrain';
import { owl } from '../hawk';
import { frameTerrain } from '../projection';
import { surfaceGeometry } from '../surface';
import { swoopPose } from '../swoop';

it.each([4, 6, 10, 17, 19, 20])('animates one dive for each stretch of shadow on level %i', index => {
  const level = CHAPTER_1_LEVELS[index - 1];
  for (const brain of [level.hintSolution, ...(level.speedSolution ? [level.speedSolution] : [])]) {
    const route = playback(level, brain);
    const frozen = route.filter(world => world.ladybug.tucked);
    const at = (i: number, t: number) => swoopPose(frozen[i], route, t, level.hawks, .5)!;

    expect(frozen.length).toBeGreaterThan(0);
    for (const [i, world] of frozen.entries()) {
      if (!route[world.tick - 1].ladybug.tucked) {
        expect(at(i, 0).duck).toBe(0);
        expect(at(i, .54)).toMatchObject({ strike: 1, duck: 1, lift: 0 });
      } else {
        expect(at(i, 0).duck).toBe(at(i - 1, 1).duck);
        expect(at(i, 0).strike).toBeCloseTo(at(i - 1, 1).strike);
        expect(at(i, .54)).toBeDefined();
        expect(at(i, .54).strike).toBeLessThanOrEqual(at(i, 0).strike);
      }
      if (!world.sensors.skyShadow) expect(at(i, 1)).toMatchObject({ duck: 0, strike: 0, lift: 0 });
    }
  }
});

it('keeps Ruby on the bark until the talons reach her, even on a +2 wire', () => {
  const level = CHAPTER_1_LEVELS[3];
  const brain = starterBrain(level);
  brain.wires.push(wire('in_shadow', 'out_walk', 2));
  const route = playback(level, brain);
  const caught = route.at(-1)!;
  const at = (t: number) => swoopPose(caught, route, t, level.hawks, .5)!;
  expect(caught.ladybug.action).toBe('caught');
  expect(at(.54)).toMatchObject({ strike: 1, lift: 0, duck: 0 });
  expect(at(1).lift).toBeGreaterThan(0);
  expect(at(1.5).lift).toBe(at(1).lift);
});

it('cues the first sliver of shadow on the wood once per pass, including after reset', () => {
  const level = CHAPTER_1_LEVELS[3];
  const terrain = compileTerrain(level);
  const patrol = level.hawks[0];
  const world = createInitialWorldState(level);
  const view = frameTerrain(terrain, 390, 420);
  const draw = owl(new Group(), patrol, new Vector3(), surfaceGeometry(terrain).overlaps);
  function frame(clock: number) {
    const tick = Math.floor(clock) + 1;
    return draw({ ...world, tick }, clock - tick + 1, undefined, view);
  }
  // The first branch runs along y=0. The soft shadow extends .08 past the
  // detection radius and touches the near edge well before reaching Ruby.
  const speed = getHawkPosition(patrol, 1).gy - patrol.from.gy;
  const contact = (-.5 - patrol.shadowRadius - .08 - patrol.from.gy) / speed;
  expect(frame(0)).toBe(false);
  expect(frame(contact - .001)).toBe(false);
  expect(frame(contact + .001)).toBe(true);
  expect(frame(contact + .001)).toBe(false);
  expect(frame(3)).toBe(false);
  expect(frame(patrol.periodTicks + contact + .001)).toBe(true);
  expect(frame(3)).toBe(false);
  expect(frame(3.1)).toBe(false);
  expect(frame(0)).toBe(false);
  expect(frame(contact + .001)).toBe(true);
});

it.each([4, 6, 10, 17, 19, 20])('flies fully out of view at full size in level %i', index => {
  const level = CHAPTER_1_LEVELS[index - 1];
  const terrain = compileTerrain(level);
  const world = createInitialWorldState(level);
  for (const patrol of level.hawks) {
    const group = new Group();
    const draw = owl(group, patrol, new Vector3(), surfaceGeometry(terrain).overlaps);
    const bird = group.children[0];
    for (const [width, height] of [[390, 420], [1366, 520]]) {
      const view = frameTerrain(terrain, width, height);
      let clock = patrol.periodTicks - patrol.phaseOffset;
      while (getHawkPosition(patrol, clock).visible) {
        const tick = Math.floor(clock) + 1;
        draw({ ...world, tick }, clock - tick + 1, undefined, view);
        expect(bird.visible).toBe(true);
        expect(bird.scale.toArray()).toEqual([1, 1, 1]);
        clock += .05;
      }
      const bounds = new Box3().setFromObject(bird, true);
      bounds.applyMatrix4(view.camera.matrixWorldInverse).applyMatrix4(view.camera.projectionMatrix);
      expect(bounds.min.y).toBeGreaterThan(1);
    }
  }
});

it.each([4, 6, 10, 17, 19, 20])('swoops smoothly from cruising altitude without jarring off-screen plunges on level %i', index => {
  const level = CHAPTER_1_LEVELS[index - 1];
  const terrain = compileTerrain(level);
  const view = frameTerrain(terrain, 800, 480);
  const overlaps = surfaceGeometry(terrain).overlaps;
  for (const brain of [level.hintSolution, ...(level.speedSolution ? [level.speedSolution] : [])]) {
    const route = playback(level, brain);
    const draws = level.hawks.map(patrol => {
      const group = new Group();
      const fn = owl(group, patrol, new Vector3(), overlaps);
      return { patrol, fn, bird: group.children[0] };
    });
    for (const world of route) {
      if (!world.ladybug.tucked) continue;
      const samples = [0, .54, .99].map(t => {
        const pose = swoopPose(world, route, t, level.hawks, view.elevation)!;
        const active = draws.find(d => d.patrol === pose.patrol)!;
        active.fn(world, t, pose, view);
        const p = active.bird.position;
        return view.project({ gx: p.x, gy: p.z }, p.y).y;
      });
      expect(samples[0]).toBeGreaterThan(0);
      expect(Math.abs(samples[1] - samples[0])).toBeLessThan(120);
      expect(Math.abs(samples[1] - samples[2])).toBeLessThan(120);
    }
  }
});
