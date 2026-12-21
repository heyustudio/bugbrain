import { describe, expect, it } from 'vitest';
import { trainBrain } from '../train';
import { BrainGraph, TrainingSample } from '../types';

const xorSamples: TrainingSample[] = [
  { inputs: { size: 0.1, color: 0.1 }, targets: { eat: 0 } },
  { inputs: { size: 0.2, color: 1.9 }, targets: { eat: 2 } },
  { inputs: { size: 1.8, color: 0.2 }, targets: { eat: 2 } },
  { inputs: { size: 1.9, color: 1.8 }, targets: { eat: 0 } },
  { inputs: { size: 0.3, color: 0.3 }, targets: { eat: 0 } },
  { inputs: { size: 0.1, color: 1.7 }, targets: { eat: 2 } },
  { inputs: { size: 1.9, color: 0.1 }, targets: { eat: 2 } },
  { inputs: { size: 1.7, color: 1.9 }, targets: { eat: 0 } },
];

describe('Auto-Tune Backprop Trainer (M1)', () => {
  it('cannot solve nonlinear XOR with only a single direct neuron (0 hidden)', () => {
    const linearXor: BrainGraph = {
      nodes: [
        { id: 'size', kind: 'input', sensorKey: 'size', x: 0, y: 0 },
        { id: 'color', kind: 'input', sensorKey: 'color', x: 0, y: 100 },
        { id: 'nOut', kind: 'neuron', mode: 'smooth', threshold: 0, x: 200, y: 50 },
        { id: 'eat', kind: 'output', outputKey: 'eat', x: 350, y: 50 },
      ],
      wires: [
        { id: 'w1', fromNode: 'size', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w2', fromNode: 'color', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w3', fromNode: 'nOut', fromPort: 'out', toNode: 'eat', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    const res = trainBrain(linearXor, xorSamples, { epochs: 160, seed: 7 });
    expect(res.finalAccuracy).toBeLessThanOrEqual(0.75);
  });

  it('converges reliably to 100% accuracy on noisy XOR with 2 Smooth hidden neurons', () => {
    const mlpXor: BrainGraph = {
      nodes: [
        { id: 'size', kind: 'input', sensorKey: 'size', x: 0, y: 0 },
        { id: 'color', kind: 'input', sensorKey: 'color', x: 0, y: 120 },
        { id: 'h1', kind: 'neuron', mode: 'smooth', threshold: 0, x: 160, y: 0 },
        { id: 'h2', kind: 'neuron', mode: 'smooth', threshold: 0, x: 160, y: 120 },
        { id: 'nOut', kind: 'neuron', mode: 'smooth', threshold: 0, x: 320, y: 60 },
        { id: 'eat', kind: 'output', outputKey: 'eat', x: 460, y: 60 },
      ],
      wires: [
        { id: 'w1', fromNode: 'size', fromPort: 'out', toNode: 'h1', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w2', fromNode: 'color', fromPort: 'out', toNode: 'h1', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w3', fromNode: 'size', fromPort: 'out', toNode: 'h2', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w4', fromNode: 'color', fromPort: 'out', toNode: 'h2', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w5', fromNode: 'h1', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w6', fromNode: 'h2', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w7', fromNode: 'nOut', fromPort: 'out', toNode: 'eat', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    const res = trainBrain(mlpXor, xorSamples, { epochs: 200, seed: 42 });
    expect(res.finalAccuracy).toBe(1);
    expect(res.finalLoss).toBeLessThan(0.05);
    expect(res.snapshots.length).toBeGreaterThan(10);
  });

  it('warns if trainable wires feed into a non-differentiable Step (Threshold) neuron', () => {
    const stepBrain: BrainGraph = {
      nodes: [
        { id: 'size', kind: 'input', sensorKey: 'size', x: 0, y: 0 },
        { id: 'nOut', kind: 'neuron', mode: 'threshold', threshold: 1, x: 200, y: 0 },
        { id: 'eat', kind: 'output', outputKey: 'eat', x: 350, y: 0 },
      ],
      wires: [
        { id: 'w1', fromNode: 'size', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w2', fromNode: 'nOut', fromPort: 'out', toNode: 'eat', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    const res = trainBrain(stepBrain, xorSamples, { epochs: 40 });
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings[0]).toMatch(/Smooth/i);
  });
});
