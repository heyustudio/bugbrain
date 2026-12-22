import { BrainGraph, BrainNode, BrainWire } from './types';

export interface WireDecayState {
  prevInput: number;
  remainingTicks: number;
}

export interface PacemakerState {
  phase: 0 | 1;
  ticksInPhase: number;
}

export interface BrainRuntimeState {
  tick: number;
  /** Previous tick outputs keyed by `${nodeId}:${portName}` */
  prevPortOutputs: Record<string, number>;
  /** Per-wire decay state keyed by wire.id */
  wireDecay: Record<string, WireDecayState>;
  /** Per-latch stored bit (0 | 1) keyed by node.id */
  latchState: Record<string, 0 | 1>;
  /** Per-pacemaker / motor phase state keyed by node.id */
  oscillatorState: Record<string, PacemakerState>;
}

export interface WireTrace {
  wireId: string;
  rawSource: number;
  effectiveWeight: number;
  contribution: number;
  decayed: boolean;
  isBackEdge: boolean;
  active: boolean;
}

export interface TickTrace {
  tick: number;
  /** Primary scalar output per node (for single-output nodes & HUD badges) */
  nodeValues: Record<string, number>;
  /** Port-level outputs keyed by `${nodeId}:${portName}` */
  portValues: Record<string, number>;
  /** Port-level weighted input sums keyed by `${nodeId}:${portName}` */
  portSums: Record<string, number>;
  wireTraces: Record<string, WireTrace>;
  /** Binary actuator firing state (0 | 1) keyed by output node `key` */
  outputs: Record<string, number>;
  /** Raw weighted input sums keyed by output node `key` */
  outputSums: Record<string, number>;
}

export function portKey(nodeId: string, portName: string): string {
  return `${nodeId}:${portName}`;
}

export function createBrainState(brain: BrainGraph): BrainRuntimeState {
  const prevPortOutputs: Record<string, number> = {};
  const wireDecay: Record<string, WireDecayState> = {};
  const latchState: Record<string, 0 | 1> = {};
  const oscillatorState: Record<string, PacemakerState> = {};

  for (const n of brain.nodes) {
    if (n.kind === 'latch') {
      latchState[n.id] = 0;
    } else if (n.kind === 'pacemaker' || n.kind === 'inch_motor' || n.kind === 'ant_walk') {
      oscillatorState[n.id] = { phase: 0, ticksInPhase: 0 };
    }
  }

  for (const w of brain.wires) {
    wireDecay[w.id] = { prevInput: 0, remainingTicks: 0 };
  }

  return {
    tick: 0,
    prevPortOutputs,
    wireDecay,
    latchState,
    oscillatorState,
  };
}

/**
 * Computes a deterministic evaluation order respecting visual left-to-right flow,
 * and marks any self-loop or feedback cycle edge as a back-edge (1-tick propagation delay).
 */
export function classifyGraphTopology(brain: BrainGraph): {
  order: BrainNode[];
  backEdgeIds: Set<string>;
} {
  // Deterministic visual ordering: inputs & bias first, then left-to-right by x, y, id; outputs last.
  const kindRank = (k: BrainNode['kind']): number => {
    if (k === 'input' || k === 'bias') return 0;
    if (k === 'output') return 2;
    return 1;
  };

  const sortedNodes = [...brain.nodes].sort((a, b) => {
    const rk = kindRank(a.kind) - kindRank(b.kind);
    if (rk !== 0) return rk;
    if (a.x !== b.x) return a.x - b.x;
    if (a.y !== b.y) return a.y - b.y;
    return a.id.localeCompare(b.id);
  });

  const nodeById = new Map<string, BrainNode>();
  for (const n of sortedNodes) nodeById.set(n.id, n);

  const outgoing = new Map<string, BrainWire[]>();
  for (const n of sortedNodes) outgoing.set(n.id, []);
  for (const w of brain.wires) {
    if (nodeById.has(w.fromNode) && nodeById.has(w.toNode)) {
      outgoing.get(w.fromNode)!.push(w);
    }
  }

  // Standard 3-color DFS to detect back-edges deterministically, then reverse post-order for DAG order
  const color = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  for (const n of sortedNodes) color.set(n.id, 0);

  const backEdgeIds = new Set<string>();
  const postOrder: BrainNode[] = [];

  const visit = (nodeId: string) => {
    color.set(nodeId, 1);
    const wires = outgoing.get(nodeId) ?? [];
    for (const w of wires) {
      if (w.fromNode === w.toNode) {
        backEdgeIds.add(w.id);
        continue;
      }
      const c = color.get(w.toNode) ?? 0;
      if (c === 1) {
        backEdgeIds.add(w.id);
      } else if (c === 0) {
        visit(w.toNode);
      }
    }
    color.set(nodeId, 2);
    postOrder.push(nodeById.get(nodeId)!);
  };

  for (const n of sortedNodes) {
    if (color.get(n.id) === 0) {
      visit(n.id);
    }
  }

  const order = postOrder.reverse();
  return { order, backEdgeIds };
}

