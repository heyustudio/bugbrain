import { BrainGraph, BrainNode } from '../engine/types';
import { CanopyLevelSpec, GridPoint } from './types';

function makeSensor(
  id: string,
  key: string,
  label: string,
  y: number,
): BrainNode {
  return {
    id,
    kind: 'input',
    key,
    label,
    x: 86,
    y,
    fixed: true,
  };
}

function makeActuator(
  id: string,
  key: string,
  label: string,
  y: number,
): BrainNode {
  return {
    id,
    kind: 'output',
    key,
    label,
    x: 634,
    y,
    fixed: true,
  };
}

function branches(coords: [number, number][]): GridPoint[] {
  return coords.map(([gx, gy]) => ({ gx, gy }));
}

function emptyBrain(nodes: BrainNode[]): BrainGraph {
  return { nodes, wires: [] };
}

// =========================================================================
// LEVEL 1: Full Steam Ahead
// =========================================================================
const LEVEL_1: CanopyLevelSpec = {
  id: 'ch1_lv1_full_steam',
  chapter: 1,
  index: 1,
  title: 'Full Steam Ahead',
  briefing: 'Help Ruby eat every aphid.',
  hint: 'Drag between the gold dots.',
  start: { gx: 0, gy: 2, dir: 0 },
  scenery: 'glade',
  ends: [],
  deck: branches([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]),
  aphids: [
    { id: 'a1', gx: 2, gy: 2 },
    { id: 'a2', gx: 4, gy: 2 },
    { id: 'a3', gx: 6, gy: 2 },
  ],
  berrySigns: [],
  hawks: [],
  settleTicksAfterWin: 2,
  maxTicks: 20,
  allowedWeights: [1],
  allowDecay: false,
  palette: [],
  par: { maxBlocks: 0, maxTicks: 10 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 175),
    makeActuator('out_walk', 'walk', 'Walk', 175),
  ]),
};

// =========================================================================
// LEVEL 2: Not So Fast
// =========================================================================
const LEVEL_2: CanopyLevelSpec = {
  id: 'ch1_lv2_not_so_fast',
  chapter: 1,
  index: 2,
  title: 'Not So Fast',
  briefing: 'Oak gives two sparks. A twig gives one and snaps.',
  hint: 'Route the sparks through the neuron.',
  start: { gx: 0, gy: 2, dir: 0 },
  scenery: 'glade',
  ends: [{ gx: 5, gy: 2, dir: 0, kind: 'twig', length: 2 }],
  deck: branches([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2]]),
  aphids: [
    { id: 'a1', gx: 1, gy: 2 },
    { id: 'a2', gx: 3, gy: 2 },
    { id: 'a3', gx: 5, gy: 2 },
  ],
  berrySigns: [],
  hawks: [],
  settleTicksAfterWin: 2,
  maxTicks: 22,
  allowedWeights: [1, 2],
  allowDecay: false,
  palette: ['neuron'],
  par: { maxBlocks: 1, maxTicks: 9 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 175),
    makeActuator('out_walk', 'walk', 'Walk', 175),
  ]),
};

// =========================================================================
// LEVEL 3: Eye in the Sky
// =========================================================================
const LEVEL_3: CanopyLevelSpec = {
  id: 'ch1_lv3_eye_in_sky',
  chapter: 1,
  index: 3,
  title: 'Eye in the Sky',
  briefing: 'Stay still in the hawk’s shadow.',
  hint: 'Stop when the shadow reaches Ruby.',
  start: { gx: 0, gy: 2, dir: 0 },
  scenery: 'brook',
  ends: [],
  deck: branches([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2]]),
  aphids: [
    { id: 'a1', gx: 2, gy: 2 },
    { id: 'a2', gx: 5, gy: 2 },
    { id: 'a3', gx: 7, gy: 2 },
  ],
  berrySigns: [],
  hawks: [
    {
      id: 'hawk_1',
      from: { gx: 2.8, gy: -0.6 },
      to: { gx: 3.6, gy: 5.2 },
      periodTicks: 9,
      phaseOffset: 0,
      shadowRadius: 1.45,
    },
  ],
  settleTicksAfterWin: 2,
  maxTicks: 28,
  allowedWeights: [-2, -1, 1, 2],
  allowDecay: false,
  palette: ['neuron'],
  par: { maxBlocks: 1, maxTicks: 15 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 120),
    makeSensor('in_shadow', 'skyShadow', 'Hawk', 230),
    makeActuator('out_walk', 'walk', 'Walk', 175),
  ]),
};

// =========================================================================
// LEVEL 4: A Turn for the Better
// =========================================================================
const LEVEL_4: CanopyLevelSpec = {
  id: 'ch1_lv4_turn_better',
  chapter: 1,
  index: 4,
  title: 'A Turn for the Better',
  briefing: 'Keep walking. Turn at each wooden rail.',
  hint: 'Turn right at the rails.',
  start: { gx: 1, gy: 1, dir: 0 },
  scenery: 'brook',
  ends: [
    { gx: 4, gy: 1, dir: 0, kind: 'stop' },
    { gx: 4, gy: 4, dir: 1, kind: 'stop' },
    { gx: 1, gy: 4, dir: 2, kind: 'stop' },
    { gx: 1, gy: 1, dir: 3, kind: 'stop' },
  ],
  deck: branches([
    [1, 1], [2, 1], [3, 1], [4, 1],
    [4, 2], [4, 3], [4, 4],
    [3, 4], [2, 4], [1, 4],
    [1, 3], [1, 2],
  ]),
  aphids: [
    { id: 'a1', gx: 3, gy: 1 },
    { id: 'a2', gx: 4, gy: 3 },
    { id: 'a3', gx: 2, gy: 4 },
    { id: 'a4', gx: 1, gy: 3 },
  ],
  berrySigns: [],
  hawks: [],
  settleTicksAfterWin: 0,
  maxTicks: 30,
  allowedWeights: [-2, -1, 1, 2],
  allowDecay: false,
  palette: ['bias', 'neuron'],
  par: { maxBlocks: 1, maxTicks: 16 },
  initialBrain: emptyBrain([
    makeSensor('in_bump', 'bumpNose', 'Bump', 175),
    makeActuator('out_walk', 'walk', 'Walk', 92),
    makeActuator('out_turnL', 'turnL', 'Left', 175),
    makeActuator('out_turnR', 'turnR', 'Right', 258),
  ]),
};

