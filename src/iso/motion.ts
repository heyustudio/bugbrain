import { HALF_CELL } from '../game/terrain';
import { CanopyWorldState, GridPoint } from '../game/types';

export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export function smooth(x: number) {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const fallTime = 950;
export const catchTime = 960;
export const snapTime = fallTime * .46;
export const biteTime = .56;

// Terminal animations can finish after playback stops. Seeking should
// land at their final pose even at 4x speed.
export function animationDuration(world: CanopyWorldState, tickMs: number) {
  if (world.ladybug.action === 'fall') return fallTime;
  if (world.ladybug.action === 'caught') return catchTime;
  return tickMs;
}

export function contact(world: CanopyWorldState): GridPoint {
  const bug = world.ladybug;
  // The first foot lands on the weak branch at the destination cell. On a
  // bare edge the last supported position is exactly halfway to that cell.
  const progress = world.failReason === 'fall' ? HALF_CELL : 1;
  return { gx: lerp(bug.prevGx, bug.gx, progress), gy: lerp(bug.prevGy, bug.gy, progress) };
}

export function movement(world: CanopyWorldState, elapsed: number, tickMs: number) {
  const bug = world.ladybug;
  const fall = bug.action === 'fall';
  const t = clamp01(elapsed / animationDuration(world, tickMs));
  const turn = bug.action === 'turnL' ? -1 : bug.action === 'turnR' ? 1 : 0;
  const bonk = bug.action === 'bonk' ? Math.sin(Math.PI * t) : 0;
  const stride = fall ? smooth(t / .41) : turn ? smooth(t) : t - Math.sin(2 * Math.PI * t) * .042;
  const drop = fall ? clamp01((elapsed - snapTime) / (fallTime - snapTime)) : 0;
  const destination = contact(world);
  const startHeading = -bug.prevDir * Math.PI / 2;
  const rotation = -turn * Math.PI / 2;
  const beyond = drop * (world.snappedTwig ? .14 : .34);
  const x = lerp(bug.prevGx, destination.gx, stride) + beyond * Math.cos(startHeading);
  const z = lerp(bug.prevGy, destination.gy, stride) - beyond * Math.sin(startHeading);
  const sag = world.snappedTwig ? .084 * smooth((t - .32) / .14) : 0;
  return {
    t, x, z, y: -(1 - HALF_CELL) * Math.sin(sag) - 4.6 * drop * drop, heading: startHeading + rotation * stride,
    turn, stride, bonk, drop, rotation, startHeading, destination,
    breakAngle: world.snappedTwig ? sag + 1.95 * smooth(drop * 1.7) : 0,
  };
}

// Alternate front + rear on one side with middle on the other. During the
// support half of each beat the foot has a constant world position.
export function footPhase(progress: number, tripod: number, beats: number) {
  const beat = progress * beats;
  const i = Math.min(Math.floor(beat), beats - 1);
  const active = i % 2 === tripod;
  const swing = active ? i : i - 1;
  const a = swing < 2 ? 0 : (swing - .5) / beats;
  const b = swing < 0 ? 0 : swing >= beats - 2 ? 1 : (swing + 1.5) / beats;
  const phase = active ? beat - i : 1;
  return { travel: lerp(a, b, smooth(phase)), lift: active ? Math.sin(Math.PI * phase) : 0 };
}
