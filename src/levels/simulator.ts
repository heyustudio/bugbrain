import { computeTopoSchedule, createInitialRuntime, evaluateColony, stepSingleBug } from '../engine/brain';
import { BrainGraph, SignalValue, toScalar } from '../engine/types';
import {
  CaseRunResult,
  ColonyTestCase,
  InspectionTestCase,
  LevelSpec,
  LevelValidationResult,
  PourTestCase,
  SimulationFrame,
  WalkTestCase,
  countPlacedBlocks,
} from './types';

function runWalkCase(brain: BrainGraph, tc: WalkTestCase): CaseRunResult {
  const schedule = computeTopoSchedule(brain);
  let rt = createInitialRuntime();
  let bugSlot = 0;
  const eaten = new Set<number>();
  const frames: SimulationFrame[] = [];

  const totalAphids = tc.tiles.filter((t) => t.hasAphid).length;
  const goalSlot = tc.tiles.findIndex((t) => t.kind === 'goal');

  // Frame 0: initial starting posture before tick 0 executes
  frames.push({
    tick: 0,
    bugSlot,
    eatenSlots: [],
    hawkActive: tc.hawkTicks.includes(0),
    bugState: 'idle',
    statusMessage: 'Ready on the branch.',
  });

  for (let tick = 1; tick <= tc.maxTicks; tick++) {
    const hawkActive = tc.hawkTicks.includes(tick);
    const nextTile = tc.tiles[bugSlot + 1];
    let branchAhead = 0;
    if (nextTile) {
      if (nextTile.kind === 'sturdy' || nextTile.kind === 'goal' || nextTile.kind === 'start') {
        branchAhead = 2;
      } else if (nextTile.kind === 'flimsy') {
        branchAhead = 1;
      } else {
        branchAhead = 0;
      }
    }

    const inputs: Record<string, SignalValue> = {
      branchAhead,
      skyShadow: hawkActive ? 2 : 0,
    };

    const { trace, nextRuntime } = stepSingleBug(brain, rt, inputs, schedule);
    rt = nextRuntime;

    const walkSignal = toScalar(trace.outputs.walk);
    const wantsWalk = walkSignal >= 1.0;

    if (wantsWalk && hawkActive) {
      frames.push({
        tick,
        bugSlot,
        eatenSlots: [...eaten],
        hawkActive: true,
        bugState: 'caught',
        trace,
        statusMessage: 'Swooped by the hawk! Freeze when Sky Shadow triggers.',
      });
      return {
        caseId: tc.id,
        caseName: tc.name,
        passed: false,
        failureReason: 'Our ladybug moved under the hawk shadow and was audited by nature.',
        frames,
      };
    }

    if (wantsWalk) {
      const targetSlot = bugSlot + 1;
      const targetTile = tc.tiles[targetSlot];
      if (!targetTile || targetTile.kind === 'gap' || targetTile.kind === 'flimsy') {
        frames.push({
          tick,
          bugSlot: targetSlot,
          eatenSlots: [...eaten],
          hawkActive,
          bugState: 'fell',
          trace,
          statusMessage:
            targetTile?.kind === 'flimsy'
              ? 'Flimsy twig snapped! Only step onto sturdy bark (signal 2).'
              : 'Walked right off the branch!',
        });
        return {
          caseId: tc.id,
          caseName: tc.name,
          passed: false,
          failureReason:
            targetTile?.kind === 'flimsy'
              ? 'The flimsy twig snapped! Set a Neuron threshold of 2 so flimsy twigs (1) don’t trigger Walk.'
              : 'Our ladybug has transitioned into an airborne role.',
          frames,
        };
      }

      bugSlot = targetSlot;
      if (targetTile.hasAphid) {
        eaten.add(bugSlot);
      }
    }

    const atGoal = bugSlot === goalSlot && eaten.size === totalAphids;
    frames.push({
      tick,
      bugSlot,
      eatenSlots: [...eaten],
      hawkActive,
      bugState: wantsWalk ? 'walking' : atGoal ? 'victory' : 'stopped',
      trace,
      statusMessage: hawkActive
        ? 'Hawk overhead — staying still!'
        : wantsWalk
          ? `Crawled to Slot ${bugSlot + 1}.`
          : atGoal
            ? 'Safely parked at the goal!'
            : 'Holding position.',
    });
  }

  const passed = bugSlot === goalSlot && eaten.size === totalAphids;
  if (passed && frames.length > 0) {
    frames[frames.length - 1].bugState = 'victory';
  }
  return {
    caseId: tc.id,
    caseName: tc.name,
    passed,
    failureReason: passed
      ? undefined
      : `Reached Slot ${bugSlot + 1}/${goalSlot + 1} (aphids ${eaten.size}/${totalAphids}). Wire Branch Ahead so the bug keeps moving when clear!`,
    frames,
  };
}

