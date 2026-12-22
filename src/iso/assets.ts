import { KenneyTileId, PropId } from '../game/types';

export interface SpriteAtlas {
  tiles: Partial<Record<KenneyTileId, HTMLImageElement>>;
  props: Partial<Record<PropId, HTMLImageElement>>;
  ready: boolean;
}

const KENNEY_IDS: KenneyTileId[] = [
  'oak_branch',
  'oak_log',
  'birch_log',
  'leaf_bright',
  'leaf_mid',
  'leaf_deep',
  'leaf_lime',
  'grass_earth',
  'moss_stone',
  'dirt',
  'sand',
  'brick',
  'stone',
  'water',
  'crate',
  'dark_bark',
];

const PROP_IDS: PropId[] = [
  'twig_x',
  'twig_y',
  'oak_stump',
  'berry_sign',
  'canopy_flowers',
  'canopy_mushroom',
  'acorn_cluster',
];

let cachedAtlas: SpriteAtlas | null = null;
let loadPromise: Promise<SpriteAtlas> | null = null;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function loadSpriteAtlas(): Promise<SpriteAtlas> {
  if (cachedAtlas && cachedAtlas.ready) {
    return Promise.resolve(cachedAtlas);
  }
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const tiles: Partial<Record<KenneyTileId, HTMLImageElement>> = {};
    const props: Partial<Record<PropId, HTMLImageElement>> = {};

    await Promise.all([
      ...KENNEY_IDS.map(async (id) => {
        const img = await loadImage(`/assets/kenney/${id}.png`);
        if (img) tiles[id] = img;
      }),
      ...PROP_IDS.map(async (id) => {
        const img = await loadImage(`/assets/props/${id}.png`);
        if (img) props[id] = img;
      }),
    ]);

    cachedAtlas = { tiles, props, ready: true };
    return cachedAtlas;
  })();

  return loadPromise;
}

export function getCachedAtlas(): SpriteAtlas | null {
  return cachedAtlas;
}
