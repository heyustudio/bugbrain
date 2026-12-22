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

export type KenneyTileId =
  | 'oak_branch'
  | 'oak_log'
  | 'birch_log'
  | 'leaf_bright'
  | 'leaf_mid'
  | 'leaf_deep'
  | 'leaf_lime'
  | 'grass_earth'
  | 'moss_stone'
  | 'dirt'
  | 'sand'
  | 'brick'
  | 'stone'
  | 'water'
  | 'crate'
  | 'dark_bark';

export type PropId =
  | 'twig_x'
  | 'twig_y'
  | 'oak_stump'
  | 'berry_sign'
  | 'canopy_flowers'
  | 'canopy_mushroom'
  | 'acorn_cluster';

export type DeckTileKind = 'branch' | 'trunk' | 'twig_x' | 'twig_y' | 'stump';

export interface DeckTile {
  gx: number;
  gy: number;
  kind: DeckTileKind;
  /** Optional alternate Kenney sprite for branch surface variety */
  tileSprite?: KenneyTileId;
}

export interface SceneryBlock {
  gx: number;
  gy: number;
  gz: number; // typically -2, -1, or 0 (non-walkable leaf clusters / trunk pillars)
  sprite: KenneyTileId;
}

export interface DecorProp {
  gx: number;
  gy: number;
  gz: number;
  prop: PropId;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}

export interface HawkPatrol {
  id: string;
  from: { gx: number; gy: number };
  to: { gx: number; gy: number };
  periodTicks: number;
  phaseOffset: number;
  shadowRadius: number;
}

export interface CanopyLevelSpec {
  id: string;
  chapter: 1;
  index: number; // 1..6
  title: string;
  subtitle: string;
  /** Brief friendly field note from the naturalist */
  briefing: string;
  /** Helpful gentle hint when player clicks Hint */
  hint: string;
  /** Highlighted new concept pill */
  newConcept?: string;
  /** Abstraction chip unlocked upon first victory of this level */
  unlocksChip?: AbstractionChipKind;

  start: { gx: number; gy: number; dir: Direction };
  deck: DeckTile[];
  scenery: SceneryBlock[];
  decor: DecorProp[];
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
  statusMessage: string | null;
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
