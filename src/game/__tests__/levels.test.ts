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
      ...Array(4).fill('glade'), ...Array(3).fill('brook'), ...Array(4).fill('hollow'),
      ...Array(4).fill('canopy'), ...Array(5).fill('twilight'),
    ]);
    expect(levels.filter(l => l.starter).map(l => l.index)).toEqual([3, 4, 5, 16]);
    expect(levels.filter(l => l.tutorial).map(l => l.tutorial)).toEqual(['wire', 'threshold', 'weight', 'loop']);

    // Once unlocked, weights, neurons, and self-loops are never taken away.
    for (let i = 1; i < levels.length; i++) {
      const prev = levels[i - 1], cur = levels[i];
      for (const w of prev.allowedWeights) expect(cur.allowedWeights).toContain(w);
      for (const p of prev.palette) expect(cur.palette).toContain(p);
      if (prev.allowSelfLoop) expect(cur.allowSelfLoop).toBe(true);
    }
    expect(levels.find(l => l.palette.includes('neuron'))?.index).toBe(3);
    expect(levels.find(l => l.allowedWeights.includes(-1))?.index).toBe(4);
    expect(levels.find(l => l.allowedWeights.includes(2))?.index).toBe(15);
    expect(levels.find(l => l.allowSelfLoop)?.index).toBe(16);
    expect(levels.find(l => l.dewSigns.length)?.index).toBe(18);
    expect(levels.filter(l => l.speedSolution).map(l => l.index)).toEqual([14, 17, 19, 20]);
  });

  it('defaults newly added neurons to threshold 1', () => {
    const added = addBlock(levels[2].initialBrain, 'neuron');
    expect(added.nodes.at(-1)?.threshold).toBe(1);
  });

  it.each(levels)('$title has an achievable par and every example wire does real work', level => {
    const { hintSolution: brain, speedSolution, par, index } = level;
    expect(run(index, level.initialBrain).finalWorld.status).toBe('failed');
    const { finalWorld: world } = run(index);
    expect(world.status).toBe('won');
    expect(world.eatenAphidIds).toHaveLength(level.aphids.length);
    expect(countPlaceableNodes(brain)).toBe(par.maxBlocks);

    if (speedSolution) {
      // Mastery level: Efficiency (hintSolution) and Speed (speedSolution) are mutually exclusive!
      expect(world.tick).toBeGreaterThan(par.maxTicks);
      const eff = result(level, brain, world.tick);
      expect(eff.parBlocksEarned).toBe(true);
      expect(eff.parTicksEarned).toBe(false);
      expect(stars(eff)).toBe(2);

      const fastRun = run(index, speedSolution).finalWorld;
      expect(fastRun.status).toBe('won');
      expect(fastRun.eatenAphidIds).toHaveLength(level.aphids.length);
      expect(countPlaceableNodes(speedSolution)).toBeGreaterThan(par.maxBlocks);
      expect(fastRun.tick).toBe(par.maxTicks);
      const spd = result(level, speedSolution, fastRun.tick);
      expect(spd.parBlocksEarned).toBe(false);
      expect(spd.parTicksEarned).toBe(true);
      expect(stars(spd)).toBe(2);
      expect(stars(result(level, speedSolution, fastRun.tick, eff))).toBe(3);
    } else {
      expect(world.tick).toBe(par.maxTicks);
      expect(stars(result(level, brain, world.tick))).toBe(3);
    }

    for (const link of brain.wires) {
      const other = { nodes: brain.nodes, wires: brain.wires.filter(w => w !== link) };
      expect(run(index, other).finalWorld.status, link.id).toBe('failed');
    }
  });

  it('needs a first turn, a 3-way neuron crossing, an owl brake, a turn brake, then both kinds of turn', () => {
    expect(run(2, { ...levels[1].initialBrain, wires: levels[0].hintSolution.wires }).finalWorld.status).toBe('failed');
    const twin = levels[2];
    expect(run(3, { ...twin.initialBrain, wires: [wire('in_ahead', 'out_walk'), wire('in_right', 'out_turnR')] }).finalWorld.status).toBe('failed');
    expect(run(3, tune(twin.hintSolution, { kind: 'node', id: 'both' }, 1)).finalWorld.status).toBe('failed');
    expect(run(4, starterBrain(levels[3])).finalWorld.failReason).toBe('hawk');
    const bounce = run(5, starterBrain(levels[4]));
    expect(bounce.history.some(w => w.ladybug.dir === 2)).toBe(true);
    expect(run(7, { ...levels[6].initialBrain, wires: levels[4].hintSolution.wires }).finalWorld.status).toBe('failed');
    expect(run(7).history.map(w => w.ladybug.action)).toContain('turnL');
  });

  it('rewards the quicker way round the ring and separates There and Back from Canopy Fork', () => {
    const ring = levels[10];
    const reverse = cloneBrain(ring.hintSolution);
    reverse.wires = reverse.wires.map(w => w.toNode === 'out_turnR' ? wire(w.fromNode, 'out_turnL', w.weight) : w);
    const slow = run(11, reverse).finalWorld;
    expect(slow.status).toBe('won');
    expect(stars(result(ring, reverse, slow.tick))).toBe(2);
    const reckless = { ...ring.initialBrain, wires: [wire('power', 'out_walk')] };
    expect(run(11, reckless).finalWorld.failReason).toBe('fall');
    expect(run(12, ring.hintSolution).history.filter(w => w.ladybug.action === 'turnR')).toHaveLength(2);
    expect(run(13, ring.hintSolution).finalWorld.status).toBe('failed');
  });

  it('requires progressively more owl brakes across Eye in the Sky, Shadow Bend and Owl’s Gauntlet', () => {
    for (const [levelIndex, count] of [[4, 1], [6, 2], [10, 3]]) {
      const level = levels[levelIndex - 1];
      const brain = level.hintSolution;
      const brakes = brain.wires.filter(w => w.fromNode === 'in_shadow');
      expect(brakes).toHaveLength(count);
      for (const brake of brakes) {
        const reckless = { ...brain, wires: brain.wires.filter(w => w !== brake) };
        expect(run(level.index, reckless).finalWorld.failReason).toBe('hawk');
      }
    }
    const gauntlet = levels[9];
    const [first, second] = gauntlet.hawks;
    expect(first.phaseOffset).not.toBe(second.phaseOffset);
    for (const bird of [first, second]) {
      const one = { ...gauntlet, hawks: [bird] };
      expect(runCanopySimulation(one, one.hintSolution).history.some(w => w.ladybug.tucked)).toBe(true);
    }
  });

  it('introduces Berry cleanly, then brings back the threshold-2 AND neuron on Berry Fork', () => {
    expect(run(8).history.find(w => w.ladybug.action === 'turnL')?.sensors.berrySign).toBe(1);
    const fork = levels[8];
    // L8's direct berry brain fails because a berry sits on a right-only bend.
    expect(run(9, { ...fork.initialBrain, wires: levels[7].hintSolution.wires }).finalWorld.status).toBe('failed');
    // Default threshold 1 (OR gate) fires early and fails; raising to 2 wins.
    const or = tune(fork.hintSolution, { kind: 'node', id: 'both' }, 1);
    expect(run(9, or).finalWorld.status).toBe('failed');
  });

  it('requires double weights for the 0-block par on Double Sparks while allowing a 1-neuron fallback', () => {
    const level = levels[14];
    for (const w of level.hintSolution.wires.filter(w => Math.abs(w.weight) === 2)) {
      const weak = tune(level.hintSolution, { kind: 'wire', id: w.id }, Math.sign(w.weight));
      expect(run(15, weak).finalWorld.status).toBe('failed');
    }
    const fallback = addBlock(level.initialBrain, 'neuron');
    const n = fallback.nodes.at(-1)!;
    n.threshold = 2;
    fallback.wires = [
      wire('in_ahead', 'out_walk'),
      wire('in_left', n.id), wire('in_berry', n.id),
      wire('in_left', 'out_turnL'), wire('in_right', 'out_turnL', -1), wire('in_ahead', 'out_turnL', -2), wire(n.id, 'out_turnL'),
      wire('in_right', 'out_turnR'), wire('in_berry', 'out_turnR'), wire('in_ahead', 'out_turnR', -2), wire(n.id, 'out_turnR', -2),
    ];
    const win = run(15, fallback).finalWorld;
    expect(win.status).toBe('won');
    expect(stars(result(level, fallback, win.tick))).toBe(2);
  });

  it.each(levels.slice(15))('$title exercises memory, owl stealth and dew reset cleanly', level => {
    const brain = level.speedSolution ?? level.hintSolution;
    const { history, finalWorld } = run(level.index, brain);
    const start = history.findIndex(w => w.berryTriggered);
    const end = history.findIndex(w => w.dewTriggered);
    expect(start).toBeGreaterThan(0);
    const lit = history.slice(start + 1, end < 0 ? undefined : end + 1);
    expect(lit.length).toBeGreaterThan(1);
    expect(lit.every(w => w.trace?.nodeValues.memory === 1)).toBe(true);
    expect(lit.some(w => w.ladybug.tucked)).toBe(!!level.hawks.length);
    if (level.dewSigns.length && level.index !== 20) {
      expect(end).toBeGreaterThan(start);
      expect(history.slice(end + 1).every(w => w.trace?.nodeValues.memory === 0)).toBe(true);
      expect(history[end + 1].trace?.nodeValues.in_dew).toBe(1);
      expect(history.filter(w => w.dewTriggered)).toHaveLength(1);
    }
    if (level.nest) expect(finalWorld.ladybug).toMatchObject(level.nest);
  });

  it('rejects missing memory, missing owl freeze, and missing dew reset in Twilight Crown', () => {
    expect(run(16, levels[7].hintSolution).finalWorld.status).toBe('failed');
    expect(run(18, levels[15].hintSolution).finalWorld.status).toBe('failed');
    for (const idx of [17, 19, 20]) {
      const lv = levels[idx - 1];
      const noOwl = { ...lv.speedSolution!, wires: lv.speedSolution!.wires.filter(w => w.fromNode !== 'in_shadow') };
      expect(run(idx, noOwl).finalWorld.failReason).toBe('hawk');
    }
    // Without Dew reset, L19's shortcut turns into the decoy and L20 fails its 3rd fork.
    for (const idx of [19, 20]) {
      const lv = levels[idx - 1];
      const sticky = { ...lv.speedSolution!, wires: lv.speedSolution!.wires.filter(w => w.fromNode !== 'in_dew') };
      expect(run(idx, sticky).finalWorld.status).toBe('failed');
    }
    // L20 also fails without the owl brake on its 1-block Efficiency route.
    const l20NoOwl = { ...levels[19].hintSolution, wires: levels[19].hintSolution.wires.filter(w => w.fromNode !== 'in_shadow') };
    expect(run(20, l20NoOwl).finalWorld.failReason).toBe('hawk');
  });
});
