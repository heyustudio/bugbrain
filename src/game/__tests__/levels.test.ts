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

  it('Level 2 (Twin Branches): OR/single-side wires take decoy stubs; Threshold >= 2 AND Neuron wins', () => {
    const lv = CHAPTER_1_LEVELS[1];

    // Naive direct wire Right -> Turn R takes early decoy stub (1,3) and fails
    const naiveRight = cloneBrain(lv.initialBrain);
    naiveRight.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
    );
    expect(runCanopySimulation(lv, naiveRight).finalWorld.status).toBe('failed');

    // Threshold 1 (OR gate) also takes early decoy stub and fails
    const orGate = cloneBrain(lv.initialBrain);
    orGate.nodes.push({ id: 'n1', kind: 'neuron', threshold: 1, x: 360, y: 238 });
    orGate.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_left', fromPort: 'out', toNode: 'n1', toPort: 'in', weight: 1 },
      { id: 'w3', fromNode: 'in_right', fromPort: 'out', toNode: 'n1', toPort: 'in', weight: 1 },
      { id: 'w4', fromNode: 'n1', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
    );
    expect(runCanopySimulation(lv, orGate).finalWorld.status).toBe('failed');

    // Proper solution: Left + Right -> Neuron (threshold >= 2) -> Turn R
    const brain = cloneBrain(orGate);
    brain.nodes.find((n) => n.id === 'n1')!.threshold = 2;

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(3);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);
  });

  it('Level 3 (Eye in the Sky): walking under hawk fails; -1 inhibition freezes safely & wins', () => {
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

    // With Sky Shadow (-1) -> freezes under shadow and wins!
    const brain = cloneBrain(lv.initialBrain);
    brain.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_shadow', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: -1 },
    );
    const { finalWorld, history } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(history.some((w) => w.ladybug.tucked)).toBe(true);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);
  });

  it('Level 4 (A Turn for the Better): Bias -> Walk falls; Ahead -> Walk + NOT-gate Turn R wins within par', () => {
    const lv = CHAPTER_1_LEVELS[3];

    // Constant Walk without sensing Ahead walks right off the corner edge
    const reckless = cloneBrain(lv.initialBrain);
    reckless.nodes.push({ id: 'b1', kind: 'bias', biasValue: 1, x: 350, y: 258 });
    reckless.wires.push({
      id: 'w1', fromNode: 'b1', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1,
    });
    expect(runCanopySimulation(lv, reckless).finalWorld.failReason).toBe('fall');

    // Canonical solution: Ahead (+1) -> Walk, Bias (+1) + Ahead (-1) -> Turn R
    const brain = cloneBrain(lv.initialBrain);
    brain.nodes.push({ id: 'b1', kind: 'bias', biasValue: 1, x: 350, y: 258 });
    brain.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'b1', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
      { id: 'w3', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
    );

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(4);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);

    // Reversing with Turn L still solves via U-turn, but exceeds par ticks
    const slow = cloneBrain(brain);
    for (const w of slow.wires) {
      if (w.toNode === 'out_turnR') w.toNode = 'out_turnL';
    }
    const slowRes = runCanopySimulation(lv, slow).finalWorld;
    expect(slowRes.status).toBe('won');
    expect(slowRes.tick).toBeGreaterThan(lv.par.maxTicks);
  });

  it('Level 5 (New Directions): navigates both L & R branches with Ahead inhibiting turns', () => {
    const lv = CHAPTER_1_LEVELS[4];

    // Without Ahead inhibition, turning right puts the previous branch on the right and loops back
    const naive = cloneBrain(lv.initialBrain);
    naive.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_left', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: 1 },
      { id: 'w3', fromNode: 'in_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
    );
    expect(runCanopySimulation(lv, naive).finalWorld.status).toBe('failed');

    // Canonical 0-block solution
    const brain = cloneBrain(naive);
    brain.wires.push(
      { id: 'w4', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: -1 },
      { id: 'w5', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
    );

    const { finalWorld } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(4);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);
  });

  it('Level 6 (Canopy Explorer Finale): requires self-loop memory & hawk freeze', () => {
    const lv = CHAPTER_1_LEVELS[5];

    // Stateless always-right brain takes the wrong branch at Fork B and fails!
    const alwaysRight = cloneBrain(lv.initialBrain);
    alwaysRight.wires.push(
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_shadow', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: -1 },
      { id: 'w3', fromNode: 'in_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
      { id: 'w4', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
    );
    const wrongRes = runCanopySimulation(lv, alwaysRight).finalWorld;
    expect(wrongRes.status).toBe('failed');
    expect(wrongRes.ladybug.gx).toBe(1);
    expect(wrongRes.ladybug.gy).toBe(8);

    // Canonical Hand-Wired Self-Loop Memory Solution (2 neurons)
    const brain = cloneBrain(lv.initialBrain);
    brain.nodes.push(
      { id: 'n_left', kind: 'neuron', threshold: 2, x: 445, y: 175 },
      { id: 'n_mem', kind: 'neuron', threshold: 1, x: 273, y: 288 },
    );
    brain.wires.push(
      // Walk + Hawk Freeze
      { id: 'w1', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: 1 },
      { id: 'w2', fromNode: 'in_shadow', fromPort: 'out', toNode: 'out_walk', toPort: 'in', weight: -1 },
      // Self-loop Berry Memory
      { id: 'wm1', fromNode: 'in_berry', fromPort: 'out', toNode: 'n_mem', toPort: 'in', weight: 1 },
      { id: 'wm2', fromNode: 'n_mem', fromPort: 'out', toNode: 'n_mem', toPort: 'in', weight: 1 },
      // Turn L when Branch L == 1 AND Ahead == 0 AND Memory == 1
      { id: 'wl1', fromNode: 'in_left', fromPort: 'out', toNode: 'n_left', toPort: 'in', weight: 1 },
      { id: 'wl2', fromNode: 'in_ahead', fromPort: 'out', toNode: 'n_left', toPort: 'in', weight: -1 },
      { id: 'wl3', fromNode: 'n_mem', fromPort: 'out', toNode: 'n_left', toPort: 'in', weight: 1 },
      { id: 'wl4', fromNode: 'n_left', fromPort: 'out', toNode: 'out_turnL', toPort: 'in', weight: 1 },
      // Turn R when Branch R == 1 AND Ahead == 0 AND Memory == 0
      { id: 'wr1', fromNode: 'in_right', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: 1 },
      { id: 'wr2', fromNode: 'in_ahead', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
      { id: 'wr3', fromNode: 'n_mem', fromPort: 'out', toNode: 'out_turnR', toPort: 'in', weight: -1 },
    );

    const { finalWorld, history } = runCanopySimulation(lv, brain);
    expect(finalWorld.status).toBe('won');
    expect(finalWorld.eatenAphidIds.length).toBe(4);
    expect(history.some((w) => w.ladybug.tucked)).toBe(true);
    expect(finalWorld.tick).toBeLessThanOrEqual(lv.par.maxTicks);
    expect(countPlaceableNodes(brain)).toBeLessThanOrEqual(lv.par.maxBlocks);

    // Without hawk freeze wire, the hawk catches the ladybug on the bridge!
    const noHawkBrain = cloneBrain(brain);
    noHawkBrain.wires = noHawkBrain.wires.filter((w) => w.id !== 'w2');
    expect(runCanopySimulation(lv, noHawkBrain).finalWorld.failReason).toBe('hawk');
  });
});