function runPourCase(brain: BrainGraph, tc: PourTestCase): CaseRunResult {
  const schedule = computeTopoSchedule(brain);
  let rt = createInitialRuntime();
  const cupDrops = tc.cups.map(() => 0);
  const cupStatus: SimulationFrame['cupStatus'] = tc.cups.map(() => 'waiting');
  const frames: SimulationFrame[] = [];

  frames.push({
    tick: 0,
    activeCupIndex: -1,
    cupDrops: [...cupDrops],
    pouring: false,
    cupStatus: [...cupStatus],
    statusMessage: 'Nectar tap primed. Cups incoming!',
  });

  for (let tick = 1; tick <= tc.totalTicks; tick++) {
    const activeIdx = tc.cups.findIndex(
      (c) => tick >= c.startTick && tick < c.startTick + c.duration,
    );

    const cupPresent = activeIdx >= 0 ? 2 : 0;
    const cupCracked = activeIdx >= 0 && tc.cups[activeIdx].cracked ? 2 : 0;

    const { trace, nextRuntime } = stepSingleBug(
      brain,
      rt,
      { cupPresent, cupCracked },
      schedule,
    );
    rt = nextRuntime;

    const pouring = toScalar(trace.outputs.pour) >= 0.5;

    if (pouring && activeIdx < 0) {
      frames.push({
        tick,
        activeCupIndex: -1,
        cupDrops: [...cupDrops],
        pouring: true,
        cupStatus: [...cupStatus],
        trace,
        statusMessage: 'Spilled nectar directly onto the branch with no cup underneath!',
      });
      return {
        caseId: tc.id,
        caseName: tc.name,
        passed: false,
        failureReason: 'Poured nectar onto an empty branch! Only pour when Cup Present is ON.',
        frames,
      };
    }

    if (activeIdx >= 0) {
      const cup = tc.cups[activeIdx];
      if (pouring) {
        cupDrops[activeIdx]++;
        if (cup.cracked) {
          cupStatus[activeIdx] = 'spilled';
          frames.push({
            tick,
            activeCupIndex: activeIdx,
            cupDrops: [...cupDrops],
            pouring: true,
            cupStatus: [...cupStatus],
            trace,
            statusMessage: 'Poured into a cracked mug — nectar everywhere!',
          });
          return {
            caseId: tc.id,
            caseName: tc.name,
            passed: false,
            failureReason: 'Poured into a cracked mug! Use negative inhibition from Cracked Cup.',
            frames,
          };
        }
        if (cupDrops[activeIdx] > cup.requiredDrops) {
          cupStatus[activeIdx] = 'overflow';
          frames.push({
            tick,
            activeCupIndex: activeIdx,
            cupDrops: [...cupDrops],
            pouring: true,
            cupStatus: [...cupStatus],
            trace,
            statusMessage: `Cup #${activeIdx + 1} overflowed (${cupDrops[activeIdx]}/${cup.requiredDrops} drops)!`,
          });
          return {
            caseId: tc.id,
            caseName: tc.name,
            passed: false,
            failureReason: `Cup #${activeIdx + 1} overflowed! Set Decay = 2 on the Cup Present wire so the tap shuts off after 2 drops.`,
            frames,
          };
        }
        cupStatus[activeIdx] =
          cupDrops[activeIdx] === cup.requiredDrops ? 'perfect' : 'filling';
      } else if (cup.cracked && cupStatus[activeIdx] === 'waiting') {
        cupStatus[activeIdx] = 'skipped';
      }
    }

    // Check if any cup just finished underfilled
    for (let ci = 0; ci < tc.cups.length; ci++) {
      const cup = tc.cups[ci];
      if (tick === cup.startTick + cup.duration - 1) {
        if (!cup.cracked && cupDrops[ci] < cup.requiredDrops) {
          cupStatus[ci] = 'underfilled';
        } else if (cup.cracked && cupDrops[ci] === 0) {
          cupStatus[ci] = 'skipped';
        }
      }
    }

    frames.push({
      tick,
      activeCupIndex: activeIdx,
      cupDrops: [...cupDrops],
      pouring,
      cupStatus: [...cupStatus],
      trace,
      statusMessage:
        activeIdx >= 0
          ? pouring
            ? `Pouring Cup #${activeIdx + 1} (${cupDrops[activeIdx]}/${tc.cups[activeIdx].requiredDrops} drops).`
            : tc.cups[activeIdx].cracked
              ? `Skipping cracked Cup #${activeIdx + 1}!`
              : `Tap closed over Cup #${activeIdx + 1} (${cupDrops[activeIdx]}/${tc.cups[activeIdx].requiredDrops}).`
          : 'Waiting for next cup...',
    });
  }

  // Final check: every non-cracked cup must have exact requiredDrops, cracked cups 0
  for (let ci = 0; ci < tc.cups.length; ci++) {
    const cup = tc.cups[ci];
    if (!cup.cracked && cupDrops[ci] !== cup.requiredDrops) {
      return {
        caseId: tc.id,
        caseName: tc.name,
        passed: false,
        failureReason: `Cup #${ci + 1} received ${cupDrops[ci]} drops instead of ${cup.requiredDrops}.`,
        frames,
      };
    }
  }

  return {
    caseId: tc.id,
    caseName: tc.name,
    passed: true,
    frames,
  };
}

