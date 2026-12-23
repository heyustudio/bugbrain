export interface PreloadItem {
  id: string;
  kind: 'font' | 'image' | 'texture' | 'scene';
  path: string;
  weight: number;
  wave: 0 | 1;
}

export interface PreloadProgress {
  loadedWeight: number;
  totalWeight: number;
  ratio: number;
  completedCount: number;
  totalCount: number;
  heroReady: boolean;
  failed: string[];
}

export function assetUrl(path: string, base: string = import.meta.env.BASE_URL): string {
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${path.replace(/^\/+/, '')}`;
}

export const PRELOAD_MANIFEST: readonly PreloadItem[] = [
  // Wave 0: Main menu backdrop & loading bar essentials (fast first paint)
  { id: 'font-lilita', kind: 'font', path: '400 24px Lilita', weight: 20, wave: 0 },
  { id: 'font-fredoka', kind: 'font', path: '400 20px Fredoka', weight: 24, wave: 0 },
  { id: 'img-grove', kind: 'image', path: 'assets/forest/grove.webp', weight: 341, wave: 0 },
  { id: 'img-grove-tall', kind: 'image', path: 'assets/forest/grove-tall.webp', weight: 270, wave: 0 },
  { id: 'img-ruby', kind: 'image', path: 'assets/forest/ruby.webp', weight: 46, wave: 0 },
  { id: 'img-aphid', kind: 'image', path: 'assets/forest/aphid.webp', weight: 17, wave: 0 },
  { id: 'img-star', kind: 'image', path: 'assets/forest/star.webp', weight: 11, wave: 0 },

  // Wave 1a: Home foreground & shared UI art
  { id: 'img-title', kind: 'image', path: 'assets/forest/title.webp', weight: 164, wave: 1 },
  { id: 'img-smile', kind: 'image', path: 'assets/forest/smile.webp', weight: 61, wave: 1 },
  { id: 'img-smile-mobile', kind: 'image', path: 'assets/forest/smile-mobile.webp', weight: 52, wave: 1 },
  { id: 'img-start', kind: 'image', path: 'assets/forest/start.webp', weight: 51, wave: 1 },
  { id: 'img-wood', kind: 'image', path: 'assets/forest/wood.webp', weight: 16, wave: 1 },
  { id: 'img-gold', kind: 'image', path: 'assets/forest/gold.webp', weight: 17, wave: 1 },
  { id: 'img-green', kind: 'image', path: 'assets/forest/green.webp', weight: 18, wave: 1 },
  { id: 'img-plaque', kind: 'image', path: 'assets/forest/plaque.webp', weight: 66, wave: 1 },
  { id: 'img-cheer', kind: 'image', path: 'assets/forest/cheer.webp', weight: 40, wave: 1 },

  // Wave 1b: The climb, storybook and playable elevations
  { id: 'img-crown-nest', kind: 'image', path: 'assets/forest/crown-nest.webp', weight: 265, wave: 1 },
  { id: 'img-oak', kind: 'image', path: 'assets/forest/oak.webp', weight: 1124, wave: 1 },
  { id: 'img-tumble', kind: 'image', path: 'assets/forest/tumble.webp', weight: 174, wave: 1 },
  { id: 'img-roots', kind: 'image', path: 'assets/forest/roots.webp', weight: 177, wave: 1 },
  { id: 'img-reunion', kind: 'image', path: 'assets/forest/reunion.webp', weight: 257, wave: 1 },
  { id: 'img-bough', kind: 'image', path: 'assets/forest/bough.webp', weight: 126, wave: 1 },
  { id: 'img-hollow', kind: 'image', path: 'assets/forest/hollow.webp', weight: 177, wave: 1 },
  { id: 'img-canopy', kind: 'image', path: 'assets/forest/canopy.webp', weight: 109, wave: 1 },
  { id: 'img-glade', kind: 'image', path: 'assets/forest/glade.webp', weight: 219, wave: 1 },
  { id: 'img-brook', kind: 'image', path: 'assets/forest/brook.webp', weight: 271, wave: 1 },
  { id: 'img-twilight', kind: 'image', path: 'assets/forest/twilight.webp', weight: 146, wave: 1 },
  { id: 'img-understory', kind: 'image', path: 'assets/forest/understory.webp', weight: 166, wave: 1 },

  // Wave 1c: Circuit board & sensor symbols
  { id: 'img-board', kind: 'image', path: 'assets/forest/board.webp', weight: 175, wave: 1 },
  { id: 'img-hand', kind: 'image', path: 'assets/forest/hand.webp', weight: 12, wave: 1 },
  { id: 'img-hawk', kind: 'image', path: 'assets/forest/hawk.webp', weight: 46, wave: 1 },
  { id: 'img-dew', kind: 'image', path: 'assets/forest/dew.webp', weight: 7, wave: 1 },
  { id: 'img-berry', kind: 'image', path: 'assets/forest/berry.webp', weight: 16, wave: 1 },
  { id: 'img-bolt', kind: 'image', path: 'assets/forest/bolt.webp', weight: 14, wave: 1 },

  // Wave 1d: 3D scene engine & bark/heartwood textures
  { id: 'tex-heartwood', kind: 'texture', path: 'assets/forest/heartwood.webp', weight: 112, wave: 1 },
  { id: 'tex-bark', kind: 'texture', path: 'assets/forest/bark.webp', weight: 108, wave: 1 },
  { id: 'mod-scene', kind: 'scene', path: 'iso/scene', weight: 580, wave: 1 },
] as const;

// Retain decoded image elements so browsers keep them hot in memory across screens.
const retainedImages = new Map<string, HTMLImageElement>();

let sceneModulePromise: Promise<typeof import('./iso/scene')> | undefined;

export function loadSceneModule(): Promise<typeof import('./iso/scene')> {
  sceneModulePromise ??= import('./iso/scene').catch(err => {
    sceneModulePromise = undefined;
    throw err;
  });
  return sceneModulePromise;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      value => { globalThis.clearTimeout(timer); resolve(value); },
      err => { globalThis.clearTimeout(timer); reject(err); },
    );
  });
}

function loadImage(path: string, anonymous: boolean): Promise<void> {
  const url = assetUrl(path);
  const cacheKey = `${anonymous ? 'cors:' : 'std:'}${url}`;
  const existing = retainedImages.get(cacheKey);
  if (existing?.complete && existing.naturalWidth > 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const img = new Image();
    if (anonymous) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      retainedImages.set(cacheKey, img);
      if (typeof img.decode === 'function') {
        img.decode().catch(() => undefined).then(() => resolve());
      } else {
        resolve();
      }
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function loadFont(descriptor: string): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve();
  return document.fonts.load(descriptor).then(() => undefined);
}

export type ItemLoader = (item: PreloadItem) => Promise<void>;

export const defaultItemLoader: ItemLoader = (item) => {
  switch (item.kind) {
    case 'font': return loadFont(item.path);
    case 'image': return loadImage(item.path, false);
    case 'texture': return loadImage(item.path, true);
    case 'scene': return loadSceneModule().then(() => undefined);
  }
};

export interface PreloadOptions {
  items?: readonly PreloadItem[];
  loader?: ItemLoader;
  concurrency?: number;
  timeoutMs?: number;
  onProgress?: (progress: PreloadProgress) => void;
}

export async function preloadAllAssets(options: PreloadOptions = {}): Promise<PreloadProgress> {
  const items = options.items ?? PRELOAD_MANIFEST;
  const loader = options.loader ?? defaultItemLoader;
  const concurrency = Math.max(1, options.concurrency ?? 6);
  const timeoutMs = options.timeoutMs ?? 12000;
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  const failed: string[] = [];

  let loadedWeight = 0;
  let completedCount = 0;
  let heroReady = false;

  const snapshot = (): PreloadProgress => ({
    loadedWeight,
    totalWeight,
    ratio: totalWeight > 0 ? Math.min(1, loadedWeight / totalWeight) : 1,
    completedCount,
    totalCount: items.length,
    heroReady,
    failed: [...failed],
  });

  const emit = () => options.onProgress?.(snapshot());
  emit();

  async function runBatch(batch: PreloadItem[]) {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, batch.length) }, async () => {
      while (cursor < batch.length) {
        const item = batch[cursor++];
        try {
          await withTimeout(loader(item), timeoutMs);
        } catch {
          failed.push(item.id);
        }
        loadedWeight += item.weight;
        completedCount += 1;
        emit();
      }
    });
    await Promise.all(workers);
  }

  const wave0 = items.filter(item => item.wave === 0);
  const wave1 = items.filter(item => item.wave === 1);

  if (wave0.length) await runBatch(wave0);
  heroReady = true;
  emit();

  if (wave1.length) await runBatch(wave1);

  const finalState = snapshot();
  options.onProgress?.(finalState);
  return finalState;
}
