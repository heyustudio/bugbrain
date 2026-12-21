import { describe, expect, it } from 'vitest';
import { trainBrain } from '../train';
import { cloneBrain } from '../types';
import { validateLevel } from '../../levels/simulator';
import { VERTICAL_SLICE_LEVELS } from '../../levels/verticalSlice';

describe('Vertical Slice Levels (M2)', () => {
  for (const level of VERTICAL_SLICE_LEVELS) {
    it(`Level ${level.number} (${level.title}): canonical solution passes all cases and meets both Par goals`, () => {
      let brain = cloneBrain(level.referenceSolution);
      if (level.allowAutoTune && level.trainingSamples) {
        const tr = trainBrain(brain, level.trainingSamples, { seed: 42 });
        expect(tr.finalAccuracy).toBe(1);
        brain = tr.trainedBrain;
      }

      const result = validateLevel(level, brain);
      expect(result.allPassed).toBe(true);
      expect(result.parBlocksMet).toBe(true);
      expect(result.parWiresMet).toBe(true);
    });
  }

  it('Level 3 (Eye in the Sky): naive direct Branch->Walk fails on Hawk swoop', () => {
    const level = VERTICAL_SLICE_LEVELS[0];
    const naive = cloneBrain(level.initialBrain);
    naive.wires.push({
      id: 'w1',
      fromNode: 'in-branch',
      fromPort: 'out',
      toNode: 'out-walk',
      toPort: 'in',
      kind: 'scalar',
      weight: 1,
    });
    const res = validateLevel(level, naive);
    expect(res.allPassed).toBe(false);
    expect(res.caseResults[0].failureReason).toMatch(/hawk/i);
  });

  it('Level 9 (The Perfect Sip): wiring Cup->Pour without Decay overflows', () => {
    const level = VERTICAL_SLICE_LEVELS[1];
    const naive = cloneBrain(level.initialBrain);
    naive.wires.push({
      id: 'w1',
      fromNode: 'in-cup',
      fromPort: 'out',
      toNode: 'out-pour',
      toPort: 'in',
      kind: 'scalar',
      weight: 1,
    });
    const res = validateLevel(level, naive);
    expect(res.allPassed).toBe(false);
    expect(res.caseResults[0].failureReason).toMatch(/overflow/i);
  });

  it('Level 14 (Poisonous Mimics): 1 Smooth neuron without hidden layer fails even after Auto-Tune', () => {
    const level = VERTICAL_SLICE_LEVELS[2];
    const shallow = cloneBrain(level.initialBrain);
    shallow.nodes.push({
      id: 'n1',
      kind: 'neuron',
      mode: 'smooth',
      threshold: 0,
      x: 300,
      y: 150,
    });
    shallow.wires.push(
      { id: 'w1', fromNode: 'in-size', fromPort: 'out', toNode: 'n1', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
      { id: 'w2', fromNode: 'in-red', fromPort: 'out', toNode: 'n1', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
      { id: 'w3', fromNode: 'n1', fromPort: 'out', toNode: 'out-eat', toPort: 'in', kind: 'scalar', weight: 1 },
    );
    const trained = trainBrain(shallow, level.trainingSamples!, { seed: 42 });
    const res = validateLevel(level, trained.trainedBrain);
    expect(res.allPassed).toBe(false);
  });

  it('Level 20 (Match My Badge): forgetting Key Masking dilutes Lock output by 50% and fails', () => {
    const level = VERTICAL_SLICE_LEVELS[4];
    const unmasked = cloneBrain(level.initialBrain);
    unmasked.nodes.push({
      id: 'att',
      kind: 'antenna',
      sharpness: 2.0,
      x: 320,
      y: 158,
    });
    unmasked.wires.push(
      { id: 'wq', fromNode: 'in-color', fromPort: 'out', toNode: 'att', toPort: 'search', kind: 'bundle', weight: 1 },
      { id: 'wk', fromNode: 'in-color', fromPort: 'out', toNode: 'att', toPort: 'tag', kind: 'bundle', weight: 1 },
      { id: 'wv', fromNode: 'in-code', fromPort: 'out', toNode: 'att', toPort: 'carry', kind: 'scalar', weight: 1 },
      { id: 'wo', fromNode: 'att', fromPort: 'out', toNode: 'out-unlock', toPort: 'in', kind: 'scalar', weight: 1 },
    );
    const res = validateLevel(level, unmasked);
    expect(res.allPassed).toBe(false);
    // Lock bug at slot 3 has Red Key (code 3) + itself (code 0) => outputs ~1.5 instead of 3!
    const lastFrame = res.caseResults[0].frames[1];
    expect(lastFrame.colonyOutputs![3]).toBeCloseTo(1.5, 1);
  });
});
