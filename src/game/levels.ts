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
// L1-4: +1 wire | L5-12: -1/+1 | L13-16: +Neuron | L17-20: +Self-loop
function unlockedWeights(index: number): DiscreteWeight[] {
  if (index <= 4) return [1];
  return [-1, 1];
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
    palette: index >= 13 ? ['neuron'] : [],
    allowSelfLoop: index >= 17,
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
const wait = wire('in_shadow', 'out_walk', -1);
const waitR = wire('in_shadow', 'out_turnR', -1);
const clockwise = [walk, wire('power', 'out_turnR')];
const preferRight = [walk, right, left, wire('in_right', 'out_turnL', -1)];
const bothTurns: Output[] = ['out_walk', 'out_turnL', 'out_turnR'];
const oneTurnR: Output[] = ['out_walk', 'out_turnR'];
const sides: Input[] = ['in_ahead', 'in_left', 'in_right'];
const circuit = (wires: BrainWire[], ...nodes: BrainNode[]): BrainGraph => ({ nodes, wires });
const remember = [wire('in_berry', 'memory'), wire('memory', 'memory')];
const forget = wire('in_dew', 'memory', -1);
const steer = [right, wire('memory', 'out_turnL'), wire('memory', 'out_turnR', -1)];
const memory = neuron('memory', 1, 360, 278);
const berryLeft = [
  walk, wire('in_left', 'both'), wire('in_berry', 'both'),
  wire('both', 'out_turnL'), right, wire('both', 'out_turnR', -1),
];
const berryRight = [
  walk, wire('in_right', 'both'), wire('in_berry', 'both'),
  wire('both', 'out_turnR'), left, wire('both', 'out_turnL', -1),
];

const plans: Plan[] = [
  // Act 1 · Mossy Roots (Pure Topologies, +1 Gold Wires Only)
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
    id: 'ch1_first_bend', title: 'First Corner', scenery: 'glade',
    briefing: 'The root bends to Ruby’s right. Wire her right eye to turn the corner.',
    hint: 'Match each eye to its arrow.',
    rows: [
      '>a##',
      '...a',
      '...#',
      '...a',
    ],
    sensors: ['in_ahead', 'in_right'], actions: oneTurnR,
    hintSolution: circuit([walk, right]),
    par: { maxBlocks: 0, maxTicks: 7 },
  },
  {
    id: 'ch1_lv5_new_directions', title: 'Winding Boughs', scenery: 'glade',
    briefing: 'Two bends in a row—first right, then left.',
    hint: 'Connect Ahead, Left and Right.',
    rows: [
      '>a#...',
      '..#...',
      '..a##a',
    ],
    sensors: sides, actions: bothTurns,
    hintSolution: circuit([walk, right, left]),
    par: { maxBlocks: 0, maxTicks: 9 },
  },
  {
    id: 'ch1_lv4_turn_better', title: 'The Mossy Ring', scenery: 'glade',
    briefing: 'Circle the brook without side eyes. Which way around takes fewer steps?',
    lesson: 'Always gives a spark, even at an edge.',
    hint: 'Wire Always to Turn right.',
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

  // Act 2 · Brookside Boughs (Owl Brake, Single Branch, Owl Corner, U-Turn)
  {
    id: 'ch1_lv3_eye_in_sky', title: 'Eye in the Sky', scenery: 'brook',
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
  {
    id: 'ch1_single_branch', title: 'Single Branch', scenery: 'brook',
    briefing: 'At the fork, Left and Right pull equally. Brake Left when Right is open.',
    lesson: 'Pink wires can break ties at a fork.',
    hint: 'Put a pink wire from Right to Turn left.',
    rows: [
      '...#...',
      '>a##...',
      '...#...',
      '...a##a',
    ],
    sensors: sides, actions: bothTurns, showWeightBadges: true,
    starter: circuit([walk, right, left]),
    hintSolution: circuit(preferRight),
    par: { maxBlocks: 0, maxTicks: 10 },
  },
  {
    id: 'ch1_shadow_bend', title: 'Shadow Bend', scenery: 'brook',
    briefing: 'The owl sweeps right across the corner. Even a turn can give Ruby away.',
    hint: 'Put an owl brake on Walk and Turn right.',
    rows: [
      '>#a##',
      '....a',
      '....#',
      '....a',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_right'], actions: oneTurnR,
    hawks: [owl('bend', [.7, -1.7], [6.94, 1.42], 10, 0, .83)],
    hintSolution: circuit([walk, wait, right, waitR]),
    par: { maxBlocks: 0, maxTicks: 10 },
  },
  {
    id: 'ch1_there_and_back', title: 'There and Back', scenery: 'brook',
    briefing: 'One aphid sits behind Ruby. Turn twice at the tip to head back.',
    hint: 'Use Always to turn around at the tip.',
    rows: ['a##>#a'],
    sensors: ['in_ahead', 'power'], actions: bothTurns,
    hintSolution: circuit(clockwise),
    par: { maxBlocks: 0, maxTicks: 9 },
  },

  // Act 3 · Owl’s Hollow (Creative Loops, Bias, Berry & Double Loop)
  {
    id: 'ch1_loop_spur', title: 'Loop & Spur', scenery: 'hollow',
    briefing: 'Grab the aphid on the spur, turn around at the tip, and circle the ring.',
    hint: 'Wire Always to Turn right to turn back at the tip and loop the ring.',
    rows: [
      '##a#..',
      '#..#..',
      'a..#..',
      '>#a##a',
    ],
    sensors: [...sides, 'power'], actions: bothTurns,
    hintSolution: circuit(clockwise),
    par: { maxBlocks: 0, maxTicks: 19 }, maxTicks: 40,
  },
  {
    id: 'ch1_wild_berries', title: 'Wild Berries', scenery: 'hollow',
    briefing: 'Turn right at the first fork. At the berries, choose the left branch instead.',
    lesson: 'Berry lights up when Ruby steps on it.',
    hint: 'Let Berry turn left and brake Turn right.',
    rows: [
      '...#...',
      '>a##...',
      '...a...',
      '...#...',
      '..#b##a',
    ],
    sensors: ['in_ahead', 'in_right', 'in_berry'], actions: bothTurns,
    hintSolution: circuit([walk, right, wire('in_berry', 'out_turnL'), wire('in_berry', 'out_turnR', -1)]),
    par: { maxBlocks: 0, maxTicks: 11 },
  },
  {
    id: 'ch1_brookside_fork', title: 'Canopy Fork', scenery: 'hollow',
    briefing: 'Visit both arms of the fork. Turn left when you can, and turn right at dead ends.',
    hint: 'Prefer Left, and let Always turn right at edges.',
    rows: [
      '...a',
      '...#',
      '.a##',
      '.#.#',
      '>#.#',
      '...a',
    ],
    sensors: ['in_ahead', 'in_left', 'power'], actions: bothTurns,
    hintSolution: circuit([walk, left, wire('power', 'out_turnR'), wire('in_left', 'out_turnR', -1)]),
    par: { maxBlocks: 0, maxTicks: 17 },
  },
  {
    id: 'ch1_figure_eight', title: 'Figure Eight', scenery: 'hollow',
    briefing: 'Two loops cross under an owl’s patrol. Wait out the shadow and trace the whole figure eight.',
    hint: 'Connect both turns and brake Walk for the owl.',
    rows: [
      '>#a#...',
      'a..#...',
      '#..#...',
      '####a##',
      '...#..#',
      '...#a##',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right'], actions: bothTurns,
    hawks: [owl('cross', [3.0, -2.6], [3.5, 8.2], 11, 0, 1.35)],
    hintSolution: circuit([walk, wait, right, left]),
    par: { maxBlocks: 0, maxTicks: 27 }, maxTicks: 54,
  },

  // Act 4 · Berry Canopy (Neuron Intro, Creative Ring, Spaced Practice, Mix)
  {
    id: 'ch1_two_sparks', title: 'Twin Sparks', scenery: 'canopy',
    briefing: 'One berry sits on a right-only bend. Turn left only when Ruby sees both a berry and a left branch.',
    lesson: 'Add a neuron and slide to two bolts—two bolts need two sparks at once.',
    hint: 'Combine Left and Berry in a two-bolt neuron.',
    rows: [
      '....#',
      '..>a#',
      '#...#',
      'b##ab',
      '#....',
      'a....',
    ],
    sensors: [...sides, 'in_berry'], actions: bothTurns, tutorial: 'threshold',
    starter: circuit([walk, right]),
    hintSolution: circuit(berryLeft, neuron('both', 2, 360, 155)),
    par: { maxBlocks: 1, maxTicks: 13 },
  },
  {
    id: 'ch1_crown_ring', title: 'Crown Ring', scenery: 'canopy',
    briefing: 'A ring with a long tail. Loop back with Always, or circle the ring first for a faster route.',
    hint: 'Prefer Left at forks, and turn right at other corners.',
    rows: [
      '...#a##',
      '...#..#',
      '>a##..#',
      '...#..a',
      '...#..#',
      '...####',
      '...#...',
      '...a...',
    ],
    sensors: [...sides, 'power'], actions: bothTurns,
    hintSolution: circuit([walk, left, wire('power', 'out_turnR'), wire('in_left', 'out_turnR', -1)]),
    par: { maxBlocks: 0, maxTicks: 23 }, maxTicks: 48,
  },
  {
    id: 'ch1_lv2_not_so_fast', title: 'Berry Fork', scenery: 'canopy',
    briefing: 'A longer branch with another decoy berry. Build a two-bolt neuron from scratch.',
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
    id: 'ch1_lv6_canopy_explorer', title: 'Quiet Canopy', scenery: 'canopy',
    briefing: 'Pause for the owl on the lower bridge, follow left turns up the arch, and turn right only when you see both a berry and a right branch.',
    hint: 'Freeze Walk for the owl, default Left, and combine Right and Berry in a two-bolt neuron.',
    rows: [
      '.a.....',
      '.#.....',
      '.b####b',
      '.#....#',
      '......a',
      '>a#####',
      '......#',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_left', 'in_right', 'in_berry'], actions: bothTurns,
    hawks: [owl('canopy', [3.0, 9.2], [3.5, 0.8], 11, 1, 1.3)],
    hintSolution: circuit([...berryRight, wait], neuron('both', 2, 360, 260)),
    par: { maxBlocks: 1, maxTicks: 21 },
  },

  // Act 5 · Twilight Crown (Isolated Memory → Memory Loop → Dew Reset → Cozy Finale)
  {
    id: 'ch1_keep_spark', title: 'Keep the Spark', scenery: 'twilight',
    briefing: 'The berry is far behind the corner. Loop the neuron back to itself so it remembers the spark.',
    lesson: 'Loop a spark back to remember the berry.',
    hint: 'Loop the neuron back to itself.',
    rows: [
      '>b#a#',
      '....#',
      '....a',
    ],
    sensors: ['in_ahead', 'in_berry'], actions: oneTurnR, tutorial: 'loop',
    starter: circuit([walk, wire('in_berry', 'memory'), wire('memory', 'out_turnR')], neuron('memory', 1, 360, 240)),
    hintSolution: circuit([walk, wire('in_berry', 'memory'), wire('memory', 'memory'), wire('memory', 'out_turnR')], neuron('memory', 1, 360, 240)),
    par: { maxBlocks: 1, maxTicks: 7 },
  },
  {
    id: 'ch1_remember', title: 'Memory Ring', scenery: 'twilight',
    briefing: 'Without memory, Ruby circles the ring forever. Remember the berry to break out down the exit branch.',
    hint: 'Remember Berry with a self-loop, then switch the turn to Left.',
    rows: [
      '>#a#.',
      '#..#.',
      '#..a.',
      '#..#.',
      '##b#.',
      '#....',
      'a....',
    ],
    sensors: ['in_ahead', 'in_right', 'in_berry'], actions: bothTurns,
    hintSolution: circuit([walk, ...remember, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 15 },
  },
  {
    id: 'ch1_fresh_dew', title: 'Fresh Dew', scenery: 'twilight',
    briefing: 'Right, left, then right again. A berry sets the memory; a drop of dew can clear it.',
    lesson: 'Dew lights up when Ruby steps on it.',
    hint: 'Send Dew into memory with a pink wire.',
    rows: [
      '..#...',
      '>a#...',
      '..b.##',
      '..#..#',
      '.#a#d#',
      '.....#',
      '.....a',
    ],
    sensors: ['in_ahead', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    hintSolution: circuit([walk, ...remember, forget, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 13 },
  },
  {
    id: 'ch1_home', title: 'Home at Last', scenery: 'twilight',
    briefing: 'Ruby’s family nest glows just ahead. Remember the berry, clear it at the dew, and freeze for the owl.',
    hint: 'Combine your memory loop, dew reset and an owl brake on Walk.',
    rows: [
      '..#.....',
      '>a#.....',
      '..b...##',
      '..#....#',
      '.#a#d###',
      '.......#',
      '.......@',
    ],
    sensors: ['in_ahead', 'in_shadow', 'in_right', 'in_berry', 'in_dew'], actions: bothTurns,
    hawks: [owl('crown', [5.0, 8.2], [5.4, -2.2], 12, 6, 1.25)],
    hintSolution: circuit([walk, wait, ...remember, forget, ...steer], memory),
    par: { maxBlocks: 1, maxTicks: 16 },
  },
];

export const CHAPTER_1_LEVELS = plans.map(level);
