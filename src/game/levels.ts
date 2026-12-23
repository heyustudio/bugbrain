import { BrainGraph, BrainNode, BrainWire, DiscreteWeight } from '../engine/types';
import { wire } from './circuits';
import { CanopyLevelSpec, Direction, Facing, GridPoint, HawkPatrol } from './types';

// Diagrams are viewed from above, with Ruby's initial heading shown by the
// arrow. Every non-dot is walkable. a = aphid, b = berry, d = dew, @ = last
// aphid in the nest. The same cells drive the sensors and the 3D surface.
function layout(rows: string[]) {
  const deck: GridPoint[] = [], berrySigns: GridPoint[] = [], dewSigns: GridPoint[] = [];
  const aphids: CanopyLevelSpec['aphids'] = [];
  let start: Facing | undefined, nest: GridPoint | undefined;
  for (const [gy, row] of rows.entries()) {
    for (const [gx, tile] of [...row].entries()) {
      if (tile === '.') continue;
      const point = { gx, gy };
      deck.push(point);
      const dir = '>v<^'.indexOf(tile);
      if (dir >= 0 && !start) start = { ...point, dir: dir as Direction };
      else if (tile === 'b') berrySigns.push(point);
      else if (tile === 'd') dewSigns.push(point);
      else if (tile === 'a' || tile === '@') {
        aphids.push({ ...point, id: 'a' + (aphids.length + 1) });
        if (tile === '@') nest = point;
      } else if (tile !== '#') throw new Error('Invalid canopy tile ' + tile);
    }
  }
  if (!start || !aphids.length) throw new Error('A branch needs Ruby and at least one aphid');
  return { deck, start, aphids, berrySigns, dewSigns, nest };
}

const inputs = {
  in_ahead: ['branchAhead', 'Ahead'],
  in_left: ['branchL', 'Left'],
  in_right: ['branchR', 'Right'],
  in_shadow: ['skyShadow', 'Owl'],
  in_berry: ['berrySign', 'Berry'],
  in_dew: ['dewSign', 'Dew'],
  power: ['bias', 'Always'],
};
const outputs = {
  out_walk: ['walk', 'Walk'],
  out_turnL: ['turnL', 'Turn left'],
  out_turnR: ['turnR', 'Turn right'],
};
type Input = keyof typeof inputs;
type Output = keyof typeof outputs;

function terminals(sensors: Input[], actions: Output[]): BrainNode[] {
  return [
    ...sensors.map((id, i): BrainNode => {
      const [key, label] = inputs[id];
      const pos = { id, label, fixed: true, x: 86, y: 350 * (i + .5) / sensors.length };
      return id === 'power' ? { ...pos, kind: 'bias', biasValue: 1 } : { ...pos, kind: 'input', key };
    }),
    ...actions.map((id, i): BrainNode => {
      const [key, label] = outputs[id];
      return { id, key, label, kind: 'output', fixed: true, x: 634, y: 350 * (i + .5) / actions.length };
    }),
  ];
}

function neuron(id: string, threshold: number, x = 360, y = 175): BrainNode {
  return { id, kind: 'neuron', threshold, x, y };
}

function owl(id: string, from: [number, number], to: [number, number],
  periodTicks: number, phaseOffset: number, shadowRadius: number): HawkPatrol {
  return { id, from: { gx: from[0], gy: from[1] }, to: { gx: to[0], gy: to[1] }, periodTicks, phaseOffset, shadowRadius };
}

type Plan = Pick<CanopyLevelSpec, 'id' | 'title' | 'scenery' | 'briefing' | 'hint' | 'lesson'
  | 'tutorial' | 'showWeightBadges'> & {
  rows: string[];
  sensors: Input[];
  actions: Output[];
  hawks?: HawkPatrol[];
  starter?: BrainGraph;
  hintSolution: BrainGraph;
  speedSolution?: BrainGraph;
  par: { maxBlocks: number; maxTicks: number };
  maxTicks?: number;
};

// Tools unlock monotonically up the oak and are never taken away once earned:
// L1-2: +1 wire | L3: +Neuron | L4-14: -1/+1 | L15: -2/+2 | L16-20: +Self-loop
function unlockedWeights(index: number): DiscreteWeight[] {
  if (index <= 3) return [1];
  if (index <= 14) return [-1, 1];
  return [-2, -1, 1, 2];
}

