import {
  AttentionHeadTrace,
  BrainGraph,
  BrainNode,
  BrainWire,
  ColonyEvalOptions,
  ColonyEvalResult,
  SignalValue,
  SingleBugRuntime,
  SingleStepTrace,
  Vec3,
  WireDecayState,
  WireTrace,
  isVec3,
  toScalar,
  toVec3,
} from './types';

export interface TopoSchedule {
  order: string[];
  backEdges: Set<string>;
}

/**
 * Deterministic topological ordering of nodes.
 * Any edge that closes a cycle (e.g. Neuron -> itself, or mutual inhibition A <-> B)
 * is marked as a back-edge and reads the previous tick's latched output.
 */
export function computeTopoSchedule(brain: BrainGraph): TopoSchedule {
  const nodeMap = new Map<string, BrainNode>();
  for (const n of brain.nodes) nodeMap.set(n.id, n);

  const outgoing = new Map<string, BrainWire[]>();
  for (const n of brain.nodes) outgoing.set(n.id, []);
  for (const w of brain.wires) {
    if (nodeMap.has(w.fromNode) && nodeMap.has(w.toNode)) {
      outgoing.get(w.fromNode)!.push(w);
    }
  }

  // Prefer starting DFS from inputs and biases, then remaining nodes in left-to-right x order
  const priority = (n: BrainNode): number => {
    if (n.kind === 'input' || n.kind === 'bias') return 0;
    if (n.kind === 'output') return 2;
    return 1;
  };
  const sortedNodes = [...brain.nodes].sort((a, b) => {
    const p = priority(a) - priority(b);
    if (p !== 0) return p;
    if (a.x !== b.x) return a.x - b.x;
    return a.id.localeCompare(b.id);
  });

  const color = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  for (const n of sortedNodes) color.set(n.id, 0);

  const backEdges = new Set<string>();
  const postOrder: string[] = [];

  const dfs = (u: string) => {
    color.set(u, 1);
    const wires = outgoing.get(u) ?? [];
    for (const w of wires) {
      const v = w.toNode;
      const c = color.get(v) ?? 0;
      if (c === 1) {
        backEdges.add(w.id);
      } else if (c === 0) {
        dfs(v);
      }
    }
    color.set(u, 2);
    postOrder.push(u);
  };

  for (const n of sortedNodes) {
    if (color.get(n.id) === 0) {
      dfs(n.id);
    }
  }

  postOrder.reverse();
  return { order: postOrder, backEdges };
}

export function createInitialRuntime(): SingleBugRuntime {
  return {
    tick: 0,
    prevOutputs: {},
    wireDecay: {},
  };
}

export function activateNeuron(mode: BrainNode['mode'], sum: number, threshold: number): number {
  const m = mode ?? 'threshold';
  if (m === 'linear') {
    return sum - threshold;
  }
  if (m === 'smooth') {
    const z = sum - threshold;
    // Clamp exponent for numerical safety
    const clamped = Math.max(-20, Math.min(20, 2 * z));
    return 2 / (1 + Math.exp(-clamped));
  }
  // 'threshold' (step): fires 2 when sum >= threshold, else 0
  return sum >= threshold - 1e-9 ? 2 : 0;
}

function getSourcePortValue(
  node: BrainNode,
  port: string,
  nodeValues: Record<string, SignalValue>,
  fallbackZero: SignalValue,
): SignalValue {
  const keyed = nodeValues[`${node.id}:${port}`];
  if (keyed !== undefined) return keyed;
  const direct = nodeValues[node.id];
  if (direct !== undefined) return direct;
  return fallbackZero;
}

function scaleSignal(sig: SignalValue, factor: number): SignalValue {
  if (isVec3(sig)) {
    return [sig[0] * factor, sig[1] * factor, sig[2] * factor];
  }
  return sig * factor;
}

function addSignalIntoVec3(acc: Vec3, sig: SignalValue): void {
  if (isVec3(sig)) {
    acc[0] += sig[0];
    acc[1] += sig[1];
    acc[2] += sig[2];
  } else {
    acc[0] += sig;
  }
}

