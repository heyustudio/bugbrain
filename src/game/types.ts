import {
  AbstractionChipKind,
  BrainGraph,
  DiscreteWeight,
  PaletteBlockKind,
} from '../engine/types';
import { TickTrace } from '../engine/brain';

export type Direction = 0 | 1 | 2 | 3; // 0=E (+gx), 1=S (+gy), 2=W (-gx), 3=N (-gy)

export const DIR_VECTORS: Record<Direction, { dx: number; dy: number }> = {
  0: { dx: 1, dy: 0 },
  1: { dx: 0, dy: 1 },
  2: { dx: -1, dy: 0 },
  3: { dx: 0, dy: -1 },
};

export interface GridPoint { gx: number; gy: number }
export interface Facing extends GridPoint { dir: Direction }

export type BranchEnd = Facing & ({ kind: 'stop' } | { kind: 'twig'; length: number });

export interface HawkPatrol {
  id: string;
  from: { gx: number; gy: number };
  to: { gx: number; gy: number };
  periodTicks: number;
  phaseOffset: number;
  shadowRadius: number;
}

export interface CanopyLayout {
  deck: GridPoint[];
  ends: BranchEnd[];
}

export interface CanopyLevelSpec extends CanopyLayout {
  scenery: 'glade' | 'brook' | 'twilight';
  id: string;
  chapter: 1;
  index: number; // 1..6
  title: string;
  briefing: string;
  /** Helpful gentle hint when player clicks Hint */
  hint: string;
  /** Abstraction chip unlocked upon first victory of this level */
  unlocksChip?: AbstractionChipKind;

  start: Facing;
  aphids: { id: string; gx: number; gy: number }[];
  berrySigns: { gx: number; gy: number }[];
  hawks: HawkPatrol[];

  /** Require remaining safe for N ticks after last aphid is eaten (catches overshoot onto twigs/gaps) */
  settleTicksAfterWin: number;
  maxTicks: number;

  /** Circuit constraints & unlocked tools */
  allowedWeights: DiscreteWeight[];
  allowDecay: boolean;
  palette: PaletteBlockKind[];
  maxPlaceableNodes?: number;
  par: {
    maxBlocks: number;
    maxTicks: number;
  };
  initialBrain: BrainGraph;
}

export type SimStatus = 'ready' | 'running' | 'won' | 'failed';
export type FailReason = 'fall' | 'twig' | 'hawk' | 'timeout' | null;

export interface LadybugState {
  gx: number;
  gy: number;
  prevGx: number;
  prevGy: number;
  dir: Direction;
  prevDir: Direction;
  action: 'idle' | 'walk' | 'turnL' | 'turnR' | 'bonk' | 'freeze' | 'fall' | 'caught';
  /** True when standing still safely under hawk shadow */
  tucked: boolean;
}

export interface CanopyWorldState {
  tick: number;
  status: SimStatus;
  failReason: FailReason;
  ladybug: LadybugState;
  eatenAphidIds: string[];
  /** Number of consecutive safe ticks survived since all aphids were eaten */
  settleCount: number;
  /** Sensors sampled at the start of the most recent tick (or current ready pose) */
  sensors: Record<string, number>;
  /** Most recent brain tick trace (undefined at tick 0 before stepping) */
  trace?: TickTrace;
  /** Whether a berry sign was triggered on this tick */
  berryTriggered: boolean;
  /** Whether an aphid was munched on this tick */
  ateAphidThisTick: boolean;
  /** Coordinates of snapped twig if failReason === 'twig' */
  snappedTwig?: { gx: number; gy: number };
}
