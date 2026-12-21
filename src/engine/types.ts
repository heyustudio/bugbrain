export type Vec3 = [number, number, number];
export type SignalValue = number | Vec3;
export type PortKind = 'scalar' | 'bundle';

export type NodeKind =
  | 'input'
  | 'output'
  | 'bias'
  | 'neuron'
  | 'split'
  | 'merge'
  | 'antenna';

export type NeuronMode = 'threshold' | 'linear' | 'smooth';

export interface BrainNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  label?: string;
  icon?: string;
  /** Fixed sensor/output nodes provided by a level cannot be deleted */
  fixed?: boolean;
  /** For input/output nodes */
  signalKind?: PortKind;
  sensorKey?: string;
  outputKey?: string;
  channelLabels?: [string, string, string];
  /** For bias nodes */
  biasValue?: number;
  /** For neuron nodes */
  mode?: NeuronMode;
  threshold?: number;
  /** For antenna nodes */
  sharpness?: number;
  causalMask?: boolean;
}

export interface BrainWire {
  id: string;
  fromNode: string;
  fromPort: string;
  toNode: string;
  toPort: string;
  kind: PortKind;
  weight: number;
  /** 0 or undefined = no decay; D > 0 = fires for D ticks while input stays constant */
  decayTicks?: number;
  /** True when wire weight is tuned by Auto-Tune (backpropagation) */
  trainable?: boolean;
}

export interface BrainGraph {
  nodes: BrainNode[];
  wires: BrainWire[];
}

export interface WireDecayState {
  lastSignal: number;
  constantTicks: number;
  initialized: boolean;
}

export interface SingleBugRuntime {
  tick: number;
  prevOutputs: Record<string, SignalValue>;
  wireDecay: Record<string, WireDecayState>;
}

export interface WireTrace {
  wireId: string;
  value: SignalValue;
  effectiveWeight: number;
  decayRemaining?: number; // 0..1 fraction remaining
  isBackEdge: boolean;
}

export interface AttentionHeadTrace {
  antennaId: string;
  /** weights[querySlot][keySlot] sums to 1 over allowed keys */
  weights: number[][];
  /** raw dot-product scores before softmax */
  scores: number[][];
  queries: Vec3[];
  keys: Vec3[];
  values: SignalValue[];
  outputs: SignalValue[];
}

export interface SingleStepTrace {
  tick: number;
  /** Port outputs keyed by `${nodeId}:${port}` and also `${nodeId}` for default out */
  nodeValues: Record<string, SignalValue>;
  /** Final values arriving at output nodes keyed by outputKey */
  outputs: Record<string, SignalValue>;
  wireTraces: Record<string, WireTrace>;
}

export interface ColonyEvalOptions {
  causalMask?: boolean;
  /** Previous runtime states per slot if recurrent colony evaluation is ever used */
  runtimes?: SingleBugRuntime[];
}

export interface ColonyEvalResult {
  slotTraces: SingleStepTrace[];
  slotOutputs: Record<string, SignalValue>[];
  attention: Record<string, AttentionHeadTrace>;
  nextRuntimes: SingleBugRuntime[];
}

export interface TrainingSample {
  inputs: Record<string, SignalValue>;
  targets: Record<string, number>;
}

export interface TrainingEpochSnapshot {
  epoch: number;
  loss: number;
  accuracy: number;
  weights: Record<string, number>;
  thresholds: Record<string, number>;
}

export interface TrainingResult {
  trainedBrain: BrainGraph;
  finalLoss: number;
  finalAccuracy: number;
  snapshots: TrainingEpochSnapshot[];
  trainableWireCount: number;
  warnings: string[];
}

export function isVec3(v: SignalValue | undefined): v is Vec3 {
  return Array.isArray(v);
}

export function toVec3(v: SignalValue | undefined): Vec3 {
  if (v === undefined) return [0, 0, 0];
  if (Array.isArray(v)) return [v[0], v[1], v[2]];
  return [v, 0, 0];
}

export function toScalar(v: SignalValue | undefined): number {
  if (v === undefined) return 0;
  if (Array.isArray(v)) return v[0];
  return v;
}

export function cloneBrain(brain: BrainGraph): BrainGraph {
  return {
    nodes: brain.nodes.map((n) => ({
      ...n,
      channelLabels: n.channelLabels ? [...n.channelLabels] as [string, string, string] : undefined,
    })),
    wires: brain.wires.map((w) => ({ ...w })),
  };
}

export function getPortKind(node: BrainNode, direction: 'in' | 'out', port: string): PortKind {
  switch (node.kind) {
    case 'input':
      return node.signalKind ?? 'scalar';
    case 'output':
      return node.signalKind ?? 'scalar';
    case 'bias':
    case 'neuron':
      return 'scalar';
    case 'split':
      return direction === 'in' ? 'bundle' : 'scalar';
    case 'merge':
      return direction === 'out' ? 'bundle' : 'scalar';
    case 'antenna':
      if (direction === 'in' && (port === 'search' || port === 'tag' || port === 'carry')) {
        return 'bundle'; // accepts both scalar (auto-promoted) and bundle!
      }
      return 'bundle';
  }
}

export function canConnectPorts(
  fromNode: BrainNode,
  fromPort: string,
  toNode: BrainNode,
  toPort: string,
): boolean {
  if (fromNode.id === toNode.id && toNode.kind !== 'neuron') return false;
  if (fromNode.kind === 'output') return false;
  if (toNode.kind === 'input' || toNode.kind === 'bias') return false;

  const outKind = getPortKind(fromNode, 'out', fromPort);
  if (toNode.kind === 'antenna') {
    // Antenna ports accept both scalar (auto-promoted to [x, 0, 0]) and bundle!
    return toPort === 'search' || toPort === 'tag' || toPort === 'carry';
  }
  const inKind = getPortKind(toNode, 'in', toPort);
  if (outKind === inKind) return true;
  // Allow antenna out (which may dynamically output scalar when carry is scalar) to feed scalar ports too
  if (fromNode.kind === 'antenna' && inKind === 'scalar') return true;
  return false;
}
