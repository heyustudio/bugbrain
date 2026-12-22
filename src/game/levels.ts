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
  | 'tutorial' | 'showWeightBadges' | 'allowSelfLoop' | 'neuronBrakesOnly'> & {
  rows: string[];
  sensors: Input[];
  actions: Output[];
  weights?: DiscreteWeight[];
  hawks?: HawkPatrol[];
  starter?: BrainGraph;
  hintSolution: BrainGraph;
  par: { maxBlocks: number; maxTicks: number };
  maxTicks?: number;
};

function level(plan: Plan, i: number): CanopyLevelSpec {
  const { rows, sensors, actions, weights, starter, hintSolution, ...spec } = plan;
  const fixed = terminals(sensors, actions);
  const board = (parts: BrainGraph) => ({ nodes: [...fixed, ...parts.nodes], wires: parts.wires });
  return {
    ...spec, ...layout(rows), chapter: 1, index: i + 1,
    hawks: plan.hawks ?? [],
    settleTicksAfterWin: 0,
    maxTicks: plan.maxTicks ?? Math.max(18, plan.par.maxTicks * 2),
    allowedWeights: weights ?? [-1, 1], allowDecay: false,
    palette: hintSolution.nodes.length ? ['neuron'] : [],
    initialBrain: { nodes: fixed, wires: [] },
    starter: starter && board(starter),
    hintSolution: board(hintSolution),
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
const twins = [wire('in_left', 'both'), wire('in_right', 'both')];
const bothTurns: Output[] = ['out_walk', 'out_turnL', 'out_turnR'];
const oneTurn: Output[] = ['out_walk', 'out_turnR'];
const sides: Input[] = ['in_ahead', 'in_left', 'in_right'];
const doubles: DiscreteWeight[] = [-2, -1, 1, 2];
const circuit = (wires: BrainWire[], ...nodes: BrainNode[]): BrainGraph => ({ nodes, wires });
const remember = [wire('in_berry', 'memory'), wire('memory', 'memory')];
const forget = wire('in_dew', 'memory', -1);
// Build the left turn before the final brake. Sending an untuned positive
// signal to Right alone can already win by taking three rights instead.
const steer = [right, straightR, wire('memory', 'out_turnL'), straightL, wire('memory', 'out_turnR', -1)];
const memory = neuron('memory', 1, 360, 282);

const plans: Plan[] = [
  // Mossy Roots
  {
    id: 'ch1_lv1_full_steam', title: 'First Footing', scenery: 'glade',
    briefing: 'Help Ruby eat every aphid on her way up the oak.',
    lesson: 'Join the gold dots to reach the aphids.',
    hint: 'Drag between the gold dots.',
    rows: ['>#a#a#a'],
    sensors: ['in_ahead'], actions: ['out_walk'], weights: [1], tutorial: 'wire',
    hintSolution: circuit([walk]),
    par: { maxBlocks: 0, maxTicks: 6 },
  },
  {
    id: 'ch1_wrong_way', title: 'Wrong Way, Ruby!', scenery: 'glade',
    briefing: 'Ruby is facing the edge. Which way is the root?',
    lesson: 'Ruby sees a branch on her right.',
    hint: 'Match each eye to its arrow.',
    rows: ['^a##a#a'],
    sensors: ['in_ahead', 'in_right'], actions: oneTurn, weights: [1],
    hintSolution: circuit([walk, right]),
    par: { maxBlocks: 0, maxTicks: 7 },
  },
  {
    id: 'ch1_first_bend', title: 'First Bend', scenery: 'glade',
    briefing: 'After turning, Ruby sees the old branch on her right. Stop her from turning back.',
    lesson: 'A pink wire takes one spark away.',
    hint: 'Let Ahead brake the turn.',
    rows: [
      '>a##',
      '...a',
      '...#',
      '...a',
    ],
    sensors: ['in_ahead', 'in_right'], actions: oneTurn, tutorial: 'weight', showWeightBadges: true,
    starter: circuit([walk, right]),
    hintSolution: circuit([walk, right, straightR]),
    par: { maxBlocks: 0, maxTicks: 7 },
  },
  {
    id: 'ch1_lv5_new_directions', title: 'Winding Roots', scenery: 'glade',
    briefing: 'The roots bend both ways. Keep going straight whenever you can.',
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

  // Brookside Boughs
  {
    id: 'ch1_lv4_turn_better', title: 'The Mossy Ring', scenery: 'brook',
    briefing: 'Circle the brook. Which way around takes fewer turns?',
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
  {
    id: 'ch1_there_and_back', title: 'There and Back', scenery: 'brook',
    briefing: 'One aphid is behind Ruby. Can the same turn take her all the way around?',
    hint: 'Turn twice at the tip.',
    rows: ['a', '#', '#', 'v', 'a', '#', 'a'],
    sensors: ['in_ahead', 'power'], actions: oneTurn,
    hintSolution: circuit(clockwise),
    par: { maxBlocks: 0, maxTicks: 11 },
  },
  {
    id: 'ch1_brookside_fork', title: 'Brookside Fork', scenery: 'brook',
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
    hintSolution: circuit([walk, left, straightL, wire('power', 'out_turnR'), straightR, wire('in_left', 'out_turnR', -1)]),
    par: { maxBlocks: 0, maxTicks: 19 },
  },

  // Owl’s Hollow
  {
    id: 'ch1_lv3_eye_in_sky', title: 'Eye in the Sky', scenery: 'hollow',
    briefing: 'An owl sees every movement in its shadow. Stay still until it passes.',
    lesson: 'Stay still in the owl’s shadow.',
    hint: 'Put a pink brake on Walk.',
    rows: ['>#a##a#a'],
    sensors: ['in_ahead', 'in_shadow'], actions: ['out_walk'], showWeightBadges: true,
    hawks: [owl('bridge', [2.8, -2.6], [3.6, 3.2], 9, 0, 1.45)],
    hintSolution: circuit([walk, wait]),
    par: { maxBlocks: 0, maxTicks: 10 },
  },
  {
    id: 'ch1_shadow_bend', title: 'Shadow Bend', scenery: 'hollow',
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
      owl('high', [2.8, 4.3], [3.4, 0], 10, 7, 1.2),
    ],
    hintSolution: circuit([...bends, wait, waitR, waitL]),
    par: { maxBlocks: 0, maxTicks: 17 },
  },
  {
    id: 'ch1_sunlit_spiral', title: 'Sunlit Spiral', scenery: 'hollow',
    briefing: 'The owls are asleep. Follow the curl of the branch to a sunny little nook.',
    hint: 'Remember the mossy ring?',
    rows: [
      '>#a##',
      '....#',
      '##a.a',
      '#...#',
      'a####',
    ],
    sensors: ['in_ahead', 'power'], actions: bothTurns,
    hintSolution: circuit(clockwise),
    par: { maxBlocks: 0, maxTicks: 20 },
  },

  // Berry Canopy
  {
    id: 'ch1_lv2_not_so_fast', title: 'Twin Branches', scenery: 'canopy',
    briefing: 'Only the real fork has branches on both sides. Wait for two sparks at once.',
    lesson: 'Two bolts need two sparks at once.',
    hint: 'Feed both sides into one neuron.',
    rows: [
      '..#.#',
      '>a#a#',
      '.#..#',
      '....a',
    ],
    sensors: sides, actions: oneTurn, weights: [1], tutorial: 'threshold',
    starter: circuit([walk], neuron('both', 1, 360, 238)),
    hintSolution: circuit([walk, ...twins, wire('both', 'out_turnR')], neuron('both', 2, 360, 238)),
    par: { maxBlocks: 1, maxTicks: 7 },
  },
  {
    id: 'ch1_crossroads', title: 'Crossroads Filter', scenery: 'canopy',
    briefing: 'At the crossroads Ruby sees three paths. Brake the neuron until only the two sides remain.',
    lesson: 'This time, put the brake on the neuron.',
    hint: 'Let Ahead cancel one of the two sparks.',
    rows: [
      '..#...#',
      '>a##a##',
      '..#.#.a',
      '......#',
      '......a',
    ],
    sensors: sides, actions: oneTurn, neuronBrakesOnly: true,
    hintSolution: circuit([walk, ...twins, wire('in_ahead', 'both', -1), wire('both', 'out_turnR')], neuron('both', 2)),
    par: { maxBlocks: 1, maxTicks: 10 },
  },
  {
    id: 'ch1_wild_berries', title: 'Wild Berries', scenery: 'canopy',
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
    id: 'ch1_double_sparks', title: 'Double Sparks', scenery: 'canopy',
    briefing: 'Turn at the twin fork, then turn around at the berry tip. Pass the other berries without turning.',
    lesson: 'Give the neuron two sparks with one wire.',
    hint: 'Double Berry and the Ahead brake.',
    rows: [
      '.#....a',
      '>bab#a#',
      '...#..a',
      '......#',
      '......a',
      '......b',
    ],
    sensors: [...sides, 'in_berry'], actions: oneTurn, weights: doubles, neuronBrakesOnly: true,
    hintSolution: circuit([walk, ...twins, wire('in_berry', 'both', 2), wire('in_ahead', 'both', -2),
      wire('both', 'out_turnR')], neuron('both', 2)),
    par: { maxBlocks: 1, maxTicks: 18 },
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
    sensors: ['in_ahead', 'in_right', 'in_berry'], actions: bothTurns, weights: doubles,
    tutorial: 'loop', allowSelfLoop: true,
    starter: circuit([], memory),
    hintSolution: circuit([walk, ...remember, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 9 },
  },
  {
    id: 'ch1_lv6_canopy_explorer', title: 'Twilight Bridge', scenery: 'twilight',
    briefing: 'An owl guards the bridge after the berry. Ruby needs to remember even when she stops.',
    hint: 'Brake Walk. Keep the loop lit.',
    rows: [
      '........a',
      '........a',
      '........#',
      '##b#a####',
      '.a......#',
      '.^.......',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right', 'in_berry'], actions: bothTurns,
    weights: doubles, allowSelfLoop: true,
    hawks: [owl('bridge', [3.6, 5.6], [4.4, 0], 10, 8, 1.4)],
    hintSolution: circuit([walk, wait, ...remember, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 16 },
  },
  {
    id: 'ch1_fresh_dew', title: 'Fresh Dew', scenery: 'twilight',
    briefing: 'Right, left, then right again. A berry sets the memory. A drop of dew clears it.',
    lesson: 'A pink wire from Dew clears the loop.',
    hint: 'Send Dew into the memory with −1.',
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
    weights: doubles, allowSelfLoop: true,
    hintSolution: circuit([walk, ...remember, forget, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 13 },
  },
  {
    id: 'ch1_misty_boughs', title: 'Misty Boughs', scenery: 'twilight',
    briefing: 'One berry, two left turns. The owl will swoop twice before Ruby reaches the dew.',
    hint: 'Freeze her feet and her left turn, but keep the memory lit.',
    rows: [
      '..#####a',
      '..##.d..',
      '>a#..#..',
      '#.b..a..',
      '#.#..#..',
      '####a#..',
      '.....#..',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    weights: doubles, allowSelfLoop: true,
    hawks: [owl('mist', [8, 7], [1, 3], 10, 1, 1.1)],
    hintSolution: circuit([walk, wait, ...remember, forget, ...steer, waitL], memory),
    par: { maxBlocks: 1, maxTicks: 23 },
  },
  {
    id: 'ch1_home', title: 'Home at Last', scenery: 'twilight',
    briefing: 'At a lone bend, turn left, even if it takes two turns. At twin forks, go right unless the berry is still in mind.',
    hint: 'Use one neuron for twins and one for memory.',
    rows: [
      '#...#.....',
      'a#<#a.....',
      '..#.b.....',
      '....#.###.',
      '..#.a..#..',
      '..####d#..',
      '..#....#..',
      '.......##@',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    weights: doubles, allowSelfLoop: true,
    hawks: [owl('crown', [1, 3.6], [7, 3.6], 11, 2, 1.38)],
    hintSolution: circuit([walk, wait, ...twins, ...remember, forget,
      wire('both', 'out_turnR'), wire('memory', 'out_turnR', -1), left, wire('in_right', 'out_turnL'),
      wire('both', 'out_turnL', -2), wire('memory', 'out_turnL'), wire('in_ahead', 'out_turnL', -2)],
      neuron('both', 2, 454, 103), memory),
    par: { maxBlocks: 2, maxTicks: 27 },
  },
];

export const CHAPTER_1_LEVELS = plans.map(level);
