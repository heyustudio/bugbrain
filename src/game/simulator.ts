import {
  BrainRuntimeState,
  createBrainState,
  stepBrain,
} from '../engine/brain';
import { BrainGraph } from '../engine/types';
import {
  CanopyLevelSpec,
  CanopyWorldState,
  DIR_VECTORS,
  Direction,
  HawkPatrol,
} from './types';

import { compileTerrain, Terrain } from './terrain';

/**
 * Evaluates a hawk's shadow center in continuous grid space at time `t` (ticks).
 * Returns null while the hawk is looping off-stage between passes.
 */
export function getHawkPosition(
  hawk: HawkPatrol,
  t: number,
): { gx: number; gy: number; progress: number; visible: boolean } {
  const raw = ((t + hawk.phaseOffset) % hawk.periodTicks + hawk.periodTicks) % hawk.periodTicks;
  const u = raw / hawk.periodTicks;
  // Active sweep over canopy occupies [0, 0.78]; brief rest off-screen on (0.78, 1.0)
  const sweepSpan = 0.78;
  if (u <= sweepSpan) {
    const p = u / sweepSpan;
    return {
      gx: hawk.from.gx + (hawk.to.gx - hawk.from.gx) * p,
      gy: hawk.from.gy + (hawk.to.gy - hawk.from.gy) * p,
      progress: p,
      visible: true,
    };
  }
  return {
    gx: hawk.to.gx + 8,
    gy: hawk.to.gy + 8,
    progress: 1,
    visible: false,
  };
}

export function isTileUnderHawk(
  level: CanopyLevelSpec,
  gx: number,
  gy: number,
  tick: number,
): boolean {
  for (const hawk of level.hawks) {
    const pos = getHawkPosition(hawk, tick);
    if (!pos.visible) continue;
    const dist = Math.hypot(pos.gx - gx, pos.gy - gy);
    if (dist <= hawk.shadowRadius) {
      return true;
    }
  }
  return false;
}

export function sampleSensors(
  level: CanopyLevelSpec,
  terrain: Terrain,
  gx: number,
  gy: number,
  dir: Direction,
  tick: number,
): Record<string, number> {
  const pose = { gx, gy };
  return {
    branchAhead: terrain.exit(pose, dir) === 'solid' ? 1 : 0,
    branchL: terrain.exit(pose, ((dir + 3) % 4) as Direction) === 'solid' ? 1 : 0,
    branchR: terrain.exit(pose, ((dir + 1) % 4) as Direction) === 'solid' ? 1 : 0,
    skyShadow: isTileUnderHawk(level, gx, gy, tick) ? 1 : 0,
    berrySign: level.berrySigns.some(b => b.gx === gx && b.gy === gy) ? 1 : 0,
    dewSign: level.dewSigns.some(d => d.gx === gx && d.gy === gy) ? 1 : 0,
  };
}

export function createInitialWorldState(level: CanopyLevelSpec, terrain = compileTerrain(level)): CanopyWorldState {
  const { gx, gy, dir } = level.start;
  const sensors = sampleSensors(level, terrain, gx, gy, dir, 0);

  return {
    tick: 0,
    status: 'ready',
    failReason: null,
    ladybug: {
      gx,
      gy,
      prevGx: gx,
      prevGy: gy,
      dir,
      prevDir: dir,
      action: 'idle',
      tucked: false,
    },
    eatenAphidIds: [],
    settleCount: 0,
    sensors,
    trace: undefined,
    berryTriggered: false,
    dewTriggered: false,
    ateAphidThisTick: false,
  };
}

