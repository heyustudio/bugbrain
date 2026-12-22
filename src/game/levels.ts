import { BrainGraph, BrainNode } from '../engine/types';
import {
  CanopyLevelSpec,
  DeckTile,
  SceneryBlock,
} from './types';

function makeSensor(
  id: string,
  key: string,
  label: string,
  icon: string,
  y: number,
): BrainNode {
  return {
    id,
    kind: 'input',
    key,
    label,
    icon,
    x: 86,
    y,
    fixed: true,
  };
}

function makeActuator(
  id: string,
  key: string,
  label: string,
  icon: string,
  y: number,
): BrainNode {
  return {
    id,
    kind: 'output',
    key,
    label,
    icon,
    x: 634,
    y,
    fixed: true,
  };
}

/** Helper to generate charming floating canopy scenery pillars + leaf clouds underneath/around branches */
function buildCanopyScenery(
  trunkBases: [number, number][],
  leafClusters: [number, number, number, 'leaf_bright' | 'leaf_mid' | 'leaf_deep' | 'leaf_lime'][],
): SceneryBlock[] {
  const blocks: SceneryBlock[] = [];
  for (const [gx, gy] of trunkBases) {
    blocks.push({ gx, gy, gz: -1, sprite: 'oak_log' });
    blocks.push({ gx, gy, gz: -2, sprite: 'oak_log' });
  }
  for (const [gx, gy, gz, sprite] of leafClusters) {
    blocks.push({ gx, gy, gz, sprite });
  }
  return blocks;
}

