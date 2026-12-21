import { computeTopoSchedule, evaluateColony } from './brain';
import {
  BrainGraph,
  BrainNode,
  BrainWire,
  TrainingEpochSnapshot,
  TrainingResult,
  TrainingSample,
  cloneBrain,
  toScalar,
} from './types';

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TrainOptions {
  epochs?: number;
  learningRate?: number;
  seed?: number;
  snapshotEvery?: number;
  /** Target threshold for binary classification accuracy (default 1.0 on 0..2 scale) */
  decisionThreshold?: number;
  /** Deterministic random restarts to avoid unfair XOR local minima while staying 100% genuine backprop */
  restarts?: number;
}

function runSingleTrainingAttempt(
  initialBrain: BrainGraph,
  samples: TrainingSample[],
  options: Required<Omit<TrainOptions, 'restarts'>>,
): TrainingResult {
  const { epochs, learningRate: lr, seed, snapshotEvery, decisionThreshold } = options;

  const brain = cloneBrain(initialBrain);
  const warnings: string[] = [];

  const trainableWires = brain.wires.filter((w) => w.trainable && w.kind === 'scalar');
  if (trainableWires.length === 0) {
    warnings.push('No wires are set to Auto-Tune! Tap a wire and enable Auto-Tune.');
    const evalStats = evaluateDataset(brain, samples, decisionThreshold);
    return {
      trainedBrain: brain,
      finalLoss: evalStats.loss,
      finalAccuracy: evalStats.accuracy,
      snapshots: [
        {
          epoch: 0,
          loss: evalStats.loss,
          accuracy: evalStats.accuracy,
          weights: {},
          thresholds: {},
        },
      ],
      trainableWireCount: 0,
      warnings,
    };
  }

  const schedule = computeTopoSchedule(brain);
  const nodeMap = new Map<string, BrainNode>();
  for (const n of brain.nodes) nodeMap.set(n.id, n);

  const incoming = new Map<string, BrainWire[]>();
  for (const n of brain.nodes) incoming.set(n.id, []);
  for (const w of brain.wires) {
    if (!schedule.backEdges.has(w.id) && nodeMap.has(w.fromNode) && nodeMap.has(w.toNode)) {
      incoming.get(w.toNode)!.push(w);
    }
  }

  // Find nodes whose thresholds are trainable: any smooth/linear neuron receiving a trainable wire
  const trainableThresholdNodes = new Set<string>();
  for (const w of trainableWires) {
    const target = nodeMap.get(w.toNode);
    if (target && target.kind === 'neuron') {
      if (target.mode === 'threshold') {
        warnings.push(
          `Neuron "${target.label ?? target.id}" is in Step mode — switch it to Smooth so learning gradients can flow through it!`,
        );
      } else {
        trainableThresholdNodes.add(target.id);
      }
    }
  }

  // Seeded symmetry-breaking init for trainable weights & thresholds
  const rng = createMulberry32(seed);
  for (const w of trainableWires) {
    const sign = rng() < 0.5 ? -1 : 1;
    w.weight = Number((sign * (0.25 + rng() * 0.65)).toFixed(3));
  }
  for (const nodeId of trainableThresholdNodes) {
    const node = nodeMap.get(nodeId)!;
    node.threshold = Number(((rng() - 0.5) * 0.8).toFixed(3));
  }

  // Adam optimizer state
  const mW: Record<string, number> = {};
  const vW: Record<string, number> = {};
  const mT: Record<string, number> = {};
  const vT: Record<string, number> = {};
  for (const w of trainableWires) {
    mW[w.id] = 0;
    vW[w.id] = 0;
  }
  for (const nid of trainableThresholdNodes) {
    mT[nid] = 0;
    vT[nid] = 0;
  }

  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  const snapshots: TrainingEpochSnapshot[] = [];
  const captureSnapshot = (epoch: number, loss: number, accuracy: number) => {
    const weights: Record<string, number> = {};
    const thresholds: Record<string, number> = {};
    for (const w of trainableWires) weights[w.id] = w.weight;
    for (const nid of trainableThresholdNodes) thresholds[nid] = nodeMap.get(nid)!.threshold ?? 0;
    snapshots.push({ epoch, loss, accuracy, weights, thresholds });
  };

  const initStats = evaluateDataset(brain, samples, decisionThreshold);
  captureSnapshot(0, initStats.loss, initStats.accuracy);

  const reverseOrder = [...schedule.order].reverse();

  for (let epoch = 1; epoch <= epochs; epoch++) {
    const gradW: Record<string, number> = {};
    const gradT: Record<string, number> = {};
    for (const w of trainableWires) gradW[w.id] = 0;
    for (const nid of trainableThresholdNodes) gradT[nid] = 0;

    let totalLoss = 0;
    let correctCount = 0;
    let totalTargets = 0;

    for (const sample of samples) {
      const val: Record<string, number> = {};

      for (const nid of schedule.order) {
        const node = nodeMap.get(nid)!;
        if (node.kind === 'input') {
          val[nid] = node.sensorKey ? toScalar(sample.inputs[node.sensorKey]) : 0;
        } else if (node.kind === 'bias') {
          val[nid] = node.biasValue ?? 2;
        } else if (node.kind === 'neuron') {
          let sum = 0;
          for (const w of incoming.get(nid) ?? []) {
            sum += (val[w.fromNode] ?? 0) * w.weight;
          }
          const thresh = node.threshold ?? 0;
          const z = sum - thresh;
          if (node.mode === 'linear') {
            val[nid] = z;
          } else if (node.mode === 'smooth') {
            const c = Math.max(-20, Math.min(20, 2 * z));
            val[nid] = 2 / (1 + Math.exp(-c));
          } else {
            val[nid] = sum >= thresh - 1e-9 ? 2 : 0;
          }
        } else if (node.kind === 'output') {
          let sum = 0;
          for (const w of incoming.get(nid) ?? []) {
            sum += (val[w.fromNode] ?? 0) * w.weight;
          }
          val[nid] = sum;
        } else {
          val[nid] = 0;
        }
      }

      const dVal: Record<string, number> = {};
      for (const n of brain.nodes) dVal[n.id] = 0;

      for (const n of brain.nodes) {
        if (n.kind === 'output' && n.outputKey && n.outputKey in sample.targets) {
          const pred = val[n.id] ?? 0;
          const target = sample.targets[n.outputKey];
          const err = pred - target;
          totalLoss += 0.5 * err * err;
          dVal[n.id] += err;

          totalTargets++;
          const predOn = pred >= decisionThreshold;
          const targetOn = target >= decisionThreshold;
          if (predOn === targetOn) correctCount++;
        }
      }

      for (const nid of reverseOrder) {
        const node = nodeMap.get(nid)!;
        const dOut = dVal[nid] ?? 0;
        if (Math.abs(dOut) < 1e-12) continue;

        if (node.kind === 'output') {
          for (const w of incoming.get(nid) ?? []) {
            if (w.trainable) {
              gradW[w.id] += dOut * (val[w.fromNode] ?? 0);
            }
            dVal[w.fromNode] = (dVal[w.fromNode] ?? 0) + dOut * w.weight;
          }
        } else if (node.kind === 'neuron') {
          let dZ = 0;
          if (node.mode === 'linear') {
            dZ = dOut;
          } else if (node.mode === 'smooth') {
            const y = val[nid];
            dZ = dOut * y * (2 - y);
          } else {
            dZ = 0;
          }

          if (Math.abs(dZ) < 1e-12) continue;

          if (trainableThresholdNodes.has(nid)) {
            gradT[nid] += -dZ;
          }
          for (const w of incoming.get(nid) ?? []) {
            if (w.trainable) {
              gradW[w.id] += dZ * (val[w.fromNode] ?? 0);
            }
            dVal[w.fromNode] = (dVal[w.fromNode] ?? 0) + dZ * w.weight;
          }
        }
      }
    }

    const nSamples = Math.max(1, samples.length);
    const avgLoss = totalLoss / nSamples;
    const accuracy = totalTargets > 0 ? correctCount / totalTargets : 0;

    const b1Corr = 1 - Math.pow(beta1, epoch);
    const b2Corr = 1 - Math.pow(beta2, epoch);

    for (const w of trainableWires) {
      const g = gradW[w.id] / nSamples;
      mW[w.id] = beta1 * mW[w.id] + (1 - beta1) * g;
      vW[w.id] = beta2 * vW[w.id] + (1 - beta2) * g * g;
      const mHat = mW[w.id] / b1Corr;
      const vHat = vW[w.id] / b2Corr;
      w.weight = Math.max(-6, Math.min(6, w.weight - (lr * mHat) / (Math.sqrt(vHat) + eps)));
    }

    for (const nid of trainableThresholdNodes) {
      const node = nodeMap.get(nid)!;
      const g = gradT[nid] / nSamples;
      mT[nid] = beta1 * mT[nid] + (1 - beta1) * g;
      vT[nid] = beta2 * vT[nid] + (1 - beta2) * g * g;
      const mHat = mT[nid] / b1Corr;
      const vHat = vT[nid] / b2Corr;
      const nextT = (node.threshold ?? 0) - (lr * mHat) / (Math.sqrt(vHat) + eps);
      node.threshold = Math.max(-8, Math.min(8, nextT));
    }

    if (epoch % snapshotEvery === 0 || epoch === epochs) {
      captureSnapshot(epoch, avgLoss, accuracy);
    }
  }

  for (const w of trainableWires) {
    w.weight = Number(w.weight.toFixed(2));
  }
  for (const nid of trainableThresholdNodes) {
    const node = nodeMap.get(nid)!;
    node.threshold = Number((node.threshold ?? 0).toFixed(2));
  }

  const finalStats = evaluateDataset(brain, samples, decisionThreshold);
  return {
    trainedBrain: brain,
    finalLoss: finalStats.loss,
    finalAccuracy: finalStats.accuracy,
    snapshots,
    trainableWireCount: trainableWires.length,
    warnings,
  };
}

