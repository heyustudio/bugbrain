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

function makeBias(
  id: string,
  y: number,
): BrainNode {
  return {
    id,
    kind: 'bias',
    label: 'Always',
    biasValue: 1,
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
  briefing: 'Morning sunlight warms the old oak, and plump aphids line the bough ahead.',
  hint: 'Drag between the gold dots.',
  start: { gx: 0, gy: 2, dir: 0 },
  scenery: 'glade',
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
// LEVEL 2: Twin Branches (2-input AND gate -> Neuron threshold 2)
// =========================================================================
const LEVEL_2: CanopyLevelSpec = {
  id: 'ch1_lv2_not_so_fast',
  chapter: 1,
  index: 2,
  title: 'Twin Branches',
  briefing: 'Short decoy shoots jut along the bark, but the real feast waits past the twin fork.',
  hint: 'Connect Left and Right through the neuron.',
  start: { gx: 0, gy: 2, dir: 0 },
  scenery: 'glade',
  deck: branches([
    [0, 2], [1, 2], [2, 2], [3, 2], [4, 2],
    [1, 3], [2, 1],
    [4, 1], [4, 3], [4, 4],
  ]),
  aphids: [
    { id: 'a1', gx: 1, gy: 2 },
    { id: 'a2', gx: 3, gy: 2 },
    { id: 'a3', gx: 4, gy: 4 },
  ],
  berrySigns: [],
  hawks: [],
  settleTicksAfterWin: 2,
  maxTicks: 22,
  allowedWeights: [1],
  allowDecay: false,
  palette: ['neuron'],
  par: { maxBlocks: 1, maxTicks: 11 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 78),
    makeSensor('in_left', 'branchL', 'Left', 175),
    makeSensor('in_right', 'branchR', 'Right', 272),
    makeActuator('out_walk', 'walk', 'Walk', 115),
    makeActuator('out_turnR', 'turnR', 'Right', 235),
  ]),
};

// =========================================================================
// LEVEL 3: Eye in the Sky (Negative wire inhibition)
// =========================================================================
const LEVEL_3: CanopyLevelSpec = {
  id: 'ch1_lv3_eye_in_sky',
  chapter: 1,
  index: 3,
  title: 'Eye in the Sky',
  briefing: 'An owl glides above the sunlit brook—only a still ladybug slips past its watchful eyes.',
  hint: 'Stop when the shadow reaches Ruby.',
  start: { gx: 0, gy: 2, dir: 0 },
  scenery: 'brook',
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
  par: { maxBlocks: 0, maxTicks: 15 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 120),
    makeSensor('in_shadow', 'skyShadow', 'Hawk', 230),
    makeActuator('out_walk', 'walk', 'Walk', 175),
  ]),
};

// =========================================================================
// LEVEL 4: A Turn for the Better (Bias + NOT gate)
// =========================================================================
const LEVEL_4: CanopyLevelSpec = {
  id: 'ch1_lv4_turn_better',
  chapter: 1,
  index: 4,
  title: 'A Turn for the Better',
  briefing: 'High above the stream, a mossy oak ring loops around a sunny hollow.',
  hint: 'Turn right when no branch is ahead.',
  start: { gx: 1, gy: 1, dir: 0 },
  scenery: 'brook',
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
  palette: ['neuron'],
  par: { maxBlocks: 0, maxTicks: 15 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 120),
    makeBias('power', 230),
    makeActuator('out_walk', 'walk', 'Walk', 92),
    makeActuator('out_turnL', 'turnL', 'Left', 175),
    makeActuator('out_turnR', 'turnR', 'Right', 258),
  ]),
};

// =========================================================================
// LEVEL 5: New Directions (Left/Right sensing + Straight priority)
// =========================================================================
const LEVEL_5: CanopyLevelSpec = {
  id: 'ch1_lv5_new_directions',
  chapter: 1,
  index: 5,
  title: 'New Directions',
  briefing: 'Higher in the canopy, the branches wind through the leaves like a wooden staircase.',
  hint: 'Go straight when you can.',
  start: { gx: 0, gy: 1, dir: 0 },
  scenery: 'glade',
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
  palette: ['neuron'],
  par: { maxBlocks: 0, maxTicks: 18 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 78),
    makeSensor('in_left', 'branchL', 'Left', 175),
    makeSensor('in_right', 'branchR', 'Right', 272),
    makeActuator('out_walk', 'walk', 'Walk', 92),
    makeActuator('out_turnL', 'turnL', 'Left', 175),
    makeActuator('out_turnR', 'turnR', 'Right', 258),
  ]),
};

// =========================================================================
// LEVEL 6: Canopy Explorer (Chapter 1 Finale — Self-Loop Memory)
// =========================================================================
const LEVEL_6: CanopyLevelSpec = {
  id: 'ch1_lv6_canopy_explorer',
  chapter: 1,
  index: 6,
  title: 'Canopy Explorer',
  briefing: 'Twilight settles over the high boughs, where wild berries glow along the owl’s bridge.',
  hint: 'Remember the berries.',
  start: { gx: 0, gy: 1, dir: 0 },
  scenery: 'twilight',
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
  palette: ['neuron'],
  par: { maxBlocks: 2, maxTicks: 24 },
  initialBrain: emptyBrain([
    makeSensor('in_ahead', 'branchAhead', 'Ahead', 56),
    makeSensor('in_shadow', 'skyShadow', 'Hawk', 115),
    makeSensor('in_left', 'branchL', 'Left', 175),
    makeSensor('in_right', 'branchR', 'Right', 235),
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
