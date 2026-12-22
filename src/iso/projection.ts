export const TILE_W = 111;
export const TILE_H = 128;

// Slight 0.3px overlap prevents subpixel background hairline seams between adjacent Kenney PNG blocks
export const STEP_X = 55.25;
export const STEP_Y = 31.85;
export const STEP_Z = 63.6;

export interface IsoPoint {
  x: number;
  y: number;
}

/**
 * Projects 3D isometric grid coordinates (gx, gy, gz) to 2D canvas world coordinates.
 * Returns the screen position of the TOP DIAMOND CENTER of block (gx, gy, gz).
 * +gx -> down-right (East)
 * +gy -> down-left (South)
 * +gz -> straight up (Height)
 */
export function gridToIso(gx: number, gy: number, gz = 0): IsoPoint {
  return {
    x: (gx - gy) * STEP_X,
    y: (gx + gy) * STEP_Y - gz * STEP_Z,
  };
}

/**
 * Returns the 4 isometric diamond vertices of a tile's top face centered at (cx, cy).
 */
export function getTopDiamond(cx: number, cy: number, inset = 0): IsoPoint[] {
  const hw = STEP_X - inset;
  const hh = STEP_Y - inset * (STEP_Y / STEP_X);
  return [
    { x: cx, y: cy - hh }, // North (top)
    { x: cx + hw, y: cy }, // East (right)
    { x: cx, y: cy + hh }, // South (bottom)
    { x: cx - hw, y: cy }, // West (left)
  ];
}

/**
 * Maps a discrete facing Direction (0=E, 1=S, 2=W, 3=N) to 2D screen angle in radians.
 */
export function dirToScreenAngle(dir: number): number {
  const norm = ((dir % 4) + 4) % 4;
  // E (+gx): (+STEP_X, +STEP_Y) -> ~+30°
  // S (+gy): (-STEP_X, +STEP_Y) -> ~+150°
  // W (-gx): (-STEP_X, -STEP_Y) -> ~-150°
  // N (-gy): (+STEP_X, -STEP_Y) -> ~-30°
  const angles = [
    Math.atan2(STEP_Y, STEP_X),
    Math.atan2(STEP_Y, -STEP_X),
    Math.atan2(-STEP_Y, -STEP_X),
    Math.atan2(-STEP_Y, STEP_X),
  ];
  const i0 = Math.floor(norm) % 4;
  const i1 = (i0 + 1) % 4;
  const frac = norm - Math.floor(norm);
  if (frac < 0.001) return angles[i0];
  let diff = angles[i1] - angles[i0];
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return angles[i0] + diff * frac;
}

/** Shortest directional interpolation between two discrete directions (0..3) */
export function lerpDir(prevDir: number, nextDir: number, t: number): number {
  let diff = nextDir - prevDir;
  if (diff > 2) diff -= 4;
  if (diff < -2) diff += 4;
  return prevDir + diff * t;
}
