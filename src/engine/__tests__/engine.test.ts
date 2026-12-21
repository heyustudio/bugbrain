import { describe, expect, it } from 'vitest';
import { runAutoregressiveLoop, VocabToken } from '../autoregressive';
import { createInitialRuntime, evaluateColony, stepSingleBug } from '../brain';
import { BrainGraph, Vec3, toScalar, toVec3 } from '../types';

describe('Unified Brain Engine (M1)', () => {
  it('computes 2-layer XOR with integer weights and thresholds', () => {
    const xorBrain: BrainGraph = {
      nodes: [
        { id: 'inA', kind: 'input', sensorKey: 'a', x: 0, y: 0 },
        { id: 'inB', kind: 'input', sensorKey: 'b', x: 0, y: 100 },
        { id: 'nAnd', kind: 'neuron', mode: 'threshold', threshold: 3, x: 150, y: 50 },
        { id: 'nOut', kind: 'neuron', mode: 'threshold', threshold: 2, x: 300, y: 50 },
        { id: 'out', kind: 'output', outputKey: 'y', x: 450, y: 50 },
      ],
      wires: [
        { id: 'w1', fromNode: 'inA', fromPort: 'out', toNode: 'nAnd', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w2', fromNode: 'inB', fromPort: 'out', toNode: 'nAnd', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w3', fromNode: 'inA', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w4', fromNode: 'inB', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w5', fromNode: 'nAnd', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'w6', fromNode: 'nOut', fromPort: 'out', toNode: 'out', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    const cases = [
      { a: 0, b: 0, want: 0 },
      { a: 2, b: 0, want: 2 },
      { a: 0, b: 2, want: 2 },
      { a: 2, b: 2, want: 0 },
    ];

    for (const c of cases) {
      const { trace } = stepSingleBug(xorBrain, createInitialRuntime(), { a: c.a, b: c.b });
      expect(toScalar(trace.outputs.y)).toBe(c.want);
    }
  });

  it('implements a Set/Reset Memory Latch via neuron feedback loop', () => {
    const latch: BrainGraph = {
      nodes: [
        { id: 'set', kind: 'input', sensorKey: 'set', x: 0, y: 0 },
        { id: 'rst', kind: 'input', sensorKey: 'rst', x: 0, y: 100 },
        { id: 'mem', kind: 'neuron', mode: 'threshold', threshold: 2, x: 180, y: 50 },
        { id: 'out', kind: 'output', outputKey: 'q', x: 340, y: 50 },
      ],
      wires: [
        { id: 'wSet', fromNode: 'set', fromPort: 'out', toNode: 'mem', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'wSelf', fromNode: 'mem', fromPort: 'out', toNode: 'mem', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'wRst', fromNode: 'rst', fromPort: 'out', toNode: 'mem', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'wOut', fromNode: 'mem', fromPort: 'out', toNode: 'out', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    const timeline = [
      { set: 0, rst: 0, want: 0 },
      { set: 2, rst: 0, want: 2 }, // latches ON
      { set: 0, rst: 0, want: 2 }, // stays ON!
      { set: 0, rst: 0, want: 2 }, // still ON!
      { set: 0, rst: 2, want: 0 }, // reset OFF
      { set: 0, rst: 0, want: 0 }, // stays OFF!
    ];

    let rt = createInitialRuntime();
    for (const step of timeline) {
      const res = stepSingleBug(latch, rt, { set: step.set, rst: step.rst });
      rt = res.nextRuntime;
      expect(toScalar(res.trace.outputs.q)).toBe(step.want);
    }
  });

  it('decays a constant wire signal after exact decayTicks and resets on change', () => {
    const pourBrain: BrainGraph = {
      nodes: [
        { id: 'cup', kind: 'input', sensorKey: 'cup', x: 0, y: 50 },
        { id: 'pour', kind: 'output', outputKey: 'pour', x: 300, y: 50 },
      ],
      wires: [
        { id: 'w1', fromNode: 'cup', fromPort: 'out', toNode: 'pour', toPort: 'in', kind: 'scalar', weight: 1, decayTicks: 2 },
      ],
    };

    const inputs = [0, 2, 2, 2, 2, 0, 2, 2, 2];
    const outputs: number[] = [];
    let rt = createInitialRuntime();
    for (const cup of inputs) {
      const res = stepSingleBug(pourBrain, rt, { cup });
      rt = res.nextRuntime;
      outputs.push(toScalar(res.trace.outputs.pour));
    }

    // Tick 0: 0
    // Tick 1 (0->2): 2.0 (age 0)
    // Tick 2 (2->2): 1.0 (age 1)
    // Tick 3 (2->2): 0.0 (age 2, decayed!)
    // Tick 4 (2->2): 0.0
    // Tick 5 (2->0): 0.0 (reset on change)
    // Tick 6 (0->2): 2.0 (fresh pour!)
    // Tick 7 (2->2): 1.0
    // Tick 8 (2->2): 0.0
    expect(outputs).toEqual([0, 2, 1, 0, 0, 0, 2, 1, 0]);
  });

  it('produces rhythmic oscillation in a Leech Heart mutual-inhibition circuit', () => {
    const heart: BrainGraph = {
      nodes: [
        { id: 'b', kind: 'bias', biasValue: 2, x: 0, y: 50 },
        { id: 'nL', kind: 'neuron', mode: 'threshold', threshold: 2, x: 150, y: 0 },
        { id: 'nR', kind: 'neuron', mode: 'threshold', threshold: 2, x: 150, y: 100 },
        { id: 'oL', kind: 'output', outputKey: 'left', x: 300, y: 0 },
        { id: 'oR', kind: 'output', outputKey: 'right', x: 300, y: 100 },
      ],
      wires: [
        { id: 'wbL', fromNode: 'b', fromPort: 'out', toNode: 'nL', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'wbR', fromNode: 'b', fromPort: 'out', toNode: 'nR', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'wLR', fromNode: 'nL', fromPort: 'out', toNode: 'nR', toPort: 'in', kind: 'scalar', weight: -2, decayTicks: 2 },
        { id: 'wRL', fromNode: 'nR', fromPort: 'out', toNode: 'nL', toPort: 'in', kind: 'scalar', weight: -2, decayTicks: 2 },
        { id: 'woL', fromNode: 'nL', fromPort: 'out', toNode: 'oL', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'woR', fromNode: 'nR', fromPort: 'out', toNode: 'oR', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    let rt = createInitialRuntime();
    const history: [number, number][] = [];
    for (let t = 0; t < 12; t++) {
      const res = stepSingleBug(heart, rt, {});
      rt = res.nextRuntime;
      history.push([toScalar(res.trace.outputs.left), toScalar(res.trace.outputs.right)]);
    }

    // Both pumps should alternate ON and OFF across the 12 ticks (never permanently stuck!)
    const leftOnes = history.filter(([l]) => l > 0).length;
    const rightOnes = history.filter(([, r]) => r > 0).length;
    const alternatingTicks = history.filter(([l, r]) => (l > 0) !== (r > 0)).length;
    expect(leftOnes).toBeGreaterThanOrEqual(4);
    expect(rightOnes).toBeGreaterThanOrEqual(4);
    expect(alternatingTicks).toBeGreaterThanOrEqual(8);
  });

  it('routes 1-wire Q/K/V Attention to whichever bug wears the Crown (Call the VIP)', () => {
    const vipBrain: BrainGraph = {
      nodes: [
        { id: 'crown', kind: 'input', sensorKey: 'crown', x: 0, y: 0 },
        { id: 'berries', kind: 'input', sensorKey: 'berries', x: 0, y: 100 },
        { id: 'bias', kind: 'bias', biasValue: 2, x: 0, y: 200 },
        { id: 'att', kind: 'antenna', sharpness: 2.0, x: 200, y: 100 },
        { id: 'out', kind: 'output', outputKey: 'report', x: 400, y: 100 },
      ],
      wires: [
        { id: 'wq', fromNode: 'bias', fromPort: 'out', toNode: 'att', toPort: 'search', kind: 'scalar', weight: 1 },
        { id: 'wk', fromNode: 'crown', fromPort: 'out', toNode: 'att', toPort: 'tag', kind: 'scalar', weight: 1 },
        { id: 'wv', fromNode: 'berries', fromPort: 'out', toNode: 'att', toPort: 'carry', kind: 'scalar', weight: 1 },
        { id: 'wo', fromNode: 'att', fromPort: 'out', toNode: 'out', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    };

    const slots = [
      { crown: 0, berries: 1 },
      { crown: 0, berries: 2 },
      { crown: 2, berries: 4 }, // VIP is at index 2 with 4 berries!
      { crown: 0, berries: 1 },
      { crown: 0, berries: 3 },
    ];

    const res = evaluateColony(vipBrain, slots);
    for (let i = 0; i < slots.length; i++) {
      expect(toScalar(res.slotOutputs[i].report)).toBeCloseTo(4, 2);
      expect(res.attention.att.weights[i][2]).toBeGreaterThan(0.99);
    }
  });

  it('supports Causal Masking + 45-degree integer Slot Dial Previous-Token Head + Autoregressive Induction', () => {
    // 45-degree Slot Dial positional encoding: [cos(k*45°), sin(k*45°), 0]
    // Using integer matrix [[1, 1], [-1, 1]] rotates query by -45°, uniquely matching slot k-1!
    const prevTokenBrain: BrainGraph = {
      nodes: [
        { id: 'pos', kind: 'input', sensorKey: 'pos', signalKind: 'bundle', x: 0, y: 0 },
        { id: 'tok', kind: 'input', sensorKey: 'tok', signalKind: 'bundle', x: 0, y: 120 },
        { id: 'sp', kind: 'split', x: 100, y: 0 },
        { id: 'qx', kind: 'neuron', mode: 'linear', threshold: 0, x: 200, y: -30 },
        { id: 'qy', kind: 'neuron', mode: 'linear', threshold: 0, x: 200, y: 30 },
        { id: 'mg', kind: 'merge', x: 300, y: 0 },
        { id: 'att', kind: 'antenna', sharpness: 8.0, x: 420, y: 60 },
        { id: 'out', kind: 'output', outputKey: 'prevTok', signalKind: 'bundle', x: 560, y: 60 },
      ],
      wires: [
        { id: 'wPos', fromNode: 'pos', fromPort: 'out', toNode: 'sp', toPort: 'in', kind: 'bundle', weight: 1 },
        // qx = x + y
        { id: 'w1', fromNode: 'sp', fromPort: 'c0', toNode: 'qx', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w2', fromNode: 'sp', fromPort: 'c1', toNode: 'qx', toPort: 'in', kind: 'scalar', weight: 1 },
        // qy = -x + y
        { id: 'w3', fromNode: 'sp', fromPort: 'c0', toNode: 'qy', toPort: 'in', kind: 'scalar', weight: -1 },
        { id: 'w4', fromNode: 'sp', fromPort: 'c1', toNode: 'qy', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w5', fromNode: 'qx', fromPort: 'out', toNode: 'mg', toPort: 'c0', kind: 'scalar', weight: 1 },
        { id: 'w6', fromNode: 'qy', fromPort: 'out', toNode: 'mg', toPort: 'c1', kind: 'scalar', weight: 1 },
        { id: 'wq', fromNode: 'mg', fromPort: 'out', toNode: 'att', toPort: 'search', kind: 'bundle', weight: 1 },
        { id: 'wk', fromNode: 'pos', fromPort: 'out', toNode: 'att', toPort: 'tag', kind: 'bundle', weight: 1 },
        { id: 'wv', fromNode: 'tok', fromPort: 'out', toNode: 'att', toPort: 'carry', kind: 'bundle', weight: 1 },
        { id: 'wo', fromNode: 'att', fromPort: 'out', toNode: 'out', toPort: 'in', kind: 'bundle', weight: 1 },
      ],
    };

    const bos: VocabToken = { id: 'BOS', label: '🌱', embedding: [0, 0, 0] };
    const vocab: VocabToken[] = [
      { id: 'A', label: '🍎', embedding: [2, 0, 0] },
      { id: 'B', label: '🔔', embedding: [0, 2, 0] },
      { id: 'C', label: '🌿', embedding: [0, 0, 2] },
    ];

    const slotDial = (k: number): Vec3 => [
      Math.cos((k * Math.PI) / 4),
      Math.sin((k * Math.PI) / 4),
      0,
    ];

    // Check causal previous-token head on [BOS, A, B, C, A]
    const prompt = [bos, vocab[0], vocab[1], vocab[2], vocab[0]];
    const inputs = prompt.map((t, k) => ({ pos: slotDial(k), tok: t.embedding }));
    const res = evaluateColony(prevTokenBrain, inputs, { causalMask: true });

    // Slot 0 can only attend to itself (causal!)
    expect(res.attention.att.weights[0][0]).toBeCloseTo(1, 5);
    expect(res.attention.att.weights[0][1]).toBe(0);
    // Slots 1, 2, 3, 4 strongly attend to slot k-1!
    expect(res.attention.att.weights[1][0]).toBeGreaterThan(0.92);
    expect(res.attention.att.weights[2][1]).toBeGreaterThan(0.92);
    expect(res.attention.att.weights[3][2]).toBeGreaterThan(0.92);
    expect(res.attention.att.weights[4][3]).toBeGreaterThan(0.92);
    expect(toVec3(res.slotOutputs[3].prevTok)[1]).toBeGreaterThan(1.85);

    // Now test a 2-layer Induction Head inside the Autoregressive Loop!
    // Layer 1 computes prevTok for each slot; Layer 2 matches current `tok` (Q) against `prevTok` (K) and copies `tok` (V)!
    const inductionBrain: BrainGraph = {
      nodes: [
        ...prevTokenBrain.nodes.filter((n) => n.id !== 'out'),
        { id: 'att2', kind: 'antenna', sharpness: 4.0, x: 560, y: 120 },
        { id: 'outNext', kind: 'output', outputKey: 'nextTok', signalKind: 'bundle', x: 700, y: 120 },
      ],
      wires: [
        ...prevTokenBrain.wires.filter((w) => w.id !== 'wo'),
        { id: 'wq2', fromNode: 'tok', fromPort: 'out', toNode: 'att2', toPort: 'search', kind: 'bundle', weight: 1 },
        { id: 'wk2', fromNode: 'att', fromPort: 'out', toNode: 'att2', toPort: 'tag', kind: 'bundle', weight: 1 },
        { id: 'wv2', fromNode: 'tok', fromPort: 'out', toNode: 'att2', toPort: 'carry', kind: 'bundle', weight: 1 },
        { id: 'wo2', fromNode: 'att2', fromPort: 'out', toNode: 'outNext', toPort: 'in', kind: 'bundle', weight: 1 },
      ],
    };

    // Prompt: [BOS, A, B, C, A] -> Induction should autoregressively generate B, C, A!
    const ar = runAutoregressiveLoop(inductionBrain, prompt, {
      steps: 3,
      vocab,
      outputKey: 'nextTok',
      temperature: 0,
      buildSlotInputs: (tok, idx) => ({ pos: slotDial(idx), tok: tok.embedding }),
    });

    expect(ar.generatedTokens.map((t) => t.id)).toEqual(['BOS', 'A', 'B', 'C', 'A', 'B', 'C', 'A']);
  });
});
