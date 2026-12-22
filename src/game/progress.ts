import { AbstractionChipKind, BrainGraph, countPlaceableNodes } from '../engine/types';
import { CHAPTER_1_LEVELS } from './levels';
import { CanopyLevelSpec } from './types';

interface LevelRecord {
  solved: boolean;
  bestBlocks: number;
  bestTicks: number;
  parBlocksEarned: boolean;
  parTicksEarned: boolean;
}

export interface Campaign {
  progress: Record<string, LevelRecord>;
  brains: Record<string, BrainGraph>;
  chips: AbstractionChipKind[];
  muted: boolean;
}

// Keep the chapter's existing saves, including unfinished circuits.
const keys = { progress: 'bugbrain_v2_progress', brains: 'bugbrain_v2_brains', chips: 'bugbrain_v2_chips', muted: 'bugbrain_v2_muted' };

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function loadCampaign(): Campaign {
  return {
    progress: read(keys.progress, {}),
    brains: read(keys.brains, {}),
    chips: read(keys.chips, []),
    muted: read(keys.muted, false),
  };
}

export function saveChanges(changes: Partial<Campaign>) {
  try {
    for (const key of Object.keys(changes) as (keyof Campaign)[]) {
      localStorage.setItem(keys[key], JSON.stringify(changes[key]));
    }
  } catch {
    // The game can still be played in memory if storage is unavailable.
  }
}

export function result(level: CanopyLevelSpec, brain: BrainGraph, ticks: number, best?: LevelRecord): LevelRecord {
  const blocks = countPlaceableNodes(brain);
  return {
    solved: true,
    bestBlocks: Math.min(blocks, best?.bestBlocks ?? Infinity),
    bestTicks: Math.min(ticks, best?.bestTicks ?? Infinity),
    parBlocksEarned: !!best?.parBlocksEarned || blocks <= level.par.maxBlocks,
    parTicksEarned: !!best?.parTicksEarned || ticks <= level.par.maxTicks,
  };
}

export function stars(record?: LevelRecord) {
  return record?.solved ? 1 + Number(record.parBlocksEarned) + Number(record.parTicksEarned) : 0;
}

export function totalStars(progress: Campaign['progress']) {
  return CHAPTER_1_LEVELS.reduce((sum, level) => sum + stars(progress[level.id]), 0);
}
