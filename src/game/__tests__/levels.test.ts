import { describe, expect, it } from 'vitest';
import { cloneBrain, countPlaceableNodes } from '../../engine/types';
import { CHAPTER_1_LEVELS } from '../levels';
import { runCanopySimulation } from '../simulator';

describe('Chapter 1 (Ladybug — Sunlit Canopy) — All 6 Levels', () => {
  it('Level 1 (Full Steam Ahead): wins with 1 direct +1 wire, fails when unwired', () => {
    const lv = CHAPTER_1_LEVELS[0];
    // Unwired fails by timeout
    expect(runCanopySimulation(lv, lv.initialBrain).finalWorld.status).toBe('failed');

    // Canonical solution: Branch Ahead (+1) -> Walk
    const brain = cloneBrain(lv.initialBrain);
    brain.wires.push({
      id: 'w1',
      fromNode: 'in_ahead',
      fromPort: 'out',
      toNode: 'out_walk',
      toPort: 'in',
      weight: 1,
    });

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(3);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);
  });

  it('Level 2 (Not So Fast): naive direct wire snaps twig; Threshold >= 2 Neuron wins', () => {
    const lv = CHAPTER_1_LEVELS[1];

    // Naive direct wire steps onto flimsy twig (1) and snaps it!
    const naive = cloneBrain(lv.initialBrain);
    naive.wires.push({
      id: 'w1',
      fromNode: 'in_ahead',
      fromPort: 'out',
      toNode: 'out_walk',
      toPort: 'in',
      weight: 1,
    });
    const naiveRes = runCanopySimulation(lv, naive).finalWorld;
    expect(naiveRes.status).toBe('failed');
    expect(naiveRes.failReason).toBe('twig');

    // Proper solution: Neuron (threshold >= 2)
    const brain = cloneBrain(lv.initialBrain);
    brain.nodes.push({ id: 'n1', kind: 'neuron', threshold: 2, x: 400, y: 175 });
    brain.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'n1', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'n1', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
    );

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(3);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);
  });

  it('Level 3 (Eye in the Sky): walking under hawk fails; -2 inhibition freezes safely & wins', () => {
    const lv = CHAPTER_1_LEVELS[2];

    // Without hawk inhibition -> spotted!
    const reckless = cloneBrain(lv.initialBrain);
    reckless.wires.push({
      id: 'w1',
      fromNode: 'in_ahead',
      fromPort: 'out',
      toNode: 'out_walk',
      toPort: 'in',
      weight: 1,
    });
    const recklessRes = runCanopySimulation(lv, reckless).finalWorld;
    expect(recklessRes.status).toBe('failed');
    expect(recklessRes.failReason).toBe('hawk');

    // With Sky Shadow (-2) -> freezes under shadow and wins!
    const brain = cloneBrain(lv.initialBrain);
    brain.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_shadow', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: -2 },
    );
    const { finalWorld, history } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(history.some((w) => w.ladybug.tucked)).toBe(true);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
  });

  it('Level 4 (A Turn for the Better): Bias -> Walk + Bump Nose -> Turn R wins; Turn L falls', () => {
    const lv = CHAPTER_1_LEVELS[3];

    // Wrong turn direction (Turn L) walks off canopy
    const wrong = cloneBrain(lv.initialBrain);
    wrong.nodes.push({ id: 'b1', kind: 'bias', biasValue: 1, x: 350, y: 92 });
    wrong.wires.push(
      { id: 'w1', fromNode: 'b1', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_bump', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: 1 },
    );
    expect(runCanopySimulation(lv, wrong).finalWorld.failReason).toBe('fall');

    // Canonical solution: Bias (+1) -> Walk, Bump Nose (+1) -> Turn R
    const brain = cloneBrain(lv.initialBrain);
    brain.nodes.push({ id: 'b1', kind: 'bias', biasValue: 1, x: 350, y: 92 });
    brain.wires.push(
      { id: 'w1', fromNode: 'b1', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_bump', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
    );

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(4);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
  });

  it('Level 5 (New Directions): navigates both L & R branches while ignoring flimsy twigs', () => {
    const lv = CHAPTER_1_LEVELS[4];

    // Canonical 1-neuron solution (Branch Ahead inhibits turns + Threshold >= 2 for Walk)
    const brain = cloneBrain(lv.initialBrain);
    brain.nodes.push({ id: 'n_walk', kind: 'neuron', threshold: 2, x: 400, y: 92 });
    brain.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'n_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'n_walk', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w3', fromNode: 'in_left', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: 1 },
      { id: 'w4', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: -1 },
      { id: 'w5', fromNode: 'in_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
      { id: 'w6', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
    );

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(4);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
  });

  it('Level 6 (Canopy Explorer Finale): requires self-loop memory & hawk freeze; also works with Latch chip', () => {
    const lv = CHAPTER_1_LEVELS[5];

    // Stateless always-right brain takes the wrong branch at Fork B and fails!
    const alwaysRight = cloneBrain(lv.initialBrain);
    alwaysRight.nodes.push({ id: 'nw', kind: 'neuron', threshold: 2, x: 380, y: 80 });
    alwaysRight.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'nw', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'nw', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w3', fromNode: 'in_shadow', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: -2 },
      { id: 'w4', fromNode: 'in_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
      { id: 'w5', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
    );
    const wrongRes = runCanopySimulation(lv, alwaysRight).finalWorld;
    expect(wrongRes.status).toBe('failed');
    expect(wrongRes.ladybug.gx).toBe(1);
    expect(wrongRes.ladybug.gy).toBe(8);

    // Canonical Hand-Wired Self-Loop Memory Solution (4 neurons)
    const brain = cloneBrain(lv.initialBrain);
    brain.nodes.push(
      { id: 'n_walk', kind: 'neuron', threshold: 2, x: 400, y: 82 },
      { id: 'n_left', kind: 'neuron', threshold: 3, x: 460, y: 175 },
      { id: 'n_right', kind: 'neuron', threshold: 2, x: 460, y: 258 },
      { id: 'n_mem', kind: 'neuron', threshold: 1, x: 265, y: 294 },
    );
    brain.wires.push(
      // Walk + Hawk Freeze
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'n_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'n_walk', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w3', fromNode: 'in_shadow', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: -2 },
      // Self-loop Berry Memory
      { id: 'wm1', fromNode: 'in_berry', fromPort: 'out', toNode: 'n_mem', toPort: 'in', weight: 1 },
      { id: 'wm2', fromNode: 'n_mem', fromPort: 'out', toNode: 'n_mem', toPort: 'in', weight: 1 },
      // Turn L when Branch L == 2 AND Ahead == 0 AND Memory == 1
      { id: 'wl1', fromNode: 'in_left', fromPort: 'out', toNode: 'n_left', toPort: 'in', weight: 1 },
      { id: 'wl2', fromNode: 'in_ahead', fromPort: 'out', toNode: 'n_left', toPort: 'in', weight: -1 },
      { id: 'wl3', fromNode: 'n_mem', fromPort: 'out', toNode: 'n_left', toPort: 'in', weight: 1 },
      { id: 'wl4', fromNode: 'n_left', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: 1 },
      // Turn R when Branch R == 2 AND Ahead == 0 AND Memory == 0
      { id: 'wr1', fromNode: 'in_right', fromPort: 'out', toNode: 'n_right', toPort: 'in', weight: 1 },
      { id: 'wr2', fromNode: 'in_ahead', fromPort: 'out', toNode: 'n_right', toPort: 'in', weight: -1 },
      { id: 'wr3', fromNode: 'n_mem', fromPort: 'out', toNode: 'n_right', toPort: 'in', weight: -1 },
      { id: 'wr4', fromNode: 'n_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
    );

    const { finalWorld, history } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(4);
    expect(history.some((w) => w.ladybug.tucked)).toBe(true);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);

    // Without hawk freeze wire, the hawk catches the ladybug on the bridge!
    const noHawkBrain = cloneBrain(brain);
    noHawkBrain.wires = noHawkBrain.wires.filter((w) => w.id !== 'w3');
    expect(runCanopySimulation(lv, noHawkBrain).finalWorld.failReason).toBe('hawk');

    // Replay with unlocked Latch chip also wins!
    const latchBrain = cloneBrain(brain);
    const memNode = latchBrain.nodes.find((n) => n.id === 'n_mem')!;
    memNode.kind = 'latch';
    delete memNode.threshold;
    latchBrain.wires = latchBrain.wires
      .filter((w) => w.id !== 'wm2')
      .map((w) => (w.id === 'wm1' ? { ...w, toPort: 'set' } : w));
    expect(runCanopySimulation(lv, latchBrain).finalWorld.status).toBe('won');
  });
});