function level(plan: Plan, i: number): CanopyLevelSpec {
  const index = i + 1;
  const { rows, sensors, actions, starter, hintSolution, speedSolution, ...spec } = plan;
  const fixed = terminals(sensors, actions);
  const board = (parts: BrainGraph) => ({ nodes: [...fixed, ...parts.nodes], wires: parts.wires });
  return {
    ...spec, ...layout(rows), chapter: 1, index,
    hawks: plan.hawks ?? [],
    settleTicksAfterWin: 0,
    maxTicks: plan.maxTicks ?? Math.max(18, plan.par.maxTicks * 2),
    allowedWeights: unlockedWeights(index),
    allowDecay: false,
    palette: index >= 3 ? ['neuron'] : [],
    allowSelfLoop: index >= 16,
    initialBrain: { nodes: fixed, wires: [] },
    starter: starter && board(starter),
    hintSolution: board(hintSolution),
    speedSolution: speedSolution && board(speedSolution),
  };
}

// Small reusable pieces of a solution. They are examples for the lightbulb,
// never a wiring checklist for a win.
const walk = wire('in_ahead', 'out_walk');
const right = wire('in_right', 'out_turnR');
const left = wire('in_left', 'out_turnL');
const straightR = wire('in_ahead', 'out_turnR', -1);
const straightL = wire('in_ahead', 'out_turnL', -1);
const wait = wire('in_shadow', 'out_walk', -1);
const waitR = wire('in_shadow', 'out_turnR', -1);
const waitL = wire('in_shadow', 'out_turnL', -1);
const clockwise = [walk, wire('power', 'out_turnR'), straightR];
const bends = [walk, right, straightR, left, straightL];
const leftFirst = [walk, left, straightL, wire('power', 'out_turnR'), straightR, wire('in_left', 'out_turnR', -1)];
const bothTurns: Output[] = ['out_walk', 'out_turnL', 'out_turnR'];
const oneTurn: Output[] = ['out_walk', 'out_turnR'];
const sides: Input[] = ['in_ahead', 'in_left', 'in_right'];
const circuit = (wires: BrainWire[], ...nodes: BrainNode[]): BrainGraph => ({ nodes, wires });
const remember = [wire('in_berry', 'memory'), wire('memory', 'memory')];
const forget = wire('in_dew', 'memory', -1);
const steer = [right, straightR, wire('memory', 'out_turnL'), straightL, wire('memory', 'out_turnR', -1)];
const memory = neuron('memory', 1, 360, 282);
const berryLeft = [
  walk, wire('in_left', 'both'), wire('in_berry', 'both'),
  wire('both', 'out_turnL'), straightL, right, straightR, wire('both', 'out_turnR', -1),
];
const outerRight = [walk, right, straightR, left, wire('in_right', 'out_turnL', -1), straightL];