/**
 * Deterministic Adam backpropagation for Auto-Tune wires + Smooth neurons.
 * Uses up to `restarts` deterministic seeded starts so valid nonlinear topologies
 * (like 2-hidden-neuron XOR) never unfairly trap players in a bad random seed,
 * while invalid topologies (like 0-hidden XOR) still genuinely fail!
 */
export function trainBrain(
  initialBrain: BrainGraph,
  samples: TrainingSample[],
  options: TrainOptions = {},
): TrainingResult {
  const epochs = options.epochs ?? 220;
  const learningRate = options.learningRate ?? 0.16;
  const seed = options.seed ?? 42;
  const snapshotEvery = options.snapshotEvery ?? 10;
  const decisionThreshold = options.decisionThreshold ?? 1.0;
  const restarts = options.restarts ?? 6;

  let best: TrainingResult | null = null;
  for (let r = 0; r < restarts; r++) {
    const attempt = runSingleTrainingAttempt(initialBrain, samples, {
      epochs,
      learningRate,
      seed: seed + r * 997,
      snapshotEvery,
      decisionThreshold,
    });
    if (
      !best ||
      attempt.finalAccuracy > best.finalAccuracy ||
      (attempt.finalAccuracy === best.finalAccuracy && attempt.finalLoss < best.finalLoss)
    ) {
      best = attempt;
    }
    if (attempt.trainableWireCount === 0 || attempt.warnings.length > 0) {
      break;
    }
    if (attempt.finalAccuracy === 1 && attempt.finalLoss < 0.03) {
      break;
    }
  }

  return best!;
}

export function evaluateDataset(
  brain: BrainGraph,
  samples: TrainingSample[],
  decisionThreshold = 1.0,
): { loss: number; accuracy: number; predictions: Record<string, number>[] } {
  const schedule = computeTopoSchedule(brain);
  let totalLoss = 0;
  let correct = 0;
  let total = 0;
  const predictions: Record<string, number>[] = [];

  for (const sample of samples) {
    const res = evaluateColony(brain, [sample.inputs], { causalMask: false }, schedule);
    const out = res.slotOutputs[0];
    const predRow: Record<string, number> = {};
    for (const [key, target] of Object.entries(sample.targets)) {
      const pred = toScalar(out[key]);
      predRow[key] = pred;
      const err = pred - target;
      totalLoss += 0.5 * err * err;
      total++;
      if ((pred >= decisionThreshold) === (target >= decisionThreshold)) {
        correct++;
      }
    }
    predictions.push(predRow);
  }

  return {
    loss: samples.length > 0 ? totalLoss / samples.length : 0,
    accuracy: total > 0 ? correct / total : 0,
    predictions,
  };
}