function advanceOscillator(
  prev: PacemakerState,
  enabled: boolean,
  period: number,
): { next: PacemakerState; phase: 0 | 1 } {
  if (!enabled) {
    return { next: { phase: 0, ticksInPhase: 0 }, phase: 0 };
  }
  const activePhase = prev.phase;
  const nextTicks = prev.ticksInPhase + 1;
  if (nextTicks >= period) {
    return {
      next: { phase: activePhase === 0 ? 1 : 0, ticksInPhase: 0 },
      phase: activePhase,
    };
  }
  return {
    next: { phase: activePhase, ticksInPhase: nextTicks },
    phase: activePhase,
  };
}

/**
 * Steps the neural circuit forward by exactly 1 deterministic tick.
 */
export function stepBrain(
  brain: BrainGraph,
  state: BrainRuntimeState,
  inputs: Record<string, number>,
): { nextState: BrainRuntimeState; trace: TickTrace } {
  const { order, backEdgeIds } = classifyGraphTopology(brain);

  const incomingByNode = new Map<string, BrainWire[]>();
  for (const n of brain.nodes) incomingByNode.set(n.id, []);
  for (const w of brain.wires) {
    if (incomingByNode.has(w.toNode)) {
      incomingByNode.get(w.toNode)!.push(w);
    }
  }

  const curPortValues: Record<string, number> = {};
  const portSums: Record<string, number> = {};
  const nodeValues: Record<string, number> = {};
  const wireTraces: Record<string, WireTrace> = {};
  const outputs: Record<string, number> = {};
  const outputSums: Record<string, number> = {};

  const nextWireDecay: Record<string, WireDecayState> = { ...state.wireDecay };
  const nextLatchState: Record<string, 0 | 1> = { ...state.latchState };
  const nextOscState: Record<string, PacemakerState> = { ...state.oscillatorState };

  const evalIncomingPort = (nodeId: string, inPort: string): { sum: number; connected: boolean } => {
    const wires = (incomingByNode.get(nodeId) ?? []).filter((w) => w.toPort === inPort);
    let sum = 0;
    for (const w of wires) {
      const isBack = backEdgeIds.has(w.id);
      const srcKey = portKey(w.fromNode, w.fromPort);
      const rawSource = isBack
        ? (state.prevPortOutputs[srcKey] ?? 0)
        : (curPortValues[srcKey] ?? state.prevPortOutputs[srcKey] ?? 0);

      const decayLimit = w.decayTicks ?? 0;
      let effectiveWeight: number = w.weight;
      let decayed = false;

      if (decayLimit > 0) {
        const prevDecay = state.wireDecay[w.id] ?? { prevInput: 0, remainingTicks: 0 };
        const changed = rawSource !== prevDecay.prevInput;
        let remaining = changed ? decayLimit : prevDecay.remainingTicks;

        if (remaining > 0) {
          effectiveWeight = w.weight;
          remaining = remaining - 1;
        } else {
          effectiveWeight = 0;
          decayed = rawSource !== 0;
        }
        nextWireDecay[w.id] = { prevInput: rawSource, remainingTicks: remaining };
      }

      const contribution = rawSource * effectiveWeight;
      sum += contribution;

      wireTraces[w.id] = {
        wireId: w.id,
        rawSource,
        effectiveWeight,
        contribution,
        decayed,
        isBackEdge: isBack,
        active: Math.abs(contribution) > 0,
      };
    }
    portSums[portKey(nodeId, inPort)] = sum;
    return { sum, connected: wires.length > 0 };
  };

  for (const node of order) {
    switch (node.kind) {
      case 'input': {
        const val = node.key ? (inputs[node.key] ?? 0) : 0;
        curPortValues[portKey(node.id, 'out')] = val;
        nodeValues[node.id] = val;
        break;
      }

      case 'bias': {
        const val = node.biasValue ?? 1;
        curPortValues[portKey(node.id, 'out')] = val;
        nodeValues[node.id] = val;
        break;
      }

      case 'neuron': {
        const { sum } = evalIncomingPort(node.id, 'in');
        const threshold = node.threshold ?? 2;
        const out = sum >= threshold ? 1 : 0;
        curPortValues[portKey(node.id, 'out')] = out;
        nodeValues[node.id] = out;
        break;
      }

      case 'output': {
        const { sum } = evalIncomingPort(node.id, 'in');
        const out = sum >= 1 ? 1 : 0;
        curPortValues[portKey(node.id, 'in')] = out;
        nodeValues[node.id] = out;
        if (node.key) {
          outputs[node.key] = out;
          outputSums[node.key] = sum;
        }
        break;
      }

      case 'latch': {
        const { sum: setSum } = evalIncomingPort(node.id, 'set');
        const { sum: rstSum } = evalIncomingPort(node.id, 'reset');
        const prevBit = state.latchState[node.id] ?? 0;
        let nextBit: 0 | 1 = prevBit;
        if (rstSum >= 1) {
          nextBit = 0;
        } else if (setSum >= 1) {
          nextBit = 1;
        }
        nextLatchState[node.id] = nextBit;
        curPortValues[portKey(node.id, 'out')] = nextBit;
        nodeValues[node.id] = nextBit;
        break;
      }

      case 'pacemaker': {
        const { sum: enSum, connected } = evalIncomingPort(node.id, 'enable');
        const enabled = !connected || enSum >= 1;
        const period = Math.max(1, node.period ?? 2);
        const prevOsc = state.oscillatorState[node.id] ?? { phase: 0, ticksInPhase: 0 };
        const { next, phase } = advanceOscillator(prevOsc, enabled, period);
        nextOscState[node.id] = next;

        const beatA = enabled && phase === 0 ? 1 : 0;
        const beatB = enabled && phase === 1 ? 1 : 0;
        curPortValues[portKey(node.id, 'beatA')] = beatA;
        curPortValues[portKey(node.id, 'beatB')] = beatB;
        nodeValues[node.id] = enabled ? (phase === 0 ? 1 : 2) : 0;
        break;
      }

      case 'inch_motor': {
        const { sum: fwdSum } = evalIncomingPort(node.id, 'fwd');
        const { sum: leftSum } = evalIncomingPort(node.id, 'left');
        const { sum: rightSum } = evalIncomingPort(node.id, 'right');

        const moving = fwdSum >= 1;
        const prevOsc = state.oscillatorState[node.id] ?? { phase: 0, ticksInPhase: 0 };
        const { next, phase } = advanceOscillator(prevOsc, moving, 2);
        nextOscState[node.id] = next;

        // Phase 0: anchor back + arch middle; Phase 1: anchor front + relax middle
        const arch = moving && phase === 0 ? 1 : 0;
        const grabB = moving && phase === 0 ? 1 : 0;
        const grabF = moving && phase === 1 ? 1 : 0;
        const bendL = leftSum >= 1 ? 1 : 0;
        const bendR = rightSum >= 1 ? 1 : 0;

        curPortValues[portKey(node.id, 'arch')] = arch;
        curPortValues[portKey(node.id, 'grabF')] = grabF;
        curPortValues[portKey(node.id, 'grabB')] = grabB;
        curPortValues[portKey(node.id, 'bendL')] = bendL;
        curPortValues[portKey(node.id, 'bendR')] = bendR;
        nodeValues[node.id] = moving || bendL || bendR ? 1 : 0;
        break;
      }

      case 'ant_walk': {
        const { sum: walkSum } = evalIncomingPort(node.id, 'walk');
        const { sum: revSum } = evalIncomingPort(node.id, 'rev');
        const { sum: leftSum } = evalIncomingPort(node.id, 'left');
        const { sum: rightSum } = evalIncomingPort(node.id, 'right');

        const active = walkSum >= 1 || revSum >= 1 || leftSum >= 1 || rightSum >= 1;
        const prevOsc = state.oscillatorState[node.id] ?? { phase: 0, ticksInPhase: 0 };
        const { next, phase } = advanceOscillator(prevOsc, active, 2);
        nextOscState[node.id] = next;

        // Alternating 6-leg Tripod A / Tripod B gait
        const tripodALift = active && phase === 0 ? 1 : 0;
        const tripodASwing = active && phase === 0 ? 1 : 0;
        const tripodBLift = active && phase === 1 ? 1 : 0;
        const tripodBSwing = active && phase === 1 ? 1 : 0;

        curPortValues[portKey(node.id, 'tripodALift')] = tripodALift;
        curPortValues[portKey(node.id, 'tripodASwing')] = tripodASwing;
        curPortValues[portKey(node.id, 'tripodBLift')] = tripodBLift;
        curPortValues[portKey(node.id, 'tripodBSwing')] = tripodBSwing;
        nodeValues[node.id] = active ? 1 : 0;
        break;
      }
    }
  }

  const nextState: BrainRuntimeState = {
    tick: state.tick + 1,
    prevPortOutputs: { ...curPortValues },
    wireDecay: nextWireDecay,
    latchState: nextLatchState,
    oscillatorState: nextOscState,
  };

  return {
    nextState,
    trace: {
      tick: nextState.tick,
      nodeValues,
      portValues: curPortValues,
      portSums,
      wireTraces,
      outputs,
      outputSums,
    },
  };
}
