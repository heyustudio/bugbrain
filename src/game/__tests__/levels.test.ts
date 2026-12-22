import { describe, expect, it } from 'vitest';
import { BrainGraph, cloneBrain, countPlaceableNodes } from '../../engine/types';
import { addBlock, settings, starterBrain, tune, wire } from '../circuits';
import { CHAPTER_1_LEVELS as levels } from '../levels';
import { result, stars } from '../progress';
import { runCanopySimulation } from '../simulator';

function run(number: number, brain: BrainGraph = levels[number - 1].hintSolution) {
  return runCanopySimulation(levels[number - 1], brain);
}

describe('Climbing Home', () => {
  it('paces the climb, limits scaffolding to introductions and keeps the finale clean', () => {
    expect(levels).toHaveLength(20);
    expect(new Set(levels.map(l => l.id)).size).toBe(20);
    expect(levels.map(l => l.index)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(levels.map(l => l.scenery)).toEqual([
      ...Array(4).fill('glade'), ...Array(3).fill('brook'), ...Array(4).fill('hollow'),
      ...Array(4).fill('canopy'), ...Array(5).fill('twilight'),
    ]);
    expect(levels.filter(l => l.starter).map(l => l.index)).toEqual([3, 12, 16]);
    expect(levels.filter(l => l.tutorial).map(l => l.tutorial)).toEqual(['wire', 'weight', 'threshold', 'loop']);
    expect(levels.slice(0, 11).every(l => !l.palette.length)).toBe(true);
    expect(levels.find(l => l.allowSelfLoop)?.index).toBe(16);
    expect(levels.find(l => l.dewSigns.length)?.index).toBe(18);
    expect(levels.find(l => l.allowedWeights.includes(2))?.index).toBe(15);
  });

  it.each(levels)('$title has an achievable par and every example wire does real work', level => {
    const { hintSolution: brain, par, index } = level;
    expect(run(index, level.initialBrain).finalWorld.status).toBe('failed');
    const { finalWorld: world } = run(index);
    expect(world.status).toBe('won');
    expect(world.eatenAphidIds).toHaveLength(level.aphids.length);
    expect(world.tick).toBe(par.maxTicks);
    expect(countPlaceableNodes(brain)).toBe(par.maxBlocks);
    for (const link of brain.wires) {
      const other = { nodes: brain.nodes, wires: brain.wires.filter(w => w !== link) };
      expect(run(index, other).finalWorld.status, link.id).toBe('failed');
    }
  });

  it('needs a first turn, then a brake, then both kinds of turn', () => {
    for (const n of [2, 3, 4]) {
      const brain = cloneBrain(levels[n - 1].initialBrain);
      brain.wires = levels[n - 2].hintSolution.wires;
      expect(run(n, brain).finalWorld.status).toBe('failed');
    }
    const bounce = run(3, starterBrain(levels[2]));
    expect(bounce.history.some(w => w.ladybug.dir === 2)).toBe(true);
    expect(run(4).history.map(w => w.ladybug.action)).toContain('turnL');
  });

  it('rewards the quicker way round the ring but accepts a slower reverse circuit', () => {
    const ring = levels[4];
    const reverse = cloneBrain(ring.hintSolution);
    reverse.wires = reverse.wires.map(w => w.toNode === 'out_turnR' ? wire(w.fromNode, 'out_turnL', w.weight) : w);
    const slow = run(5, reverse).finalWorld;
    expect(slow.status).toBe('won');
    expect(stars(result(ring, reverse, slow.tick))).toBe(2);
    const reckless = { ...ring.initialBrain, wires: [wire('power', 'out_walk')] };
    expect(run(5, reckless).finalWorld.failReason).toBe('fall');
    expect(run(6, ring.hintSolution).history.filter(w => w.ladybug.action === 'turnR')).toHaveLength(2);
    expect(run(7, ring.hintSolution).finalWorld.status).toBe('failed');
    expect(run(11, ring.hintSolution).finalWorld.status).toBe('won');
  });

  it('requires progressively more brakes, then leaves the spiral in peace', () => {
    for (const [i, count] of [1, 2, 3].entries()) {
      const level = levels[7 + i];
      const brain = level.hintSolution;
      const brakes = brain.wires.filter(w => w.fromNode === 'in_shadow');
      expect(brakes).toHaveLength(count);
      for (const brake of brakes) {
        const reckless = { ...brain, wires: brain.wires.filter(w => w !== brake) };
        expect(run(level.index, reckless).finalWorld.failReason).toBe('hawk');
      }
    }
    const [first, second] = levels[9].hawks;
    expect(first.phaseOffset).not.toBe(second.phaseOffset);
    for (const bird of [first, second]) {
      const one = { ...levels[9], hawks: [bird] };
      expect(runCanopySimulation(one, one.hintSolution).history.some(w => w.ladybug.tucked)).toBe(true);
    }
    expect(levels[10].hawks).toHaveLength(0);
  });

  it('rejects single sides, OR and an unfiltered crossroads', () => {
    const twins = levels[11];
    const direct = [wire('in_ahead', 'out_walk'), wire('in_right', 'out_turnR')];
    expect(run(12, { ...twins.initialBrain, wires: direct }).finalWorld.status).toBe('failed');
    const or = tune(twins.hintSolution, { kind: 'node', id: 'both' }, 1);
    expect(run(12, or).finalWorld.status).toBe('failed');
    expect(run(13, twins.hintSolution).finalWorld.status).toBe('failed');
    for (const level of [levels[12], levels[14]]) {
      // These isolated exercises give the brake to the neuron. The earlier
      // three-wire direct corner trick must not be available here.
      const graph = { ...level.initialBrain, wires: [wire('in_ahead', 'out_turnR')] };
      expect(settings(level, graph, { kind: 'wire', id: graph.wires[0].id })?.values).not.toContain(-1);
    }
    expect(run(14).history.find(w => w.ladybug.action === 'turnL')?.sensors.berrySign).toBe(1);
  });

  it('needs both double weights for the compact example but allows a two-neuron solution', () => {
    const level = levels[14];
    for (const w of level.hintSolution.wires.filter(w => Math.abs(w.weight) === 2)) {
      const weak = tune(level.hintSolution, { kind: 'wire', id: w.id }, Math.sign(w.weight));
      expect(run(15, weak).finalWorld.status).toBe('failed');
    }
    const fallback = addBlock(level.hintSolution, 'neuron');
    fallback.nodes.at(-1)!.threshold = 1;
    fallback.wires = [
      wire('in_ahead', 'out_walk'), wire('in_left', 'both'), wire('in_right', 'both'),
      wire('in_ahead', 'both', -1), wire('both', 'out_turnR'),
      wire('in_berry', 'neuron_1'), wire('in_ahead', 'neuron_1', -1), wire('neuron_1', 'out_turnR'),
    ];
    const win = run(15, fallback).finalWorld;
    expect(win.status).toBe('won');
    expect(stars(result(level, fallback, win.tick))).toBe(2);
  });

  it.each(levels.slice(15))('$title needs a lasting memory, including while ducking', level => {
    const { history, finalWorld } = run(level.index);
    const start = history.findIndex(w => w.berryTriggered);
    const end = history.findIndex(w => w.dewTriggered);
    expect(start).toBeGreaterThan(0);
    const lit = history.slice(start + 1, end < 0 ? undefined : end + 1);
    expect(lit.length).toBeGreaterThan(1);
    expect(lit.every(w => w.trace?.nodeValues.memory === 1)).toBe(true);
    expect(lit.some(w => w.ladybug.tucked)).toBe(!!level.hawks.length);
    if (level.dewSigns.length) {
      expect(end).toBeGreaterThan(start);
      expect(history.slice(end + 1).every(w => w.trace?.nodeValues.memory === 0)).toBe(true);
      expect(history[end + 1].trace?.nodeValues.in_dew).toBe(1);
      expect(history.filter(w => w.dewTriggered)).toHaveLength(1);
    }
    if (level.nest) expect(finalWorld.ladybug).toMatchObject(level.nest);
  });

  it('rejects a stateless fork rule, a sticky loop after dew and the previous brain at the crown', () => {
    expect(run(16, levels[13].hintSolution).finalWorld.status).toBe('failed');
    expect(run(17, levels[15].hintSolution).finalWorld.failReason).toBe('hawk');
    expect(run(18, levels[15].hintSolution).finalWorld.status).toBe('failed');
    expect(run(19, levels[17].hintSolution).finalWorld.failReason).toBe('hawk');
    expect(run(20, levels[18].hintSolution).finalWorld.status).toBe('failed');
    expect(run(20, tune(levels[19].hintSolution, { kind: 'node', id: 'both' }, 1)).finalWorld.status).toBe('failed');
  });

  it('lets a right-only memory backtrack on the bridge but makes it revisit a decoy without the dew reset', () => {
    for (const level of levels.slice(15, 19)) {
      const detour = {
        nodes: level.hintSolution.nodes,
        wires: [
          wire('in_ahead', 'out_walk'), wire('in_berry', 'memory'), wire('memory', 'memory'),
          wire('in_right', 'out_turnR'), wire('memory', 'out_turnR'), wire('in_ahead', 'out_turnR', -2),
          ...level.hawks.length ? [wire('in_shadow', 'out_walk', -1), wire('in_shadow', 'out_turnR', -2)] : [],
        ],
      };
      const world = run(level.index, detour).finalWorld;
      if (level.dewSigns.length) expect(world.status).toBe('failed');
      else {
        expect(world.status).toBe('won');
        expect(stars(result(level, detour, world.tick))).toBe(2);
      }
    }
  });
});
