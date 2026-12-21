import {
  AttentionHeadTrace,
  BrainGraph,
  BrainNode,
  NeuronMode,
  SignalValue,
  SingleStepTrace,
  TrainingSample,
  Vec3,
} from '../engine/types';

export type StageMode = 'branch-walk' | 'tap-pour' | 'inspection' | 'colony';

export type PaletteTool =
  | 'neuron'
  | 'bias'
  | 'split'
  | 'merge'
  | 'antenna';

export interface BranchTile {
  kind: 'start' | 'sturdy' | 'flimsy' | 'gap' | 'goal' | 'cup-good' | 'cup-cracked' | 'empty' | 'specimen' | 'colony-slot';
  hasAphid?: boolean;
  label?: string;
  /** For Act 3 specimen tiles */
  traits?: { size: number; redness: number };
  expectedEat?: boolean;
  /** For Act 4 colony slots */
  hasCrown?: boolean;
  berries?: number;
  colorName?: 'red' | 'green' | 'blue';
  colorVec?: Vec3;
  isLock?: boolean;
  code?: number;
  expectedOutput?: number;
}

export interface WalkTestCase {
  id: string;
  name: string;
  tiles: BranchTile[];
  /** Ticks where the hawk shadow covers the branch */
  hawkTicks: number[];
  maxTicks: number;
}

export interface PourCupEvent {
  slotIndex: number;
  cracked: boolean;
  startTick: number;
  duration: number;
  requiredDrops: number;
}

export interface PourTestCase {
  id: string;
  name: string;
  cups: PourCupEvent[];
  totalTicks: number;
}

export interface InspectionTestCase {
  id: string;
  name: string;
  isPractice: boolean;
  tiles: BranchTile[];
}

export interface ColonyTestCase {
  id: string;
  name: string;
  slots: BranchTile[];
  /** Which slots are checked for exact expectedOutput (default: all with expectedOutput defined) */
  checkLocksOnly?: boolean;
}

export interface LevelPar {
  maxBlocks: number; // non-fixed placed nodes
  maxWires: number;
}

export interface LevelSpec {
  id: string;
  number: number;
  act: 1 | 2 | 3 | 4 | 5;
  actTitle: string;
  title: string;
  subtitle: string;
  stageMode: StageMode;
  bossMemo: string;
  hint: string;
  realAINote: string;
  /** Unlocked placeable block types */
  palette: PaletteTool[];
  /** Allowed neuron modes */
  neuronModes: NeuronMode[];
  defaultNeuronMode: NeuronMode;
  /** Allowed wire modifiers */
  allowNegativeWeights: boolean;
  allowDecay: boolean;
  allowAutoTune: boolean;
  /** Optional strict placed-neuron budget (for Act 3 topology puzzles!) */
  maxPlaceableNodes?: number;
  /** Fixed sensor & output nodes (plus optional starter nodes) */
  initialBrain: BrainGraph;
  par: LevelPar;
  /** Mode-specific test cases */
  walkCases?: WalkTestCase[];
  pourCases?: PourTestCase[];
  inspectionCases?: InspectionTestCase[];
  colonyCases?: ColonyTestCase[];
  /** Practice dataset for Act 3 Auto-Tune */
  trainingSamples?: TrainingSample[];
  /** Canonical reference solution (used in automated unit tests, never auto-shown to player) */
  referenceSolution: BrainGraph;
}

export interface SimulationFrame {
  tick: number;
  /** For branch-walk */
  bugSlot?: number;
  eatenSlots?: number[];
  hawkActive?: boolean;
  bugState?: 'idle' | 'walking' | 'stopped' | 'caught' | 'fell' | 'victory';
  /** For tap-pour */
  activeCupIndex?: number; // -1 if none under spout
  cupDrops?: number[];
  pouring?: boolean;
  cupStatus?: ('waiting' | 'filling' | 'perfect' | 'overflow' | 'underfilled' | 'spilled' | 'skipped')[];
  /** For inspection */
  inspectedSlot?: number;
  decisions?: ('pending' | 'eat-ok' | 'skip-ok' | 'poison' | 'missed')[];
  /** For colony */
  colonyOutputs?: number[];
  colonyPassMask?: boolean[];
  attention?: Record<string, AttentionHeadTrace>;
  /** Brain signal trace(s) */
  trace?: SingleStepTrace;
  slotTraces?: SingleStepTrace[];
  statusMessage?: string;
}

export interface CaseRunResult {
  caseId: string;
  caseName: string;
  passed: boolean;
  failureReason?: string;
  frames: SimulationFrame[];
  accuracy?: number;
}

export interface LevelValidationResult {
  allPassed: boolean;
  caseResults: CaseRunResult[];
  placedBlockCount: number;
  wireCount: number;
  parBlocksMet: boolean;
  parWiresMet: boolean;
}

export function countPlacedBlocks(brain: BrainGraph): number {
  return brain.nodes.filter((n: BrainNode) => !n.fixed).length;
}

export function getSensorInputSummary(inputs: Record<string, SignalValue>): string {
  return Object.entries(inputs)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? `[${v.join(',')}]` : v}`)
    .join(' ');
}