const plans: Plan[] = [
  // Mossy Roots
  {
    id: 'ch1_lv1_full_steam', title: 'First Footing', scenery: 'glade',
    briefing: 'Help Ruby eat every aphid on her way up the oak.',
    lesson: 'Join the gold dots to reach the aphids.',
    hint: 'Drag between the gold dots.',
    rows: ['>#a#a#a'],
    sensors: ['in_ahead'], actions: ['out_walk'], tutorial: 'wire',
    hintSolution: circuit([walk]),
    par: { maxBlocks: 0, maxTicks: 6 },
  },
  {
    id: 'ch1_wrong_way', title: 'Wrong Way, Ruby!', scenery: 'glade',
    briefing: 'Ruby is facing the edge. Which way is the root?',
    hint: 'Match each eye to its arrow.',
    rows: ['^a##a#a'],
    sensors: ['in_ahead', 'in_right'], actions: oneTurn,
    hintSolution: circuit([walk, right]),
    par: { maxBlocks: 0, maxTicks: 7 },
  },
  {
    id: 'ch1_twin_branches', title: 'Twin Branches', scenery: 'glade',
    briefing: 'Empty turns jut along the bark. Turn right only at the three-way crossing.',
    lesson: 'Two bolts need two sparks at once.',
    hint: 'Combine Left and Right in a two-bolt neuron.',
    rows: [
      '..#.#',
      '>a#a#',
      '.#..#',
      '....a',
    ],
    sensors: sides, actions: oneTurn, tutorial: 'threshold',
    starter: circuit([walk], neuron('both', 1, 360, 245)),
    hintSolution: circuit([
      walk,
      wire('in_left', 'both'), wire('in_right', 'both'),
      wire('both', 'out_turnR'),
    ], neuron('both', 2, 360, 245)),
    par: { maxBlocks: 1, maxTicks: 7 },
  },
  {
    id: 'ch1_lv3_eye_in_sky', title: 'Eye in the Sky', scenery: 'glade',
    briefing: 'An owl sees every movement in its shadow. Stay still until it passes.',
    lesson: 'A pink wire takes one spark away. Stay still in the owl’s shadow.',
    hint: 'Put a pink brake on Walk.',
    rows: ['>#a##a#a'],
    sensors: ['in_ahead', 'in_shadow'], actions: ['out_walk'], tutorial: 'weight', showWeightBadges: true,
    hawks: [owl('bridge', [2.8, -2.6], [3.6, 3.2], 9, 0, 1.45)],
    starter: circuit([walk]),
    hintSolution: circuit([walk, wait]),
    par: { maxBlocks: 0, maxTicks: 10 },
  },

  // Brookside Boughs
  {
    id: 'ch1_first_bend', title: 'First Bend', scenery: 'brook',
    briefing: 'After turning, Ruby sees the old branch on her right. Stop her from turning back.',
    lesson: 'Pink wires can brake turns too.',
    hint: 'Let Ahead brake the turn.',
    rows: [
      '>a##',
      '...a',
      '...#',
      '...a',
    ],
    sensors: ['in_ahead', 'in_right'], actions: oneTurn, showWeightBadges: true,
    starter: circuit([walk, right]),
    hintSolution: circuit([walk, right, straightR]),
    par: { maxBlocks: 0, maxTicks: 7 },
  },
  {
    id: 'ch1_shadow_bend', title: 'Shadow Bend', scenery: 'brook',
    briefing: 'The owl follows the branch around the corner. Even a turn can give Ruby away.',
    hint: 'Freeze both feet and turns.',
    rows: [
      '>#a##',
      '....a',
      '....#',
      '....a',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_right'], actions: oneTurn,
    hawks: [owl('bend', [.7, -1.7], [6.94, 1.42], 10, 0, .83)],
    hintSolution: circuit([walk, wait, right, straightR, waitR]),
    par: { maxBlocks: 0, maxTicks: 10 },
  },
  {
    id: 'ch1_lv5_new_directions', title: 'Winding Boughs', scenery: 'brook',
    briefing: 'The boughs bend both ways. Keep going straight whenever you can.',
    hint: 'Give both turns a brake.',
    rows: [
      '>a#...',
      '..#..a',
      '..a..#',
      '..##a#',
    ],
    sensors: sides, actions: bothTurns,
    hintSolution: circuit(bends),
    par: { maxBlocks: 0, maxTicks: 13 },
  },

  // Owl’s Hollow
  {
    id: 'ch1_wild_berries', title: 'Wild Berries', scenery: 'hollow',
    briefing: 'Turn right at the first fork. At the berries, choose the left branch instead.',
    lesson: 'Berry lights up when Ruby steps on it.',
    hint: 'Let Berry switch the turn.',
    rows: [
      '...#...',
      '>a##...',
      '...a...',
      '...#...',
      '..#b##a',
    ],
    sensors: ['in_ahead', 'in_right', 'in_berry'], actions: bothTurns,
    hintSolution: circuit([walk, right, straightR, wire('in_berry', 'out_turnL'), straightL, wire('in_berry', 'out_turnR', -1)]),
    par: { maxBlocks: 0, maxTicks: 11 },
  },
  {
    id: 'ch1_lv2_not_so_fast', title: 'Berry Fork', scenery: 'hollow',
    briefing: 'One berry sits on a right-only bend. Turn left only when Ruby sees both a berry and a left branch.',
    hint: 'Combine Left and Berry in a two-bolt neuron.',
    rows: [
      '.#.#',
      '>a##',
      '...a',
      '.#.#',
      '.b#b',
      '.#..',
      '.a..',
    ],
    sensors: [...sides, 'in_berry'], actions: bothTurns,
    hintSolution: circuit(berryLeft, neuron('both', 2, 360, 238)),
    par: { maxBlocks: 1, maxTicks: 13 },
  },
  {
    id: 'ch1_owls_gauntlet', title: 'Owl’s Gauntlet', scenery: 'hollow',
    briefing: 'Two owls take turns watching the bends. One eye can spot either shadow.',
    hint: 'Every action needs an owl brake.',
    rows: [
      '...#a#a',
      '...#...',
      '#a##...',
      '#......',
      '^......',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right'], actions: bothTurns,
    hawks: [
      owl('low', [-1.6, 1.6], [4.64, 3.16], 10, 0, .87),
      owl('high', [2.8, 4.2], [3.6, -2], 12, 8, 1.2),
    ],
    hintSolution: circuit([...bends, wait, waitR, waitL]),
    par: { maxBlocks: 0, maxTicks: 17 },
  },
  {
    id: 'ch1_lv4_turn_better', title: 'The Mossy Ring', scenery: 'hollow',
    briefing: 'Circle the mossy ring. Which way around takes fewer turns?',
    lesson: 'Always gives a spark, even at an edge.',
    hint: 'Brake Always while there’s a path ahead.',
    rows: [
      '>#a#',
      'a..#',
      '#..a',
      '#a##',
    ],
    sensors: ['in_ahead', 'power'], actions: bothTurns,
    hintSolution: circuit(clockwise),
    par: { maxBlocks: 0, maxTicks: 14 }, maxTicks: 32,
  },

  // Berry Canopy
  {
    id: 'ch1_there_and_back', title: 'There and Back', scenery: 'canopy',
    briefing: 'One aphid is behind Ruby. Can the same turn take her all the way around?',
    hint: 'Turn twice at the tip.',
    rows: ['a', '#', '#', 'v', 'a', '#', 'a'],
    sensors: ['in_ahead', 'power'], actions: oneTurn,
    hintSolution: circuit(clockwise),
    par: { maxBlocks: 0, maxTicks: 11 },
  },
  {
    id: 'ch1_brookside_fork', title: 'Canopy Fork', scenery: 'canopy',
    briefing: 'Visit both arms of the fork. Take the shorter arm first to save a few steps.',
    hint: 'Prefer left. Otherwise turn right at an edge.',
    rows: [
      '....a',
      '....#',
      '..a##',
      '..#.#',
      '>a#.#',
      '....#',
      '....a',
    ],
    sensors: ['in_ahead', 'in_left', 'power'], actions: bothTurns,
    hintSolution: circuit(leftFirst),
    par: { maxBlocks: 0, maxTicks: 19 },
  },
  {
    // Mastery #1: Efficiency (0 blocks outer loop, 29t) vs Speed (1 thr=2 neuron shortcut, 14t)
    id: 'ch1_canopy_shortcut', title: 'Canopy Shortcut', scenery: 'canopy',
    briefing: 'A long safe rim loops around the west, while a berry fork cuts straight through the leaves.',
    hint: 'Take the outer rim with direct wires.',
    rows: [
      '####..#',
      '#..#.>#',
      '#..#..#',
      '#..#..a',
      '#..b##b',
      '#..#...',
      '##aa...',
    ],
    sensors: [...sides, 'in_berry'], actions: bothTurns,
    hintSolution: circuit(outerRight),
    speedSolution: circuit(berryLeft, neuron('both', 2, 360, 238)),
    par: { maxBlocks: 0, maxTicks: 14 }, maxTicks: 46,
  },
  {
    id: 'ch1_double_sparks', title: 'Double Sparks', scenery: 'canopy',
    briefing: 'Turn around at the berry tip, then steer past both a berry bend and a berry fork.',
    lesson: 'Tap a wire to double its sparks.',
    hint: 'Double Right so it survives one brake, and double both Ahead brakes.',
    rows: [
      '...#.',
      'ba<#.',
      '...#.',
      '.##b.',
      '.a...',
      '#b#a#',
    ],
    sensors: [...sides, 'in_berry'], actions: bothTurns, showWeightBadges: true,
    hintSolution: circuit([
      walk,
      left, wire('in_right', 'out_turnL', -1), wire('in_berry', 'out_turnL'), wire('in_ahead', 'out_turnL', -2),
      wire('in_right', 'out_turnR', 2), wire('in_left', 'out_turnR', -1), wire('in_berry', 'out_turnR', -1), wire('in_ahead', 'out_turnR', -2),
    ]),
    par: { maxBlocks: 0, maxTicks: 19 }, maxTicks: 38,
  },

  // Twilight Crown
  {
    id: 'ch1_remember', title: 'Remember the Berry', scenery: 'twilight',
    briefing: 'The forks look alike. Turn right at the first and remember the berry to turn left at the second.',
    lesson: 'Loop a spark back to remember a berry.',
    hint: 'Remember Berry with a one-spark loop.',
    rows: [
      '..#..',
      '>a#..',
      '..b..',
      '..#..',
      '.#a#a',
    ],
    sensors: ['in_ahead', 'in_right', 'in_berry'], actions: bothTurns,
    tutorial: 'loop',
    starter: circuit([], memory),
    hintSolution: circuit([walk, ...remember, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 9 },
  },
  {
    // Mastery #2: Efficiency (0 blocks outer detour, 23t) vs Speed (1 memory neuron shortcut, 16t)
    id: 'ch1_lv6_canopy_explorer', title: 'Twilight Bridge', scenery: 'twilight',
    briefing: 'An owl sweeps across the inner bridge. Follow the far rim, or remember the berry to cut across.',
    hint: 'Brake Walk for the owl and hug the right rim.',
    rows: [
      '>###b#####',
      '..#..#...#',
      '.....a...#',
      '.....#...#',
      '.....#a#a#',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right', 'in_berry'], actions: bothTurns,
    hawks: [owl('bridge', [4.5, 6.2], [5.5, -2.2], 10, 4, 1.35)],
    hintSolution: circuit([walk, wait, right, straightR]),
    speedSolution: circuit([
      walk, wait, ...remember,
      right, wire('memory', 'out_turnR'), straightR, wire('in_left', 'out_turnR', -1),
      left, straightL,
    ], memory),
    par: { maxBlocks: 0, maxTicks: 16 }, maxTicks: 46,
  },
  {
    id: 'ch1_fresh_dew', title: 'Fresh Dew', scenery: 'twilight',
    briefing: 'Right, left, then right again. A berry sets the memory; a drop of dew can clear it.',
    lesson: 'Dew lights up when Ruby steps on it.',
    hint: 'Send Dew into memory with a pink wire.',
    rows: [
      'a.....',
      '#....#',
      '#d#a##',
      '#..#.#',
      '##.b..',
      '...#a<',
      '...#..',
    ],
    sensors: ['in_ahead', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    hintSolution: circuit([walk, ...remember, forget, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 13 },
  },
  {
    // Mastery #3: Efficiency (0 blocks outer loop, 25t) vs Speed (1 set/reset memory shortcut, 17t)
    id: 'ch1_misty_boughs', title: 'Misty Boughs', scenery: 'twilight',
    briefing: 'A decoy waits past the dewdrop. Loop around the misty edge, or take the fast berry shortcut.',
    hint: 'Brake Walk for the owl and hug the right rim.',
    rows: [
      '>##b######',
      '..#.a....#',
      '....d....#',
      '...##....#',
      '....#a#a##',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    hawks: [owl('mist', [3.6, 6.5], [4.5, -2.8], 12, 3, 1.35)],
    hintSolution: circuit([walk, wait, right, straightR]),
    speedSolution: circuit([
      walk, wait, ...remember, forget,
      right, wire('memory', 'out_turnR'), straightR, wire('in_left', 'out_turnR', -1),
      left, straightL,
    ], memory),
    par: { maxBlocks: 0, maxTicks: 16 }, maxTicks: 50,
  },
  {
    // Mastery #4 + Grand Finale: Efficiency (1 set/reset memory neuron, 27t) vs Speed (2 neurons + thr=2 shortcut, 19t)
    id: 'ch1_home', title: 'Home at Last', scenery: 'twilight',
    briefing: 'Ruby’s family nest glows just ahead. Climb the crown rim, or cut straight through to the nest.',
    hint: 'Use a berry-and-dew memory loop to steer the three forks.',
    rows: [
      '...####b#d#',
      '....d.#.#.#',
      '##ba#...@.#',
      '.a..#...###',
      '.^.........',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    hawks: [owl('crown', [3.1, 6.2], [3.7, -2.2], 10, 9, 1.35)],
    hintSolution: circuit([walk, wait, ...remember, forget, ...steer], memory),
    speedSolution: circuit([
      walk, wait, ...remember, forget, ...steer,
      wire('in_right', 'both'), wire('memory', 'both'), wire('in_left', 'both', -1),
      wire('both', 'out_turnR', 2),
    ], memory, neuron('both', 2, 454, 103)),
    par: { maxBlocks: 1, maxTicks: 19 }, maxTicks: 54,
  },
];

export const CHAPTER_1_LEVELS = plans.map(level);
