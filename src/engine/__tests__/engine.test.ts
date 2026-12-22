import { describe, expect, it } from 'vitest';
import {
  classifyGraphTopology,
  createBrainState,
  portKey,
  stepBrain,
} from '../brain';
import { BrainGraph } from '../types';

function runSequence(brain: BrainGraph, seq: Record<string, number>[]) {
  let state = createBrainState(brain);
  const traces = [];
  for (const inp of seq) {
    const res = stepBrain(brain, state, inp);
    state = res.nextState;
    traces.push(res.trace);
  }
  return traces;
}

describe('Neural Engine — Core Primitives', () => {
  it('evaluates discrete weights and stepped neuron thresholds', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 'in_br', kind: 'input', key: 'branchAhead', x: 80, y: 120, fixed: true },
        { id: 'n1', kind: 'neuron', threshold: 2, x: 260, y: 120 },
        { id: 'out_w', kind: 'output', key: 'walk', x: 440, y: 120, fixed: true },
      ],
      wires: [
        { id: 'w1', fromNode: 'in_br', fromPort: 'out', toNode: 'n1', toPort: 'in', weight: 1 },
        { id: 'w2', fromNode: 'n1', fromPort: 'out', toNode: 'out_w', toPort: 'in', weight: 1 },
      ],
    };

    const traces = runSequence(brain, [
      { branchAhead: 0 },
      { branchAhead: 1 },
      { branchAhead: 2 },
    ]);

    expect(traces.map((t) => t.outputs.walk)).toEqual([0, 0, 1]);
  });

  it('supports negative inhibitory weights overriding positive excitation', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 'in_br', kind: 'input', key: 'branchAhead', x: 80, y: 80, fixed: true },
        { id: 'in_sh', kind: 'input', key: 'skyShadow', x: 80, y: 180, fixed: true },
        { id: 'out_w', kind: 'output', key: 'walk', x: 420, y: 130, fixed: true },
      ],
      wires: [
        { id: 'w1', fromNode: 'in_br', fromPort: 'out', toNode: 'out_w', toPort: 'in', weight: 1 },
        { id: 'w2', fromNode: 'in_sh', fromPort: 'out', toNode: 'out_w', toPort: 'in', weight: -2 },
      ],
    };

    const traces = runSequence(brain, [
      { branchAhead: 2, skyShadow: 0 },
      { branchAhead: 2, skyShadow: 1 },
      { branchAhead: 2, skyShadow: 0 },
      { branchAhead: 0, skyShadow: 0 },
    ]);

    expect(traces.map((t) => t.outputs.walk)).toEqual([1, 0, 1, 0]);
  });

  it('builds a NOT gate from Bias + negative weight', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 'in_s', kind: 'input', key: 'bump', x: 80, y: 180, fixed: true },
        { id: 'b1', kind: 'bias', biasValue: 1, x: 180, y: 80 },
        { id: 'out_w', kind: 'output', key: 'walk', x: 420, y: 130, fixed: true },
      ],
      wires: [
        { id: 'w1', fromNode: 'b1', fromPort: 'out', toNode: 'out_w', toPort: 'in', weight: 1 },
        { id: 'w2', fromNode: 'in_s', fromPort: 'out', toNode: 'out_w', toPort: 'in', weight: -1 },
      ],
    };

    const traces = runSequence(brain, [{ bump: 0 }, { bump: 1 }, { bump: 0 }]);
    expect(traces.map((t) => t.outputs.walk)).toEqual([1, 0, 1]);
  });

  it('implements synapse Decay (fires on change, fades after D ticks, re-triggers on change)', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 'in_s', kind: 'input', key: 'sig', x: 80, y: 120, fixed: true },
        { id: 'out_o', kind: 'output', key: 'out', x: 400, y: 120, fixed: true },
      ],
      wires: [
        {
          id: 'w1',
          fromNode: 'in_s',
          fromPort: 'out',
          toNode: 'out_o',
          toPort: 'in',
          weight: 1,
          decayTicks: 2,
        },
      ],
    };

    const traces = runSequence(brain, [
      { sig: 0 }, // unchanged (0) -> 0
      { sig: 1 }, // change! tick 1 of 2 -> 1
      { sig: 1 }, // constant, tick 2 of 2 -> 1
      { sig: 1 }, // constant, decayed -> 0
      { sig: 1 }, // constant, still decayed -> 0
      { sig: 0 }, // change to 0 -> 0
      { sig: 1 }, // change back to 1! tick 1 of 2 -> 1
    ]);

    expect(traces.map((t) => t.outputs.out)).toEqual([0, 1, 1, 0, 0, 0, 1]);
    expect(traces[3].wireTraces.w1.decayed).toBe(true);
  });

  it('holds 1-bit memory with a self-loop feedback neuron and supports reset', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 'in_set', kind: 'input', key: 'berry', x: 80, y: 80, fixed: true },
        { id: 'in_rst', kind: 'input', key: 'reset', x: 80, y: 180, fixed: true },
        { id: 'm', kind: 'neuron', threshold: 1, x: 260, y: 130 },
        { id: 'out_o', kind: 'output', key: 'mem', x: 440, y: 130, fixed: true },
      ],
      wires: [
        { id: 'w_set', fromNode: 'in_set', fromPort: 'out', toNode: 'm', toPort: 'in', weight: 1 },
        { id: 'w_rst', fromNode: 'in_rst', fromPort: 'out', toNode: 'm', toPort: 'in', weight: -2 },
        { id: 'w_loop', fromNode: 'm', fromPort: 'out', toNode: 'm', toPort: 'in', weight: 1 },
        { id: 'w_out', fromNode: 'm', fromPort: 'out', toNode: 'out_o', toPort: 'in', weight: 1 },
      ],
    };

    const { backEdgeIds } = classifyGraphTopology(brain);
    expect(backEdgeIds.has('w_loop')).toBe(true);

    const traces = runSequence(brain, [
      { berry: 0, reset: 0 },
      { berry: 1, reset: 0 }, // latches ON!
      { berry: 0, reset: 0 }, // remembers!
      { berry: 0, reset: 0 }, // still remembers!
      { berry: 0, reset: 1 }, // clears!
      { berry: 0, reset: 0 }, // stays cleared!
    ]);

    expect(traces.map((t) => t.outputs.mem)).toEqual([0, 1, 1, 1, 0, 0]);
  });

  it('oscillates cleanly with a hand-wired 2-neuron Leech Heart decay circuit', () => {
    // Classic Bug Brain 2-neuron oscillator with cross-inhibiting decay synapses
    // Kickoff pulse on tick 0 breaks symmetry cleanly (or topological order N1->N2 naturally breaks symmetry!)
    const brain: BrainGraph = {
      nodes: [
        { id: 'b', kind: 'bias', biasValue: 1, x: 80, y: 130 },
        { id: 'n1', kind: 'neuron', threshold: 1, x: 240, y: 80 },
        { id: 'n2', kind: 'neuron', threshold: 1, x: 240, y: 180 },
        { id: 'oa', kind: 'output', key: 'a', x: 420, y: 80, fixed: true },
        { id: 'ob', kind: 'output', key: 'b', x: 420, y: 180, fixed: true },
      ],
      wires: [
        { id: 'wb1', fromNode: 'b', fromPort: 'out', toNode: 'n1', toPort: 'in', weight: 1 },
        { id: 'wb2', fromNode: 'b', fromPort: 'out', toNode: 'n2', toPort: 'in', weight: 1 },
        { id: 'w12', fromNode: 'n1', fromPort: 'out', toNode: 'n2', toPort: 'in', weight: -2, decayTicks: 2 },
        { id: 'w21', fromNode: 'n2', fromPort: 'out', toNode: 'n1', toPort: 'in', weight: -2, decayTicks: 2 },
        { id: 'wo1', fromNode: 'n1', fromPort: 'out', toNode: 'oa', toPort: 'in', weight: 1 },
        { id: 'wo2', fromNode: 'n2', fromPort: 'out', toNode: 'ob', toPort: 'in', weight: 1 },
      ],
    };

    const traces = runSequence(brain, Array.from({ length: 10 }, () => ({})));
    const seqA = traces.map((t) => t.outputs.a);
    const seqB = traces.map((t) => t.outputs.b);
    // Topological back-edge breaks symmetry automatically, producing a steady 5-tick alternating rhythm
    expect(seqA).toEqual([1, 1, 1, 0, 0, 1, 1, 1, 0, 0]);
    expect(seqB).toEqual([0, 0, 1, 1, 1, 0, 0, 1, 1, 1]);
    // Both neurons alternate between ON and OFF states and are never both OFF
    for (let i = 0; i < traces.length; i++) {
      expect(seqA[i] + seqB[i]).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('Neural Engine — Earned Abstraction Chips', () => {
  it('evaluates Latch chip (Set, Hold, Reset dominance)', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 's', kind: 'input', key: 'set', x: 80, y: 80, fixed: true },
        { id: 'r', kind: 'input', key: 'rst', x: 80, y: 180, fixed: true },
        { id: 'l1', kind: 'latch', x: 260, y: 130 },
        { id: 'o', kind: 'output', key: 'mem', x: 440, y: 130, fixed: true },
      ],
      wires: [
        { id: 'w1', fromNode: 's', fromPort: 'out', toNode: 'l1', toPort: 'set', weight: 1 },
        { id: 'w2', fromNode: 'r', fromPort: 'out', toNode: 'l1', toPort: 'reset', weight: 1 },
        { id: 'w3', fromNode: 'l1', fromPort: 'out', toNode: 'o', toPort: 'in', weight: 1 },
      ],
    };

    const traces = runSequence(brain, [
      { set: 0, rst: 0 },
      { set: 1, rst: 0 },
      { set: 0, rst: 0 },
      { set: 1, rst: 1 }, // reset dominates
      { set: 0, rst: 0 },
    ]);

    expect(traces.map((t) => t.outputs.mem)).toEqual([0, 1, 1, 0, 0]);
  });

  it('evaluates Pacemaker chip with free-running & gated enable modes', () => {
    const brain: BrainGraph = {
      nodes: [
        { id: 'en', kind: 'input', key: 'go', x: 80, y: 120, fixed: true },
        { id: 'pm', kind: 'pacemaker', period: 2, x: 260, y: 120 },
        { id: 'oa', kind: 'output', key: 'a', x: 440, y: 80, fixed: true },
        { id: 'ob', kind: 'output', key: 'b', x: 440, y: 160, fixed: true },
      ],
      wires: [
        { id: 'w0', fromNode: 'en', fromPort: 'out', toNode: 'pm', toPort: 'enable', weight: 1 },
        { id: 'w1', fromNode: 'pm', fromPort: 'beatA', toNode: 'oa', toPort: 'in', weight: 1 },
        { id: 'w2', fromNode: 'pm', fromPort: 'beatB', toNode: 'ob', toPort: 'in', weight: 1 },
      ],
    };

    const traces = runSequence(brain, [
      { go: 0 },
      { go: 1 },
      { go: 1 },
      { go: 1 },
      { go: 1 },
      { go: 0 },
    ]);

    expect(traces.map((t) => t.outputs.a)).toEqual([0, 1, 1, 0, 0, 0]);
    expect(traces.map((t) => t.outputs.b)).toEqual([0, 0, 0, 1, 1, 0]);
  });

  it('evaluates Inch Motor and Ant Walk chips deterministically', () => {
    const inchBrain: BrainGraph = {
      nodes: [
        { id: 'f', kind: 'input', key: 'fwd', x: 80, y: 100, fixed: true },
        { id: 'l', kind: 'input', key: 'left', x: 80, y: 180, fixed: true },
        { id: 'im', kind: 'inch_motor', x: 260, y: 140 },
      ],
      wires: [
        { id: 'w1', fromNode: 'f', fromPort: 'out', toNode: 'im', toPort: 'fwd', weight: 1 },
        { id: 'w2', fromNode: 'l', fromPort: 'out', toNode: 'im', toPort: 'left', weight: 1 },
      ],
    };

    const inchTraces = runSequence(inchBrain, [
      { fwd: 1, left: 0 },
      { fwd: 1, left: 1 },
      { fwd: 1, left: 1 },
    ]);
    expect(inchTraces.map((t) => t.portValues[portKey('im', 'arch')])).toEqual([1, 1, 0]);
    expect(inchTraces.map((t) => t.portValues[portKey('im', 'grabF')])).toEqual([0, 0, 1]);
    expect(inchTraces.map((t) => t.portValues[portKey('im', 'bendL')])).toEqual([0, 1, 1]);

    const antBrain: BrainGraph = {
      nodes: [
        { id: 'w', kind: 'input', key: 'walk', x: 80, y: 120, fixed: true },
        { id: 'aw', kind: 'ant_walk', x: 260, y: 120 },
      ],
      wires: [
        { id: 'w1', fromNode: 'w', fromPort: 'out', toNode: 'aw', toPort: 'walk', weight: 1 },
      ],
    };

    const antTraces = runSequence(antBrain, [
      { walk: 1 },
      { walk: 1 },
      { walk: 1 },
      { walk: 1 },
    ]);
    expect(antTraces.map((t) => t.portValues[portKey('aw', 'tripodALift')])).toEqual([1, 1, 0, 0]);
    expect(antTraces.map((t) => t.portValues[portKey('aw', 'tripodBLift')])).toEqual([0, 0, 1, 1]);
  });
});