export function stepCanopyWorld(
  level: CanopyLevelSpec,
  brain: BrainGraph,
  world: CanopyWorldState,
  brainState: BrainRuntimeState,
  terrain = compileTerrain(level),
): { nextWorld: CanopyWorldState; nextBrainState: BrainRuntimeState } {
  if (world.status === 'won' || world.status === 'failed') {
    return { nextWorld: world, nextBrainState: brainState };
  }

  const curGx = world.ladybug.gx;
  const curGy = world.ladybug.gy;
  const curDir = world.ladybug.dir;

  // Sample sensors at current pose & tick
  const sensors = sampleSensors(level, terrain, curGx, curGy, curDir, world.tick);
  const { nextState: nextBrainState, trace } = stepBrain(brain, brainState, sensors);

  const walkOn = (trace.outputs.walk ?? 0) >= 1;
  const turnLOn = (trace.outputs.turnL ?? 0) >= 1;
  const turnROn = (trace.outputs.turnR ?? 0) >= 1;

  let nextGx = curGx;
  let nextGy = curGy;
  let nextDir = curDir;
  let action: CanopyWorldState['ladybug']['action'] = 'idle';
  let tucked = false;
  let status: CanopyWorldState['status'] = 'running';
  let failReason: CanopyWorldState['failReason'] = null;

  const attemptingAction =
    walkOn || (turnLOn && !turnROn) || (turnROn && !turnLOn);

  // Hawk check: moving or turning while under the hawk's shadow gets spotted!
  if (sensors.skyShadow === 1) {
    if (attemptingAction) {
      status = 'failed';
      failReason = 'hawk';
      action = 'caught';
    } else {
      action = 'freeze';
      tucked = true;
    }
  } else if (walkOn) {
    const vec = DIR_VECTORS[curDir];
    const targetGx = curGx + vec.dx;
    const targetGy = curGy + vec.dy;
    const exit = terrain.exit(world.ladybug, curDir);

    if (exit === 'edge') {
      nextGx = targetGx;
      nextGy = targetGy;
      action = 'fall';
      status = 'failed';
      failReason = 'fall';
    } else {
      nextGx = targetGx;
      nextGy = targetGy;
      action = 'walk';
    }
  } else if (turnLOn && !turnROn) {
    nextDir = ((curDir + 3) % 4) as Direction;
    action = 'turnL';
  } else if (turnROn && !turnLOn) {
    nextDir = ((curDir + 1) % 4) as Direction;
    action = 'turnR';
  }

  // Eat any aphid on the new tile
  const eatenSet = new Set(world.eatenAphidIds);
  let ateAphidThisTick = false;
  if (status !== 'failed') {
    for (const aphid of level.aphids) {
      if (!eatenSet.has(aphid.id) && aphid.gx === nextGx && aphid.gy === nextGy) {
        eatenSet.add(aphid.id);
        ateAphidThisTick = true;
      }
    }
  }
  const eatenAphidIds = Array.from(eatenSet);

  const nextTick = world.tick + 1;
  const nextSensors = sampleSensors(level, terrain, nextGx, nextGy, nextDir, nextTick);
  const berryTriggered = nextSensors.berrySign === 1 && !sensors.berrySign;
  const dewTriggered = nextSensors.dewSign === 1 && !sensors.dewSign;

  // Win & settle evaluation
  let settleCount = world.settleCount;
  if (status !== 'failed') {
    const allEaten = eatenAphidIds.length >= level.aphids.length;
    if (allEaten) {
      if (level.settleTicksAfterWin <= 0) {
        status = 'won';
      } else {
        settleCount += 1;
        if (settleCount >= level.settleTicksAfterWin) {
          status = 'won';
        }
      }
    } else if (nextTick >= level.maxTicks) {
      status = 'failed';
      failReason = 'timeout';
    }
  }

  const nextWorld: CanopyWorldState = {
    tick: nextTick,
    status,
    failReason,
    ladybug: {
      gx: nextGx,
      gy: nextGy,
      prevGx: curGx,
      prevGy: curGy,
      dir: nextDir,
      prevDir: curDir,
      action,
      tucked,
    },
    eatenAphidIds,
    settleCount,
    sensors: nextSensors,
    trace,
    berryTriggered,
    dewTriggered,
    ateAphidThisTick,
  };

  return { nextWorld, nextBrainState };
}

/** Runs an entire headless simulation to completion (for tests & instant validation) */
export function runCanopySimulation(
  level: CanopyLevelSpec,
  brain: BrainGraph,
): { finalWorld: CanopyWorldState; history: CanopyWorldState[] } {
  const terrain = compileTerrain(level);
  let world = createInitialWorldState(level, terrain);
  let brainState = createBrainState(brain);
  const history: CanopyWorldState[] = [world];

  for (let i = 0; i < level.maxTicks + 4; i++) {
    if (world.status === 'won' || world.status === 'failed') break;
    const res = stepCanopyWorld(level, brain, world, brainState, terrain);
    world = res.nextWorld;
    brainState = res.nextBrainState;
    history.push(world);
  }

  return { finalWorld: world, history };
}

// Keep one lap of a repeating failure. Inspect the whole route first so a
// pause under an owl or a change of memory can never cut a solution short.
export function playback(level: CanopyLevelSpec, brain: BrainGraph): CanopyWorldState[] {
  const { history, finalWorld } = runCanopySimulation(level, brain);
  if (finalWorld.failReason !== 'timeout') return history;
  let stop = 3;
  for (const { tick, ladybug } of history) {
    if (ladybug.gx !== ladybug.prevGx || ladybug.gy !== ladybug.prevGy || ladybug.dir !== ladybug.prevDir) {
      stop = tick + 3;
    }
  }
  const frames = history.map(w => JSON.stringify([
    w.ladybug, w.eatenAphidIds.length, w.trace?.nodeValues, w.sensors.skyShadow,
  ]));
  for (let period = 2; period * 2 <= frames.length; period++) {
    let repeat = frames.length;
    while (repeat > period && frames[repeat - 1] === frames[repeat - 1 - period]) repeat--;
    if (frames.length - repeat >= period) stop = Math.min(stop, repeat + 1);
  }
  if (stop >= finalWorld.tick) return history;
  return [...history.slice(0, stop), { ...history[stop], status: 'failed', failReason: 'timeout' }];
}