function computeWireTransmission(
  wire: BrainWire,
  rawSignal: SignalValue,
  prevDecay: WireDecayState | undefined,
  isBackEdge: boolean,
): {
  trace: WireTrace;
  nextDecay: WireDecayState | undefined;
} {
  const decayTicks = wire.decayTicks ?? 0;
  if (decayTicks <= 0) {
    const transmitted = scaleSignal(rawSignal, wire.weight);
    return {
      trace: {
        wireId: wire.id,
        value: transmitted,
        effectiveWeight: wire.weight,
        isBackEdge,
      },
      nextDecay: undefined,
    };
  }

  const scalarMag = toScalar(rawSignal);
  let constantTicks = 0;
  if (prevDecay && prevDecay.initialized && Math.abs(scalarMag - prevDecay.lastSignal) < 1e-6) {
    constantTicks = prevDecay.constantTicks + 1;
  } else {
    constantTicks = 0;
  }

  const decayFraction =
    constantTicks < decayTicks ? (decayTicks - constantTicks) / decayTicks : 0;
  const effectiveWeight = wire.weight * decayFraction;
  const transmitted = scaleSignal(rawSignal, effectiveWeight);

  return {
    trace: {
      wireId: wire.id,
      value: transmitted,
      effectiveWeight,
      decayRemaining: decayFraction,
      isBackEdge,
    },
    nextDecay: {
      lastSignal: scalarMag,
      constantTicks,
      initialized: true,
    },
  };
}

/**
 * Evaluate a single bug brain for 1 discrete world tick.
 * Returns both the full signal trace and the next immutable runtime state.
 */
export function stepSingleBug(
  brain: BrainGraph,
  runtime: SingleBugRuntime,
  inputs: Record<string, SignalValue>,
  schedule?: TopoSchedule,
): { trace: SingleStepTrace; nextRuntime: SingleBugRuntime } {
  const result = evaluateColony(brain, [inputs], {
    causalMask: false,
    runtimes: [runtime],
  }, schedule);

  return {
    trace: result.slotTraces[0],
    nextRuntime: result.nextRuntimes[0],
  };
}

export function softmax(scores: number[]): number[] {
  if (scores.length === 0) return [];
  let maxScore = -Infinity;
  for (const s of scores) {
    if (s > maxScore) maxScore = s;
  }
  if (!Number.isFinite(maxScore)) {
    return scores.map(() => 0);
  }
  const exps = scores.map((s) => (Number.isFinite(s) ? Math.exp(s - maxScore) : 0));
  let sum = 0;
  for (const e of exps) sum += e;
  if (sum <= 0) return scores.map(() => 0);
  return exps.map((e) => e / sum);
}

/**
 * Unified evaluator for BOTH single-bug brains (N = 1) and multi-bug Colony brains (N >= 1)
 * with full Q·K·V Attention, Bundles, Decay, Feedback Loops, and optional Causal Masking.
 */
