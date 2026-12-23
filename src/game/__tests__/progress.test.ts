import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAPTER_1_LEVELS as levels } from '../levels';
import { clearLevel, loadCampaign, saveChanges, skipLevel, totalStars } from '../progress';

describe('Climbing Home saves', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('keeps the six original star records without unlocking unplayed lessons', () => {
    const ids = ['ch1_lv1_full_steam', 'ch1_lv2_not_so_fast', 'ch1_lv3_eye_in_sky',
      'ch1_lv4_turn_better', 'ch1_lv5_new_directions', 'ch1_lv6_canopy_explorer'];
    const progress = Object.fromEntries(ids.map((id, i) => [id, {
      solved: true, bestBlocks: 1, bestTicks: 9, parBlocksEarned: true, parTicksEarned: i % 2 === 0,
    }]));
    localStorage.setItem('bugbrain_v2_progress', JSON.stringify(progress));
    localStorage.setItem('bugbrain_v2_muted', 'true');
    const saved = loadCampaign();
    expect(saved).toMatchObject({ progress, muted: true, unlockedIndex: 2, storySeen: false, reunionSeen: false });
    expect(totalStars(saved.progress)).toBe(15);
    saveChanges(skipLevel(saved, levels[1])!);
    expect(loadCampaign().unlockedIndex).toBe(3);
    saveChanges(clearLevel(loadCampaign(), levels[2], levels[2].hintSolution, 7));
    expect(loadCampaign().unlockedIndex).toBe(5);
    saveChanges(clearLevel(loadCampaign(), levels[4], levels[4].hintSolution, 7));
    saveChanges(clearLevel(loadCampaign(), levels[5], levels[5].hintSolution, 10));
    expect(loadCampaign().unlockedIndex).toBe(8);
  });

  it('saves skipped stops without stars, then clears them without moving Ruby back', () => {
    const [first, second] = levels;
    const fresh = loadCampaign();
    expect(fresh.unlockedIndex).toBe(1);
    expect(skipLevel(fresh, second)).toBeUndefined();
    saveChanges({ ...skipLevel(fresh, first), storySeen: true });
    const passed = loadCampaign();
    expect(passed).toMatchObject({ unlockedIndex: 2, skipped: [first.id], storySeen: true });
    expect(totalStars(passed.progress)).toBe(0);
    expect(skipLevel(passed, first)).toBeUndefined();
    saveChanges(clearLevel(passed, second, second.hintSolution, second.par.maxTicks));
    saveChanges(clearLevel(loadCampaign(), first, first.hintSolution, first.par.maxTicks));
    expect(loadCampaign()).toMatchObject({ unlockedIndex: 3, skipped: [] });
    expect(totalStars(loadCampaign().progress)).toBe(6);
  });

  it('opens each branch in order, caps the tree at the nest and remembers the reunion', () => {
    for (const level of levels) {
      const campaign = loadCampaign();
      expect(campaign.unlockedIndex).toBe(level.index);
      if (level.nest) expect(skipLevel(campaign, level)).toBeUndefined();
      saveChanges(clearLevel(campaign, level, level.hintSolution, level.par.maxTicks + (level.speedSolution ? 10 : 0)));
      if (level.speedSolution) {
        saveChanges(clearLevel(loadCampaign(), level, level.speedSolution, level.par.maxTicks));
      }
    }
    expect(totalStars(loadCampaign().progress)).toBe(60);
    expect(loadCampaign()).toMatchObject({ unlockedIndex: 20, reunionSeen: false });
    saveChanges({ reunionSeen: true });
    expect(loadCampaign().reunionSeen).toBe(true);
  });
});
