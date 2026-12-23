import { describe, expect, it } from 'vitest';
import { BrainGraph, cloneBrain, countPlaceableNodes } from '../../engine/types';
import { addBlock, starterBrain, tune, wire } from '../circuits';
import { CHAPTER_1_LEVELS as levels } from '../levels';
import { result, stars } from '../progress';
import { runCanopySimulation } from '../simulator';

function run(number: number, brain: BrainGraph = levels[number - 1].hintSolution) {
  return runCanopySimulation(levels[number - 1], brain);
}

describe('Climbing Home', () => {
  it('paces the climb with strictly monotonic tool unlocks and no disabled tools', () => {
    expect(levels).toHaveLength(20);
    expect(new Set(levels.map(l => l.id)).size).toBe(20);
    expect(levels.map(l => l.index)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(levels.map(l => l.scenery)).toEqual([
      ...Array(4).fill('glade'), ...Array(4).fill('brook'), ...Array(4).fill('hollow'),
      ...Array(4).fill('canopy'), ...Array(4).fill('twilight'),
    ]);
    expect(levels.filter(l => l.starter).map(l => l.index)).toEqual([5, 6, 13, 17]);
    expect(levels.filter(l => l.tutorial).map(l => l.tutorial)).toEqual(['wire', 'weight', 'threshold', 'loop']);

    // Once unlocked, weights, neurons, and self-loops are never taken away.
    for (let i = 1; i < levels.length; i++) {
      const prev = levels[i - 1], cur = levels[i];
      for (const w of prev.allowedWeights) expect(cur.allowedWeights).toContain(w);
      for (const p of prev.palette) expect(cur.palette).toContain(p);
      if (prev.allowSelfLoop) expect(cur.allowSelfLoop).toBe(true);
    }
    expect(levels.find(l => l.allowedWeights.includes(-1))?.index).toBe(5);
    expect(levels.find(l => l.palette.includes('neuron'))?.index).toBe(13);
    expect(levels.find(l => l.allowSelfLoop)?.index).toBe(17);
    expect(levels.find(l => l.dewSigns.length)?.index).toBe(19);
  });

  it('defaults newly added neurons to threshold 1', () => {
    const added = addBlock(levels[12].initialBrain, 'neuron');
    expect(added.nodes.at(-1)?.threshold).toBe(1);
  });

  it.each(levels)('$title has an achievable par and every example wire does real work', level => {
    const { hintSolution: brain, par, index } = level;
    expect(run(index, level.initialBrain).finalWorld.status).toBe('failed');
    const { finalWorld: world } = run(index);
    expect(world.status).toBe('won');
    expect(world.eatenAphidIds).toHaveLength(level.aphids.length);
    expect(countPlaceableNodes(brain)).toBe(par.maxBlocks);
    expect(world.tick).toBe(par.maxTicks);
    expect(stars(result(level, brain, world.tick))).toBe(3);

    for (const link of brain.wires) {
      const other = { nodes: brain.nodes, wires: brain.wires.filter(w => w !== link) };
      expect(run(index, other).finalWorld.status, link.id).toBe('failed');
    }
  });

  it('progresses cleanly through straight, corner, two corners, ring, owl brake and single branch tie-break', () => {
    // L1–L4 use only positive wires: straight, right corner, two corners, single loop.
    for (const idx of [1, 2, 3, 4]) {
      expect(levels[idx - 1].hintSolution.wires.every(w => w.weight === 1)).toBe(true);
    }
    expect(run(2, { ...levels[1].initialBrain, wires: levels[0].hintSolution.wires }).finalWorld.status).toBe('failed');
    expect(run(3).history.map(w => w.ladybug.action)).toContain('turnR');
    expect(run(3).history.map(w => w.ladybug.action)).toContain('turnL');
    // L5 Eye in the Sky starter gets caught by the owl until braked.
    expect(run(5, starterBrain(levels[4])).finalWorld.failReason).toBe('hawk');
    // L6 Single Branch starter stalls at the fork tie until Right brakes Turn left.
    expect(run(6, starterBrain(levels[5])).finalWorld.failReason).toBe('timeout');
  });

  it('rewards the quicker way round loops and supports multiple creative solutions on Crown Ring', () => {
    const ring = levels[3];
    const reverse = cloneBrain(ring.hintSolution);
    reverse.wires = reverse.wires.map(w => w.toNode === 'out_turnR' ? wire(w.fromNode, 'out_turnL', w.weight) : w);
    const slow = run(4, reverse).finalWorld;
    expect(slow.status).toBe('won');
    expect(stars(result(ring, reverse, slow.tick))).toBe(2);
    const reckless = { ...ring.initialBrain, wires: [wire('power', 'out_walk')] };
    expect(run(4, reckless).finalWorld.failReason).toBe('fall');
    expect(run(8, ring.hintSolution).history.filter(w => w.ladybug.action === 'turnR')).toHaveLength(2);
    expect(run(11, ring.hintSolution).finalWorld.status).toBe('failed');

    // L14 Crown Ring supports a simple 2-wire Always U-turn AND faster 4-wire loop-first routes.
    const crown = levels[13];
    const simpleBias = { ...crown.initialBrain, wires: [wire('in_ahead', 'out_walk'), wire('power', 'out_turnR')] };
    const biasRun = run(14, simpleBias).finalWorld;
    expect(biasRun.status).toBe('won');
    expect(biasRun.tick).toBeGreaterThan(crown.par.maxTicks);
    const sideSensors = {
      ...crown.initialBrain,
      wires: [wire('in_ahead', 'out_walk'), wire('in_left', 'out_turnL'), wire('in_right', 'out_turnR'), wire('in_left', 'out_turnR', -1)],
    };
    const sideRun = run(14, sideSensors).finalWorld;
    expect(sideRun.status).toBe('won');
    expect(sideRun.tick).toBe(crown.par.maxTicks);
  });

  it('requires owl brakes cleanly across Eye in the Sky, Shadow Bend, Figure Eight, Quiet Canopy and Home at Last', () => {
    for (const [levelIndex, count] of [[5, 1], [7, 2], [12, 1], [16, 1], [20, 1]]) {
      const level = levels[levelIndex - 1];
      const brain = level.hintSolution;
      const brakes = brain.wires.filter(w => w.fromNode === 'in_shadow');
      expect(brakes).toHaveLength(count);
      for (const brake of brakes) {
        const reckless = { ...brain, wires: brain.wires.filter(w => w !== brake) };
        expect(run(level.index, reckless).finalWorld.failReason).toBe('hawk');
      }
    }
  });

  it('introduces Berry cleanly on L10, then teaches and practices a threshold-2 AND neuron on L13, L15, L16', () => {
    expect(run(10).history.find(w => w.ladybug.action === 'turnL')?.sensors.berrySign).toBe(1);
    for (const idx of [13, 15, 16]) {
      const lv = levels[idx - 1];
      // L10's direct berry brain fails because a berry sits on a right-only bend.
      expect(run(idx, { ...lv.initialBrain, wires: levels[9].hintSolution.wires }).finalWorld.status).toBe('failed');
      // Default threshold 1 (OR gate) fires early and fails; raising to 2 wins.
      const or = tune(lv.hintSolution, { kind: 'node', id: 'both' }, 1);
      expect(run(idx, or).finalWorld.status).toBe('failed');
    }
  });

  it.each(levels.slice(16))('$title exercises memory, owl stealth and dew reset cleanly', level => {
    const { history, finalWorld } = run(level.index, level.hintSolution);
    const start = history.findIndex(w => w.berryTriggered);
    const end = history.findIndex(w => w.dewTriggered);
    expect(start).toBeGreaterThan(0);
    const lit = history.slice(start + 1, end < 0 ? undefined : end + 1);
    expect(lit.length).toBeGreaterThan(1);
    expect(lit.every(w => w.trace?.nodeValues.memory === 1)).toBe(true);
    expect(history.some(w => w.ladybug.tucked)).toBe(!!level.hawks.length);
    if (level.dewSigns.length) {
      expect(end).toBeGreaterThan(start);
      expect(history.slice(end + 1).every(w => w.trace?.nodeValues.memory === 0)).toBe(true);
      expect(history[end + 1].trace?.nodeValues.in_dew).toBe(1);
      expect(history.filter(w => w.dewTriggered)).toHaveLength(1);
    }
    if (level.nest) expect(finalWorld.ladybug).toMatchObject(level.nest);
  });

  it('rejects missing memory, missing owl freeze, and missing dew reset in Twilight Crown', () => {
    // L17 starter lacks the self-loop so memory fades before the corner.
    expect(run(17, starterBrain(levels[16])).finalWorld.status).toBe('failed');
    // L18 Memory Ring loops forever without memory.
    expect(run(18, levels[9].hintSolution).finalWorld.status).toBe('failed');
    // L19 and L20 fail without Dew reset.
    for (const idx of [19, 20]) {
      const lv = levels[idx - 1];
      const sticky = { ...lv.hintSolution, wires: lv.hintSolution.wires.filter(w => w.fromNode !== 'in_dew') };
      expect(run(idx, sticky).finalWorld.status).toBe('failed');
    }
    // L20 also fails without the owl brake.
    const l20NoOwl = { ...levels[19].hintSolution, wires: levels[19].hintSolution.wires.filter(w => w.fromNode !== 'in_shadow') };
    expect(run(20, l20NoOwl).finalWorld.failReason).toBe('hawk');
  });
});
