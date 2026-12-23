import { AbstractionChipKind, BrainGraph, countPlaceableNodes } from '../engine/types';
import { CHAPTER_1_LEVELS } from './levels';
import { CanopyLevelSpec } from './types';

export const CHAPTER_STARS = CHAPTER_1_LEVELS.length * 3;

export interface LevelRecord {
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
  routePreview: boolean;
  /** One-based, just like the numbers on the oak. */
  unlockedIndex: number;
  skipped: string[];
  storySeen: boolean;
  reunionSeen: boolean;
}

function read<T>(key: keyof Campaign, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('bugbrain_v2_' + key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

// The six old saves use stable IDs. Credit their stars wherever those
// branches moved, without unlocking every new lesson below a late win.
function frontier(progress: Campaign['progress'], skipped: string[]) {
  const next = CHAPTER_1_LEVELS.find(l => !progress[l.id]?.solved && !skipped.includes(l.id));
  return next?.index ?? CHAPTER_1_LEVELS.length;
}

export function loadCampaign(): Campaign {
  const progress = read<Campaign['progress']>('progress', {});
  const savedSkips = read<unknown>('skipped', []);
  const skipped = CHAPTER_1_LEVELS.filter(l => Array.isArray(savedSkips) &&
    savedSkips.includes(l.id) && !progress[l.id]?.solved).map(l => l.id);
  return {
    progress, skipped, unlockedIndex: frontier(progress, skipped),
    brains: read('brains', {}),
    chips: read('chips', []),
    muted: read('muted', false),
    routePreview: read('routePreview', true),
    storySeen: read('storySeen', false),
    reunionSeen: read('reunionSeen', false),
  };
}

export function saveChanges(changes: Partial<Campaign>) {
  try {
    for (const key of Object.keys(changes) as (keyof Campaign)[]) {
      localStorage.setItem('bugbrain_v2_' + key, JSON.stringify(changes[key]));
    }
  } catch {
    // The game can still be played in memory if storage is unavailable.
  }
}

export function skipLevel(campaign: Campaign, level: CanopyLevelSpec) {
  const { progress, unlockedIndex, skipped } = campaign;
  if (level.index !== unlockedIndex || level.index === CHAPTER_1_LEVELS.length || progress[level.id]?.solved) return;
  const next = [...skipped, level.id];
  return { skipped: next, unlockedIndex: frontier(progress, next) };
}

export function clearLevel(campaign: Campaign, level: CanopyLevelSpec, brain: BrainGraph, ticks: number) {
  const best = result(level, brain, ticks, campaign.progress[level.id]);
  const progress = { ...campaign.progress, [level.id]: best };
  const skipped = campaign.skipped.filter(id => id !== level.id);
  const chip = level.unlocksChip;
  const chips = chip && !campaign.chips.includes(chip) ? [...campaign.chips, chip] : campaign.chips;
  return { progress, skipped, chips, unlockedIndex: frontier(progress, skipped) };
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
  return record?.solved ? 1 + Number(!!record.parBlocksEarned) + Number(!!record.parTicksEarned) : 0;
}

export function totalStars(progress: Campaign['progress']) {
  return CHAPTER_1_LEVELS.reduce((sum, level) => sum + stars(progress[level.id]), 0);
}
