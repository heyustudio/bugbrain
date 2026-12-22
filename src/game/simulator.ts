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
  DeckTile,
  Direction,
  HawkPatrol,
} from './types';

function tileKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

export function buildDeckMap(level: CanopyLevelSpec): Map<string, DeckTile> {
  const map = new Map<string, DeckTile>();
  for (const t of level.deck) {
    map.set(tileKey(t.gx, t.gy), t);
  }
  return map;
}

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

function tileStrength(tile: DeckTile | undefined): number {
  if (!tile) return 0;
  if (tile.kind === 'branch' || tile.kind === 'trunk') return 2;
  if (tile.kind === 'twig_x' || tile.kind === 'twig_y') return 1;
  return 0; // stump is blocked
}

export function sampleSensors(
  level: CanopyLevelSpec,
  deckMap: Map<string, DeckTile>,
  gx: number,
  gy: number,
  dir: Direction,
  tick: number,
): Record<string, number> {
  const fwd = DIR_VECTORS[dir];
  const leftDir = ((dir + 3) % 4) as Direction;
  const rightDir = ((dir + 1) % 4) as Direction;
  const lVec = DIR_VECTORS[leftDir];
  const rVec = DIR_VECTORS[rightDir];

  const aheadTile = deckMap.get(tileKey(gx + fwd.dx, gy + fwd.dy));
  const leftTile = deckMap.get(tileKey(gx + lVec.dx, gy + lVec.dy));
  const rightTile = deckMap.get(tileKey(gx + rVec.dx, gy + rVec.dy));

  const underHawk = isTileUnderHawk(level, gx, gy, tick);
  const onBerry = level.berrySigns.some((b) => b.gx === gx && b.gy === gy);

  return {
    branchAhead: tileStrength(aheadTile),
    branchL: tileStrength(leftTile),
    branchR: tileStrength(rightTile),
    bumpNose: aheadTile?.kind === 'stump' ? 1 : 0,
    skyShadow: underHawk ? 1 : 0,
    berrySign: onBerry ? 1 : 0,
  };
}

export function createInitialWorldState(level: CanopyLevelSpec): CanopyWorldState {
  const deckMap = buildDeckMap(level);
  const { gx, gy, dir } = level.start;
  const sensors = sampleSensors(level, deckMap, gx, gy, dir, 0);

  return {
    tick: 0,
    status: 'ready',
    failReason: null,
    statusMessage: null,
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
    ateAphidThisTick: false,
  };
}

export function stepCanopyWorld(
  level: CanopyLevelSpec,
  brain: BrainGraph,
  world: CanopyWorldState,
  brainState: BrainRuntimeState,
): { nextWorld: CanopyWorldState; nextBrainState: BrainRuntimeState } {
  if (world.status === 'won' || world.status === 'failed') {
    return { nextWorld: world, nextBrainState: brainState };
  }

  const deckMap = buildDeckMap(level);
  const curGx = world.ladybug.gx;
  const curGy = world.ladybug.gy;
  const curDir = world.ladybug.dir;

  // Sample sensors at current pose & tick
  const sensors = sampleSensors(level, deckMap, curGx, curGy, curDir, world.tick);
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
  let statusMessage: string | null = null;
  let snappedTwig: { gx: number; gy: number } | undefined = undefined;

  const attemptingAction =
    (turnLOn && !turnROn) || (turnROn && !turnLOn) || walkOn;

  // Hawk check: moving or turning while under the hawk's shadow gets spotted!
  if (sensors.skyShadow === 1) {
    if (attemptingAction) {
      status = 'failed';
      failReason = 'hawk';
      action = 'caught';
      statusMessage =
        'Spotted by the hawk! Use a -2 wire from Sky Shadow to freeze while the shadow passes.';
    } else {
      action = 'freeze';
      tucked = true;
      statusMessage = 'Tucked safely under the hawk shadow!';
    }
  } else if (turnLOn && !turnROn) {
    nextDir = ((curDir + 3) % 4) as Direction;
    action = 'turnL';
  } else if (turnROn && !turnLOn) {
    nextDir = ((curDir + 1) % 4) as Direction;
    action = 'turnR';
  } else if (walkOn) {
    const vec = DIR_VECTORS[curDir];
    const targetGx = curGx + vec.dx;
    const targetGy = curGy + vec.dy;
    const targetTile = deckMap.get(tileKey(targetGx, targetGy));

    if (!targetTile) {
      nextGx = targetGx;
      nextGy = targetGy;
      action = 'fall';
      status = 'failed';
      failReason = 'fall';
      statusMessage = 'Whoops! Stepped off the branch into open sky.';
    } else if (targetTile.kind === 'stump') {
      action = 'bonk';
      statusMessage = 'Bonk! Mossy oak stump blocking the path ahead.';
    } else if (targetTile.kind === 'twig_x' || targetTile.kind === 'twig_y') {
      nextGx = targetGx;
      nextGy = targetGy;
      action = 'fall';
      status = 'failed';
      failReason = 'twig';
      snappedTwig = { gx: targetGx, gy: targetGy };
      statusMessage =
        'Snap! That flimsy twig (1) broke! Use a Neuron (Threshold ≥ 2) to stay on sturdy oak (2).';
    } else {
      nextGx = targetGx;
      nextGy = targetGy;
      action = 'walk';
    }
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
  const nextSensors = sampleSensors(level, deckMap, nextGx, nextGy, nextDir, nextTick);
  const berryTriggered = nextSensors.berrySign === 1 && !sensors.berrySign;
  if (berryTriggered && status !== 'failed') {
    statusMessage = 'Ruby Berry Sign spotted! Hold that memory across the bridge!';
  }

  // Win & settle evaluation
  let settleCount = world.settleCount;
  if (status !== 'failed') {
    const allEaten = eatenAphidIds.length >= level.aphids.length;
    if (allEaten) {
      if (level.settleTicksAfterWin <= 0) {
        status = 'won';
        statusMessage = 'All aphids munched! Canopy cleared!';
      } else {
        settleCount += 1;
        if (settleCount >= level.settleTicksAfterWin) {
          status = 'won';
          statusMessage = 'All aphids munched and safely perched!';
        }
      }
    } else if (nextTick >= level.maxTicks) {
      status = 'failed';
      failReason = 'timeout';
      statusMessage = `Ran out of time (${level.maxTicks} ticks) with ${level.aphids.length - eatenAphidIds.length} aphid(s) left.`;
    }
  }

  const nextWorld: CanopyWorldState = {
    tick: nextTick,
    status,
    failReason,
    statusMessage,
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
    ateAphidThisTick,
    snappedTwig,
  };

  return { nextWorld, nextBrainState };
}

/** Runs an entire headless simulation to completion (for tests & instant validation) */
export function runCanopySimulation(
  level: CanopyLevelSpec,
  brain: BrainGraph,
): { finalWorld: CanopyWorldState; history: CanopyWorldState[] } {
  let world = createInitialWorldState(level);
  let brainState = createBrainState(brain);
  const history: CanopyWorldState[] = [world];

  for (let i = 0; i < level.maxTicks + 4; i++) {
    if (world.status === 'won' || world.status === 'failed') break;
    const res = stepCanopyWorld(level, brain, world, brainState);
    world = res.nextWorld;
    brainState = res.nextBrainState;
    history.push(world);
  }

  return { finalWorld: world, history };
}