function runInspectionCase(brain: BrainGraph, tc: InspectionTestCase): CaseRunResult {
  const schedule = computeTopoSchedule(brain);
  const decisions: SimulationFrame['decisions'] = tc.tiles.map(() => 'pending');
  const frames: SimulationFrame[] = [];
  let correct = 0;

  frames.push({
    tick: 0,
    inspectedSlot: -1,
    decisions: [...decisions],
    statusMessage: tc.isPractice ? 'Practice branch ready.' : 'Final Inspection branch ready!',
  });

  for (let i = 0; i < tc.tiles.length; i++) {
    const tile = tc.tiles[i];
    const inputs: Record<string, SignalValue> = {
      size: tile.traits?.size ?? 0,
      redness: tile.traits?.redness ?? 0,
    };
    const { trace } = stepSingleBug(brain, createInitialRuntime(), inputs, schedule);
    const eatVal = toScalar(trace.outputs.eat);
    const wantsEat = eatVal >= 1.0;
    const expected = Boolean(tile.expectedEat);

    if (wantsEat && expected) {
      decisions[i] = 'eat-ok';
      correct++;
    } else if (!wantsEat && !expected) {
      decisions[i] = 'skip-ok';
      correct++;
    } else if (wantsEat && !expected) {
      decisions[i] = 'poison';
    } else {
      decisions[i] = 'missed';
    }

    frames.push({
      tick: i + 1,
      inspectedSlot: i,
      decisions: [...decisions],
      trace,
      statusMessage:
        decisions[i] === 'eat-ok'
          ? `Slot ${i + 1}: Ate tasty berry! (output ${eatVal.toFixed(2)})`
          : decisions[i] === 'skip-ok'
            ? `Slot ${i + 1}: Dodged toxic mimic! (output ${eatVal.toFixed(2)})`
            : decisions[i] === 'poison'
              ? `Slot ${i + 1}: Yuck! Ate a toxic mimic! (output ${eatVal.toFixed(2)})`
              : `Slot ${i + 1}: Missed a good berry! (output ${eatVal.toFixed(2)})`,
    });
  }

  const accuracy = tc.tiles.length > 0 ? correct / tc.tiles.length : 0;
  const passed = correct === tc.tiles.length;
  return {
    caseId: tc.id,
    caseName: tc.name,
    passed,
    accuracy,
    failureReason: passed
      ? undefined
      : `${tc.name}: ${correct}/${tc.tiles.length} correct (${Math.round(accuracy * 100)}%). Needs 2 Smooth hidden neurons + Auto-Tune wires to separate diagonal mimics!`,
    frames,
  };
}

