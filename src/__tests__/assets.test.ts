import { describe, expect, it } from 'vitest';
import { assetUrl, PRELOAD_MANIFEST, preloadAllAssets, PreloadItem, PreloadProgress } from '../assets';
import { CHAPTER_1_LEVELS } from '../game/levels';

describe('assets & preloader', () => {
  it('resolves asset URLs cleanly across root, relative, and subpath bases', () => {
    expect(assetUrl('assets/forest/ruby.webp', '/')).toBe('/assets/forest/ruby.webp');
    expect(assetUrl('/assets/forest/ruby.webp', '/')).toBe('/assets/forest/ruby.webp');
    expect(assetUrl('assets/forest/ruby.webp', './')).toBe('./assets/forest/ruby.webp');
    expect(assetUrl('/assets/forest/ruby.webp', '/bugbrain/')).toBe(
      '/bugbrain/assets/forest/ruby.webp',
    );
    expect(assetUrl('assets/forest/ruby.webp', '/bugbrain')).toBe(
      '/bugbrain/assets/forest/ruby.webp',
    );
  });

  it('includes unique asset entries and covers every level scenery backdrop', () => {
    const ids = new Set(PRELOAD_MANIFEST.map(item => item.id));
    expect(ids.size).toBe(PRELOAD_MANIFEST.length);

    const paths = new Set(PRELOAD_MANIFEST.map(item => item.path));
    for (const level of CHAPTER_1_LEVELS) {
      expect(paths.has(`assets/forest/${level.scenery}.webp`)).toBe(true);
    }
    expect(paths.has('assets/forest/grove.webp')).toBe(true);
    expect(paths.has('assets/forest/grove-tall.webp')).toBe(true);
    expect(paths.has('assets/forest/heartwood.webp')).toBe(true);
    expect(paths.has('assets/forest/bark.webp')).toBe(true);
    expect(paths.has('assets/forest/hand.webp')).toBe(true);
    expect(PRELOAD_MANIFEST.some(item => item.kind === 'scene')).toBe(true);
  });

  it('loads wave 0 before wave 1 and reports monotonic weighted progress to 100%', async () => {
    const items: PreloadItem[] = [
      { id: 'hero-a', kind: 'image', path: 'a.webp', weight: 10, wave: 0 },
      { id: 'hero-b', kind: 'image', path: 'b.webp', weight: 10, wave: 0 },
      { id: 'world-a', kind: 'image', path: 'c.webp', weight: 30, wave: 1 },
      { id: 'world-b', kind: 'scene', path: 'scene', weight: 50, wave: 1 },
    ];
    const order: string[] = [];
    const updates: PreloadProgress[] = [];

    const final = await preloadAllAssets({
      items,
      concurrency: 2,
      loader: async item => {
        order.push(item.id);
      },
      onProgress: snapshot => updates.push(snapshot),
    });

    expect(order.slice(0, 2).sort()).toEqual(['hero-a', 'hero-b']);
    expect(order.slice(2).sort()).toEqual(['world-a', 'world-b']);
    expect(final.ratio).toBe(1);
    expect(final.completedCount).toBe(4);
    expect(final.heroReady).toBe(true);
    expect(final.failed).toEqual([]);

    for (let i = 1; i < updates.length; i++) {
      expect(updates[i].ratio).toBeGreaterThanOrEqual(updates[i - 1].ratio);
    }
  });

  it('never hangs when an asset fails or times out', async () => {
    const items: PreloadItem[] = [
      { id: 'ok', kind: 'image', path: 'ok.webp', weight: 40, wave: 0 },
      { id: 'broken', kind: 'image', path: 'broken.webp', weight: 30, wave: 1 },
      { id: 'slow', kind: 'image', path: 'slow.webp', weight: 30, wave: 1 },
    ];

    const final = await preloadAllAssets({
      items,
      timeoutMs: 30,
      loader: async item => {
        if (item.id === 'broken') throw new Error('404');
        if (item.id === 'slow') return new Promise(() => undefined);
      },
    });

    expect(final.ratio).toBe(1);
    expect(final.completedCount).toBe(3);
    expect(final.failed.sort()).toEqual(['broken', 'slow']);
  });
});