// =========================================================================
// LEVEL 5: New Directions
// =========================================================================
const LEVEL_5: CanopyLevelSpec = {
  id: 'ch1_lv5_new_directions',
  chapter: 1,
  index: 5,
  title: 'New Directions',
  briefing: 'Follow sturdy branches. Avoid thin twigs.',
  hint: 'Go straight when you can.',
  start: { gx: 0, gy: 1, dir: 0 },
  scenery: 'glade',
  ends: [
    { gx: 1, gy: 1, dir: 1, kind: 'twig', length: 1 },
    { gx: 2, gy: 4, dir: 1, kind: 'stop' },
    { gx: 5, gy: 4, dir: 0, kind: 'twig', length: 1 },
  ],
  deck: branches([
    [0, 1], [1, 1], [2, 1],
    [2, 2], [2, 3], [2, 4],
    [3, 4], [4, 4], [5, 4],
    [5, 3], [5, 2],
  ]),
  aphids: [
    { id: 'a1', gx: 1, gy: 1 },
    { id: 'a2', gx: 2, gy: 3 },
    { id: 'a3', gx: 4, gy: 4 },
    { id: 'a4', gx: 5, gy: 2 },
  ],
  berrySigns: [],
  hawks: [],
  settleTicksAfterWin: 2,
  maxTicks: 32,
  allowedWeights: [-2, -1, 1, 2],
  allowDecay: false,
  palette: ['neuron', 'bias'],
  par: { maxBlocks: 3, maxTicks: 22 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 74),
    makeSensor('in_left', 'branchL', 'Left', 142),
    makeSensor('in_right', 'branchR', 'Right', 210),
    makeSensor('in_bump', 'bumpNose', 'Bump', 278),
    makeActuator('out_walk', 'walk', 'Walk', 92),
    makeActuator('out_turnL', 'turnL', 'Left', 175),
    makeActuator('out_turnR', 'turnR', 'Right', 258),
  ]),
};

// =========================================================================
// LEVEL 6: Canopy Explorer (Chapter 1 Finale — Unlocks Latch Chip!)
// =========================================================================
const LEVEL_6: CanopyLevelSpec = {
  id: 'ch1_lv6_canopy_explorer',
  chapter: 1,
  index: 6,
  title: 'Canopy Explorer',
  unlocksChip: 'latch',
  briefing: 'Turn right at the first fork and left after the berries.',
  hint: 'Remember the berries.',
  start: { gx: 0, gy: 1, dir: 0 },
  scenery: 'twilight',
  ends: [
    { gx: 2, gy: 1, dir: 0, kind: 'stop' },
    { gx: 2, gy: 0, dir: 2, kind: 'twig', length: 1 },
    { gx: 2, gy: 8, dir: 1, kind: 'stop' },
    { gx: 1, gy: 8, dir: 2, kind: 'twig', length: 1 },
  ],
  deck: branches([
    [0, 1], [1, 1], [2, 1], [2, 0],
    [2, 2], [2, 3], [2, 4], [2, 5], [2, 6], [2, 7],
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  ]),
  aphids: [
    { id: 'a1', gx: 1, gy: 1 },
    { id: 'a2', gx: 2, gy: 4 },
    { id: 'a3', gx: 4, gy: 8 },
    { id: 'a4', gx: 5, gy: 8 },
  ],
  berrySigns: [{ gx: 2, gy: 5 }],
  hawks: [
    {
      id: 'hawk_bridge',
      from: { gx: -0.6, gy: 3.6 },
      to: { gx: 5.0, gy: 4.4 },
      periodTicks: 10,
      phaseOffset: 8,
      shadowRadius: 1.4,
    },
  ],
  settleTicksAfterWin: 2,
  maxTicks: 46,
  allowedWeights: [-2, -1, 1, 2],
  allowDecay: false,
  palette: ['neuron', 'bias'],
  par: { maxBlocks: 4, maxTicks: 24 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 56),
    makeSensor('in_left', 'branchL', 'Left', 115),
    makeSensor('in_right', 'branchR', 'Right', 175),
    makeSensor('in_shadow', 'skyShadow', 'Hawk', 235),
    makeSensor('in_berry', 'berrySign', 'Berry', 294),
    makeActuator('out_walk', 'walk', 'Walk', 92),
    makeActuator('out_turnL', 'turnL', 'Left', 175),
    makeActuator('out_turnR', 'turnR', 'Right', 258),
  ]),
};

export const CHAPTER_1_LEVELS: CanopyLevelSpec[] = [
  LEVEL_1,
  LEVEL_2,
  LEVEL_3,
  LEVEL_4,
  LEVEL_5,
  LEVEL_6,
];