function runColonyCase(brain: BrainGraph, tc: ColonyTestCase): CaseRunResult {
  const schedule = computeTopoSchedule(brain);
  const slotInputs: Record<string, SignalValue>[] = tc.slots.map((slot) => ({
    crown: slot.hasCrown ? 2 : 0,
    berries: slot.berries ?? 0,
    color: slot.colorVec ?? [0, 0, 0],
    isLock: slot.isLock ? 2 : 0,
    code: slot.code ?? 0,
  }));

  const evalRes = evaluateColony(brain, slotInputs, { causalMask: false }, schedule);
  const outputKey = brain.nodes.find((n) => n.kind === 'output')?.outputKey ?? 'report';

  const colonyOutputs = evalRes.slotOutputs.map((out) => Number(toScalar(out[outputKey]).toFixed(2)));
  const colonyPassMask = tc.slots.map((slot, i) => {
    if (tc.checkLocksOnly && !slot.isLock) return true;
    if (slot.expectedOutput === undefined) return true;
    return Math.abs(colonyOutputs[i] - slot.expectedOutput) <= 0.15;
  });

  const passed = colonyPassMask.every(Boolean);

  // Build 2 crisp frames (Tick 0 = Inputs loaded, Tick 1 = Antenna Arcs + Outputs computed)
  const frames: SimulationFrame[] = [
    {
      tick: 0,
      colonyOutputs: tc.slots.map(() => 0),
      colonyPassMask: tc.slots.map(() => true),
      attention: {},
      slotTraces: evalRes.slotTraces,
      statusMessage: 'Colony positioned on branch. Press Play or Step to fire Antennae!',
    },
    {
      tick: 1,
      colonyOutputs,
      colonyPassMask,
      attention: evalRes.attention,
      slotTraces: evalRes.slotTraces,
      statusMessage: passed
        ? 'Every bug tuned in cleanly!'
        : 'Some bugs reported the wrong number — tap a bug to inspect its Antenna arcs!',
    },
  ];

  let failureReason: string | undefined;
  if (!passed) {
    const firstBad = colonyPassMask.findIndex((ok) => !ok);
    const got = colonyOutputs[firstBad];
    const want = tc.slots[firstBad].expectedOutput;
    failureReason = `${tc.name}: Bug #${firstBad + 1} output ${got} instead of ${want}. Tap Bug #${firstBad + 1} to inspect its Antenna arcs!`;
  }

  return {
    caseId: tc.id,
    caseName: tc.name,
    passed,
    failureReason,
    frames,
  };
}

export function runSingleCase(level: LevelSpec, brain: BrainGraph, caseIndex: number): CaseRunResult {
  if (level.stageMode === 'branch-walk' && level.walkCases) {
    return runWalkCase(brain, level.walkCases[caseIndex] ?? level.walkCases[0]);
  }
  if (level.stageMode === 'tap-pour' && level.pourCases) {
    return runPourCase(brain, level.pourCases[caseIndex] ?? level.pourCases[0]);
  }
  if (level.stageMode === 'inspection' && level.inspectionCases) {
    return runInspectionCase(brain, level.inspectionCases[caseIndex] ?? level.inspectionCases[0]);
  }
  if (level.stageMode === 'colony' && level.colonyCases) {
    return runColonyCase(brain, level.colonyCases[caseIndex] ?? level.colonyCases[0]);
  }
  throw new Error(`Unsupported stageMode for level ${level.id}`);
}

export function validateLevel(level: LevelSpec, brain: BrainGraph): LevelValidationResult {
  const placedBlockCount = countPlacedBlocks(brain);
  const wireCount = brain.wires.length;

  let caseResults: CaseRunResult[] = [];
  if (level.stageMode === 'branch-walk' && level.walkCases) {
    caseResults = level.walkCases.map((tc) => runWalkCase(brain, tc));
  } else if (level.stageMode === 'tap-pour' && level.pourCases) {
    caseResults = level.pourCases.map((tc) => runPourCase(brain, tc));
  } else if (level.stageMode === 'inspection' && level.inspectionCases) {
    caseResults = level.inspectionCases.map((tc) => runInspectionCase(brain, tc));
  } else if (level.stageMode === 'colony' && level.colonyCases) {
    caseResults = level.colonyCases.map((tc) => runColonyCase(brain, tc));
  }

  const allPassed = caseResults.length > 0 && caseResults.every((r) => r.passed);
  return {
    allPassed,
    caseResults,
    placedBlockCount,
    wireCount,
    parBlocksMet: allPassed && placedBlockCount <= level.par.maxBlocks,
    parWiresMet: allPassed && wireCount <= level.par.maxWires,
  };
}