function branchLine(
  coords: [number, number][],
  kind: DeckTile['kind'] = 'branch',
): DeckTile[] {
  return coords.map(([gx, gy]) => ({ gx, gy, kind }));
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
  subtitle: 'Sunlit Oak Bough',
  newConcept: 'Wire (+1)',
  briefing:
    'Welcome to the sunlit oak canopy! Wire the Branch Ahead sensor straight to Walk so your ladybug marches down the bough, munches all 3 aphids, and stops safely before the edge.',
  hint: 'Tap or drag from the Branch Ahead output port (left) to the Walk input port (right). Then press Play!',
  start: { gx: 0, gy: 2, dir: 0 },
  deck: [
    { gx: 0, gy: 2, kind: 'trunk' },
    ...branchLine([
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
      [6, 2],
    ]),
  ],
  scenery: buildCanopyScenery(
    [
      [0, 2],
      [6, 2],
    ],
    [
      [-1, 1, -1, 'leaf_mid'],
      [0, 1, -1, 'leaf_bright'],
      [1, 1, -1, 'leaf_lime'],
      [0, 3, -1, 'leaf_deep'],
      [1, 3, -1, 'leaf_mid'],
      [3, 1, -1, 'leaf_bright'],
      [4, 3, -1, 'leaf_mid'],
      [5, 1, -1, 'leaf_mid'],
      [6, 1, -1, 'leaf_bright'],
      [7, 1, -1, 'leaf_lime'],
      [6, 3, -1, 'leaf_deep'],
      [7, 2, -1, 'leaf_mid'],
      [2, 1, -2, 'leaf_deep'],
      [5, 3, -2, 'leaf_deep'],
    ],
  ),
  decor: [
    { gx: 0, gy: 1, gz: 0, prop: 'canopy_flowers', scale: 0.9 },
    { gx: 6, gy: 1, gz: 0, prop: 'acorn_cluster', scale: 0.9 },
    { gx: 1, gy: 3, gz: 0, prop: 'canopy_mushroom', scale: 0.85 },
  ],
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
    makeSensor('in_ahead', 'branchAhead', 'Branch Ahead', '🌿', 175),
    makeActuator('out_walk', 'walk', 'Walk', '🐾', 175),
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
  subtitle: 'Flimsy Narrow Twigs',
  newConcept: 'Neuron (Threshold ≥ 2)',
  briefing:
    'The oak bough tapers into flimsy narrow twigs! Sturdy branches send signal 2, while fragile twigs send only 1. Place a Neuron with Threshold ≥ 2 so your ladybug stops before stepping onto the snapping twigs.',
  hint: 'Tap "+ Neuron" below, keep its Threshold at ≥ 2, and wire Branch Ahead → Neuron → Walk. On a flimsy twig (1), 1 < 2 so she stops safely!',
  start: { gx: 0, gy: 2, dir: 0 },
  deck: [
    { gx: 0, gy: 2, kind: 'trunk' },
    ...branchLine([
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
    ]),
    { gx: 6, gy: 2, kind: 'twig_x' },
    { gx: 7, gy: 2, kind: 'twig_x' },
  ],
  scenery: buildCanopyScenery(
    [
      [0, 2],
      [5, 2],
    ],
    [
      [-1, 2, -1, 'leaf_mid'],
      [0, 1, -1, 'leaf_bright'],
      [1, 1, -1, 'leaf_lime'],
      [0, 3, -1, 'leaf_deep'],
      [2, 3, -1, 'leaf_mid'],
      [4, 1, -1, 'leaf_bright'],
      [5, 1, -1, 'leaf_mid'],
      [5, 3, -1, 'leaf_deep'],
      [3, 3, -2, 'leaf_deep'],
    ],
  ),
  decor: [
    { gx: 0, gy: 1, gz: 0, prop: 'acorn_cluster', scale: 0.9 },
    { gx: 4, gy: 1, gz: 0, prop: 'canopy_flowers', scale: 0.88 },
    { gx: 2, gy: 3, gz: 0, prop: 'canopy_mushroom', scale: 0.85 },
  ],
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
    makeSensor('in_ahead', 'branchAhead', 'Branch Ahead', '🌿', 175),
    makeActuator('out_walk', 'walk', 'Walk', '🐾', 175),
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
  subtitle: 'Hawk Shadow Patrol',
  newConcept: 'Negative Weights (-2)',
  briefing:
    'A hungry hawk is circling overhead! Whenever its dark shadow sweeps across the bough, Sky Shadow lights up. Use a negative inhibitory wire (-2) to freeze completely until the coast is clear.',
  hint: 'Wire Branch Ahead (+1) → Walk, and wire Sky Shadow → Walk then tap that wire and set its weight to -2! (When Branch=2 and Shadow=1, 2 + (-2) = 0 → freeze!)',
  start: { gx: 0, gy: 2, dir: 0 },
  deck: [
    { gx: 0, gy: 2, kind: 'trunk' },
    ...branchLine([
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
      [6, 2],
      [7, 2],
    ]),
  ],
  scenery: buildCanopyScenery(
    [
      [0, 2],
      [7, 2],
    ],
    [
      [-1, 1, -1, 'leaf_mid'],
      [0, 1, -1, 'leaf_bright'],
      [1, 1, -1, 'leaf_lime'],
      [0, 3, -1, 'leaf_deep'],
      [1, 3, -1, 'leaf_mid'],
      [6, 1, -1, 'leaf_bright'],
      [7, 1, -1, 'leaf_lime'],
      [6, 3, -1, 'leaf_mid'],
      [7, 3, -1, 'leaf_deep'],
      [8, 2, -1, 'leaf_mid'],
      [5, 3, -2, 'leaf_deep'],
      [1, 2, -2, 'leaf_deep'],
    ],
  ),
  decor: [
    { gx: 0, gy: 1, gz: 0, prop: 'canopy_flowers', scale: 0.9 },
    { gx: 7, gy: 1, gz: 0, prop: 'acorn_cluster', scale: 0.9 },
    { gx: 1, gy: 3, gz: 0, prop: 'canopy_mushroom', scale: 0.85 },
  ],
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
    makeSensor('in_ahead', 'branchAhead', 'Branch Ahead', '🌿', 120),
    makeSensor('in_shadow', 'skyShadow', 'Sky Shadow', '🦅', 230),
    makeActuator('out_walk', 'walk', 'Walk', '🐾', 175),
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
  subtitle: 'Mossy Stump Corners',
  newConcept: 'Bias (+1 / +2)',
  briefing:
    'No Branch Ahead sensor this time! Place a constant Bias block to keep walking by default, and use Bump Nose to turn right whenever your ladybug meets a mossy oak stump.',
  hint: 'Add a "+ Bias" block and wire Bias (+1) → Walk. Then wire Bump Nose (+1) → Turn R so she pivots cleanly at every oak stump!',
  start: { gx: 1, gy: 1, dir: 0 },
  deck: [
    { gx: 1, gy: 1, kind: 'trunk' },
    // East leg
    ...branchLine([
      [2, 1],
      [3, 1],
      [4, 1],
    ]),
    { gx: 5, gy: 1, kind: 'stump' },
    // South leg
    ...branchLine([
      [4, 2],
      [4, 3],
      [4, 4],
    ]),
    { gx: 4, gy: 5, kind: 'stump' },
    // West leg
    ...branchLine([
      [3, 4],
      [2, 4],
      [1, 4],
    ]),
    { gx: 0, gy: 4, kind: 'stump' },
    // North leg into final grove
    { gx: 1, gy: 3, kind: 'branch' },
    { gx: 1, gy: 2, kind: 'stump' },
  ],
  scenery: buildCanopyScenery(
    [
      [1, 1],
      [4, 1],
      [4, 4],
      [1, 4],
    ],
    [
      [0, 1, -1, 'leaf_bright'],
      [1, 0, -1, 'leaf_lime'],
      [2, 0, -1, 'leaf_mid'],
      [5, 0, -1, 'leaf_bright'],
      [5, 2, -1, 'leaf_deep'],
      [5, 4, -1, 'leaf_mid'],
      [3, 5, -1, 'leaf_deep'],
      [0, 3, -1, 'leaf_mid'],
      [2, 2, -1, 'leaf_bright'],
      [3, 2, -1, 'leaf_lime'],
      [2, 3, -1, 'leaf_mid'],
      [3, 3, -1, 'leaf_deep'],
    ],
  ),
  decor: [
    { gx: 2, gy: 2, gz: 0, prop: 'canopy_flowers', scale: 0.92 },
    { gx: 3, gy: 2, gz: 0, prop: 'canopy_mushroom', scale: 0.88 },
    { gx: 3, gy: 3, gz: 0, prop: 'acorn_cluster', scale: 0.9 },
  ],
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
    makeSensor('in_bump', 'bumpNose', 'Bump Nose', '🍄', 175),
    makeActuator('out_walk', 'walk', 'Walk', '🐾', 92),
    makeActuator('out_turnL', 'turnL', 'Turn L', '↩️', 175),
    makeActuator('out_turnR', 'turnR', 'Turn R', '↪️', 258),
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
  subtitle: 'Winding Side Branches',
  newConcept: 'Side-Branch Navigation',
  briefing:
    'The canopy winds left and right with sturdy side branches AND sneaky flimsy twigs! Keep walking when Branch Ahead is sturdy (2), and only turn onto a sturdy side branch when the path ahead runs out or turns flimsy.',
  hint: 'Use a Neuron (≥ 2) from Branch Ahead → Walk so she avoids twigs. Then wire Branch L (+1) → Turn L and Branch R (+1) → Turn R — PLUS add Branch Ahead (-1) to both Turn L & Turn R so she never turns back onto the branch she just came from!',
  start: { gx: 0, gy: 1, dir: 0 },
  deck: [
    { gx: 0, gy: 1, kind: 'trunk' },
    { gx: 1, gy: 1, kind: 'branch' },
    { gx: 1, gy: 2, kind: 'twig_y' }, // Sneaky flimsy right side twig!
    { gx: 2, gy: 1, kind: 'branch' }, // Right turn -> South
    { gx: 2, gy: 2, kind: 'branch' },
    { gx: 2, gy: 3, kind: 'branch' },
    { gx: 2, gy: 4, kind: 'branch' }, // Left turn -> East (stump ahead)
    { gx: 2, gy: 5, kind: 'stump' },
    { gx: 3, gy: 4, kind: 'branch' },
    { gx: 4, gy: 4, kind: 'branch' },
    { gx: 5, gy: 4, kind: 'branch' }, // Left turn -> North (flimsy twig ahead)
    { gx: 6, gy: 4, kind: 'twig_x' }, // Flimsy twig ahead!
    { gx: 5, gy: 3, kind: 'branch' },
    { gx: 5, gy: 2, kind: 'branch' }, // Final aphid tip!
  ],
  scenery: buildCanopyScenery(
    [
      [0, 1],
      [2, 4],
      [5, 4],
    ],
    [
      [-1, 1, -1, 'leaf_mid'],
      [0, 0, -1, 'leaf_bright'],
      [1, 0, -1, 'leaf_lime'],
      [3, 1, -1, 'leaf_bright'],
      [3, 2, -1, 'leaf_mid'],
      [1, 4, -1, 'leaf_deep'],
      [3, 5, -1, 'leaf_mid'],
      [4, 3, -1, 'leaf_bright'],
      [4, 2, -1, 'leaf_lime'],
      [6, 2, -1, 'leaf_bright'],
      [5, 1, -1, 'leaf_mid'],
      [6, 3, -1, 'leaf_deep'],
    ],
  ),
  decor: [
    { gx: 0, gy: 0, gz: 0, prop: 'acorn_cluster', scale: 0.88 },
    { gx: 4, gy: 3, gz: 0, prop: 'canopy_flowers', scale: 0.9 },
    { gx: 3, gy: 2, gz: 0, prop: 'canopy_mushroom', scale: 0.86 },
  ],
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
    makeSensor('in_ahead', 'branchAhead', 'Branch Ahead', '🌿', 74),
    makeSensor('in_left', 'branchL', 'Branch L', '↙️', 142),
    makeSensor('in_right', 'branchR', 'Branch R', '↘️', 210),
    makeSensor('in_bump', 'bumpNose', 'Bump Nose', '🍄', 278),
    makeActuator('out_walk', 'walk', 'Walk', '🐾', 92),
    makeActuator('out_turnL', 'turnL', 'Turn L', '↩️', 175),
    makeActuator('out_turnR', 'turnR', 'Turn R', '↪️', 258),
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
  subtitle: 'Chapter 1 Finale · Memory & Hawk',
  newConcept: 'Self-Loop Memory → Unlocks Latch Chip!',
  unlocksChip: 'latch',
  briefing:
    'Two identical T-forks block your path! At the first fork, take the RIGHT branch. Along the central bridge, dodge the hawk and spot the glowing Ruby Berry Sign—then REMEMBER that clue across the bridge so you turn LEFT at the second fork!',
  hint: 'Build a Self-Loop Memory Neuron M (Threshold ≥ 1): wire Berry Sign (+1) → M and M (+1) → M itself! Then wire Turn R via a Neuron (≥ 2) with Branch R (+1), Branch Ahead (-1), M (-1); and wire Turn L via a Neuron (≥ 3) with Branch L (+1), Branch Ahead (-1), M (+1)! Freeze for the hawk with Sky Shadow (-2) → Walk.',
  start: { gx: 0, gy: 1, dir: 0 },
  deck: [
    // Entry leg into Fork A
    { gx: 0, gy: 1, kind: 'trunk' },
    { gx: 1, gy: 1, kind: 'branch' },
    { gx: 2, gy: 1, kind: 'branch' }, // FORK A (E -> stump ahead, L decoy, R main)
    { gx: 3, gy: 1, kind: 'stump' },
    // Fork A wrong left decoy
    { gx: 2, gy: 0, kind: 'branch' },
    { gx: 1, gy: 0, kind: 'twig_x' },

    // Central sunlit bridge heading South (Hawk sweeps middle + Berry Sign at (2,5)!)
    { gx: 2, gy: 2, kind: 'branch' },
    { gx: 2, gy: 3, kind: 'branch' },
    { gx: 2, gy: 4, kind: 'branch' },
    { gx: 2, gy: 5, kind: 'branch' }, // RUBY BERRY SIGN!
    { gx: 2, gy: 6, kind: 'branch' },
    { gx: 2, gy: 7, kind: 'branch' },
    { gx: 2, gy: 8, kind: 'branch' }, // FORK B (S -> stump ahead, R decoy, L golden grove!)
    { gx: 2, gy: 9, kind: 'stump' },

    // Fork B wrong right decoy (West)
    { gx: 1, gy: 8, kind: 'branch' },
    { gx: 0, gy: 8, kind: 'twig_x' },

    // Fork B correct left branch (East -> Golden Aphid Grove!)
    { gx: 3, gy: 8, kind: 'branch' },
    { gx: 4, gy: 8, kind: 'branch' },
    { gx: 5, gy: 8, kind: 'branch' },
  ],
  scenery: buildCanopyScenery(
    [
      [0, 1],
      [2, 1],
      [2, 5],
      [2, 8],
      [5, 8],
    ],
    [
      [-1, 1, -1, 'leaf_mid'],
      [0, 0, -1, 'leaf_bright'],
      [3, 0, -1, 'leaf_lime'],
      [3, 2, -1, 'leaf_bright'],
      [1, 2, -1, 'leaf_deep'],
      [1, 5, -1, 'leaf_bright'],
      [3, 5, -1, 'leaf_lime'],
      [3, 7, -1, 'leaf_mid'],
      [1, 7, -1, 'leaf_deep'],
      [3, 9, -1, 'leaf_deep'],
      [4, 7, -1, 'leaf_bright'],
      [5, 7, -1, 'leaf_lime'],
      [6, 8, -1, 'leaf_bright'],
      [5, 9, -1, 'leaf_mid'],
    ],
  ),
  decor: [
    { gx: 3, gy: 2, gz: 0, prop: 'canopy_flowers', scale: 0.9 },
    { gx: 1, gy: 5, gz: 0, prop: 'canopy_mushroom', scale: 0.85 },
    { gx: 4, gy: 7, gz: 0, prop: 'acorn_cluster', scale: 0.9 },
    { gx: 5, gy: 7, gz: 0, prop: 'canopy_flowers', scale: 0.85 },
  ],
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
    makeSensor('in_ahead', 'branchAhead', 'Branch Ahead', '🌿', 56),
    makeSensor('in_left', 'branchL', 'Branch L', '↙️', 115),
    makeSensor('in_right', 'branchR', 'Branch R', '↘️', 175),
    makeSensor('in_shadow', 'skyShadow', 'Sky Shadow', '🦅', 235),
    makeSensor('in_berry', 'berrySign', 'Berry Sign', '🍒', 294),
    makeActuator('out_walk', 'walk', 'Walk', '🐾', 92),
    makeActuator('out_turnL', 'turnL', 'Turn L', '↩️', 175),
    makeActuator('out_turnR', 'turnR', 'Turn R', '↪️', 258),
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