export function evaluateColony(
  brain: BrainGraph,
  slotInputs: Record<string, SignalValue>[],
  options: ColonyEvalOptions = {},
  precomputedSchedule?: TopoSchedule,
): ColonyEvalResult {
  const N = slotInputs.length;
  const schedule = precomputedSchedule ?? computeTopoSchedule(brain);
  const nodeMap = new Map<string, BrainNode>();
  for (const n of brain.nodes) nodeMap.set(n.id, n);

  const incomingByNode = new Map<string, BrainWire[]>();
  for (const n of brain.nodes) incomingByNode.set(n.id, []);
  for (const w of brain.wires) {
    if (nodeMap.has(w.fromNode) && nodeMap.has(w.toNode)) {
      incomingByNode.get(w.toNode)!.push(w);
    }
  }

  const runtimes: SingleBugRuntime[] = [];
  for (let i = 0; i < N; i++) {
    runtimes.push(options.runtimes?.[i] ?? createInitialRuntime());
  }

  const slotNodeValues: Record<string, SignalValue>[] = Array.from({ length: N }, () => ({}));
  const slotOutputs: Record<string, SignalValue>[] = Array.from({ length: N }, () => ({}));
  const slotWireTraces: Record<string, WireTrace>[] = Array.from({ length: N }, () => ({}));
  const nextDecayBySlot: Record<string, WireDecayState>[] = Array.from({ length: N }, () => ({}));
  const attentionTraces: Record<string, AttentionHeadTrace> = {};

  const evalIncomingWiresForSlot = (node: BrainNode, slotIdx: number): Map<string, SignalValue[]> => {
    const portSignals = new Map<string, SignalValue[]>();
    const incoming = incomingByNode.get(node.id) ?? [];
    for (const w of incoming) {
      const srcNode = nodeMap.get(w.fromNode)!;
      const isBack = schedule.backEdges.has(w.id);
      const fallback: SignalValue = w.kind === 'bundle' ? [0, 0, 0] : 0;
      const raw = isBack
        ? getSourcePortValue(srcNode, w.fromPort, runtimes[slotIdx].prevOutputs, fallback)
        : getSourcePortValue(srcNode, w.fromPort, slotNodeValues[slotIdx], fallback);

      const { trace, nextDecay } = computeWireTransmission(
        w,
        raw,
        runtimes[slotIdx].wireDecay[w.id],
        isBack,
      );
      slotWireTraces[slotIdx][w.id] = trace;
      if (nextDecay) {
        nextDecayBySlot[slotIdx][w.id] = nextDecay;
      }

      if (!portSignals.has(w.toPort)) portSignals.set(w.toPort, []);
      portSignals.get(w.toPort)!.push(trace.value);
    }
    return portSignals;
  };

  for (const nodeId of schedule.order) {
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    if (node.kind === 'antenna') {
      // Gather Q, K, V across all N slots first!
      const queries: Vec3[] = [];
      const keys: Vec3[] = [];
      const values: SignalValue[] = [];
      let carryIsBundle = false;

      const incoming = incomingByNode.get(node.id) ?? [];
      for (const w of incoming) {
        if (w.toPort === 'carry' && w.kind === 'bundle') {
          carryIsBundle = true;
        }
      }

      for (let i = 0; i < N; i++) {
        const portSignals = evalIncomingWiresForSlot(node, i);
        const qAcc: Vec3 = [0, 0, 0];
        for (const s of portSignals.get('search') ?? []) addSignalIntoVec3(qAcc, s);
        const kAcc: Vec3 = [0, 0, 0];
        for (const s of portSignals.get('tag') ?? []) addSignalIntoVec3(kAcc, s);

        queries.push(qAcc);
        keys.push(kAcc);

        if (carryIsBundle) {
          const vAcc: Vec3 = [0, 0, 0];
          for (const s of portSignals.get('carry') ?? []) addSignalIntoVec3(vAcc, s);
          values.push(vAcc);
        } else {
          let vSum = 0;
          for (const s of portSignals.get('carry') ?? []) vSum += toScalar(s);
          values.push(vSum);
        }
      }

      const sharpness = node.sharpness ?? 2.0;
      const useCausal = Boolean(options.causalMask || node.causalMask);
      const allWeights: number[][] = [];
      const allScores: number[][] = [];
      const outputs: SignalValue[] = [];

      for (let i = 0; i < N; i++) {
        const rowScores: number[] = [];
        const q = queries[i];
        for (let j = 0; j < N; j++) {
          if (useCausal && j > i) {
            rowScores.push(-Infinity);
          } else {
            const k = keys[j];
            const dot = q[0] * k[0] + q[1] * k[1] + q[2] * k[2];
            rowScores.push(dot * sharpness);
          }
        }
        const rowWeights = softmax(rowScores);
        allScores.push(rowScores);
        allWeights.push(rowWeights);

        if (carryIsBundle) {
          const outVec: Vec3 = [0, 0, 0];
          for (let j = 0; j < N; j++) {
            const v = toVec3(values[j]);
            const w = rowWeights[j];
            outVec[0] += w * v[0];
            outVec[1] += w * v[1];
            outVec[2] += w * v[2];
          }
          outputs.push(outVec);
          slotNodeValues[i][node.id] = outVec;
          slotNodeValues[i][`${node.id}:out`] = outVec;
        } else {
          let outScalar = 0;
          for (let j = 0; j < N; j++) {
            outScalar += rowWeights[j] * toScalar(values[j]);
          }
          outputs.push(outScalar);
          slotNodeValues[i][node.id] = outScalar;
          slotNodeValues[i][`${node.id}:out`] = outScalar;
        }
      }

      attentionTraces[node.id] = {
        antennaId: node.id,
        weights: allWeights,
        scores: allScores,
        queries,
        keys,
        values,
        outputs,
      };
      continue;
    }

    // Standard per-slot node evaluation
    for (let i = 0; i < N; i++) {
      if (node.kind === 'input') {
        const raw = node.sensorKey ? slotInputs[i][node.sensorKey] : undefined;
        const val: SignalValue =
          node.signalKind === 'bundle' ? toVec3(raw) : toScalar(raw);
        slotNodeValues[i][node.id] = val;
        slotNodeValues[i][`${node.id}:out`] = val;
        continue;
      }

      if (node.kind === 'bias') {
        const val = node.biasValue ?? 2;
        slotNodeValues[i][node.id] = val;
        slotNodeValues[i][`${node.id}:out`] = val;
        continue;
      }

      const portSignals = evalIncomingWiresForSlot(node, i);

      if (node.kind === 'neuron') {
        let sum = 0;
        for (const s of portSignals.get('in') ?? []) sum += toScalar(s);
        const out = activateNeuron(node.mode, sum, node.threshold ?? 2);
        slotNodeValues[i][node.id] = out;
        slotNodeValues[i][`${node.id}:out`] = out;
        continue;
      }

      if (node.kind === 'split') {
        const acc: Vec3 = [0, 0, 0];
        for (const s of portSignals.get('in') ?? []) addSignalIntoVec3(acc, s);
        slotNodeValues[i][node.id] = acc;
        slotNodeValues[i][`${node.id}:c0`] = acc[0];
        slotNodeValues[i][`${node.id}:c1`] = acc[1];
        slotNodeValues[i][`${node.id}:c2`] = acc[2];
        continue;
      }

      if (node.kind === 'merge') {
        let c0 = 0;
        let c1 = 0;
        let c2 = 0;
        for (const s of portSignals.get('c0') ?? []) c0 += toScalar(s);
        for (const s of portSignals.get('c1') ?? []) c1 += toScalar(s);
        for (const s of portSignals.get('c2') ?? []) c2 += toScalar(s);
        const out: Vec3 = [c0, c1, c2];
        slotNodeValues[i][node.id] = out;
        slotNodeValues[i][`${node.id}:out`] = out;
        continue;
      }

      if (node.kind === 'output') {
        if (node.signalKind === 'bundle') {
          const acc: Vec3 = [0, 0, 0];
          for (const s of portSignals.get('in') ?? []) addSignalIntoVec3(acc, s);
          slotNodeValues[i][node.id] = acc;
          if (node.outputKey) slotOutputs[i][node.outputKey] = acc;
        } else {
          let sum = 0;
          for (const s of portSignals.get('in') ?? []) sum += toScalar(s);
          slotNodeValues[i][node.id] = sum;
          if (node.outputKey) slotOutputs[i][node.outputKey] = sum;
        }
      }
    }
  }

  const slotTraces: SingleStepTrace[] = [];
  const nextRuntimes: SingleBugRuntime[] = [];

  for (let i = 0; i < N; i++) {
    slotTraces.push({
      tick: runtimes[i].tick,
      nodeValues: slotNodeValues[i],
      outputs: slotOutputs[i],
      wireTraces: slotWireTraces[i],
    });
    nextRuntimes.push({
      tick: runtimes[i].tick + 1,
      prevOutputs: { ...slotNodeValues[i] },
      wireDecay: nextDecayBySlot[i],
    });
  }

  return {
    slotTraces,
    slotOutputs,
    attention: attentionTraces,
    nextRuntimes,
  };
}
