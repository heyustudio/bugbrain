import { TrainingSample, Vec3 } from '../engine/types';
import { LevelSpec } from './types';

const RED: Vec3 = [2, 0, 0];
const GREEN: Vec3 = [0, 2, 0];
const BLUE: Vec3 = [0, 0, 2];

const mimicPracticeSamples: TrainingSample[] = [
  // Small + Blue => Toxic (0)
  { inputs: { size: 0.15, redness: 0.2 }, targets: { eat: 0 } },
  // Small + Red => Edible (2)
  { inputs: { size: 0.2, redness: 1.85 }, targets: { eat: 2 } },
  // Big + Blue => Edible (2)
  { inputs: { size: 1.85, redness: 0.15 }, targets: { eat: 2 } },
  // Big + Red => Toxic (0)
  { inputs: { size: 1.8, redness: 1.9 }, targets: { eat: 0 } },
  // Extra noisy variations
  { inputs: { size: 0.3, redness: 0.25 }, targets: { eat: 0 } },
  { inputs: { size: 0.1, redness: 1.7 }, targets: { eat: 2 } },
  { inputs: { size: 1.75, redness: 0.3 }, targets: { eat: 2 } },
  { inputs: { size: 1.9, redness: 1.7 }, targets: { eat: 0 } },
];

export const VERTICAL_SLICE_LEVELS: LevelSpec[] = [
  // =========================================================================
  // ACT 1 — LEVEL 3: EYE IN THE SKY
  // =========================================================================
  {
    id: 'l3-eye-in-the-sky',
    number: 3,
    act: 1,
    actTitle: 'Act 1 · Pest Automation',
    title: 'Eye in the Sky',
    subtitle: 'Thresholds & Negative Weights',
    stageMode: 'branch-walk',
    bossMemo:
      'Welcome to Pest Automation! Guide our mechanical ladybug across the branch to collect every aphid and park safely at the flag. Caution: flimsy twigs (signal 1) snap under weight, and the department hawk swoops overhead whenever Sky Shadow fires!',
    hint:
      'Add a Neuron with Threshold = 2. Wire Branch Ahead (+1) so only sturdy bark (2) meets the threshold, and wire Sky Shadow (-2) into the same Neuron so the bug freezes whenever the hawk passes!',
    realAINote:
      'You just built an Artificial Neuron with excitatory (+1) and inhibitory (-2) synapses plus a firing threshold—the classic McCulloch–Pitts / Perceptron unit that underlies every neural network.',
    palette: ['neuron'],
    neuronModes: ['threshold'],
    defaultNeuronMode: 'threshold',
    allowNegativeWeights: true,
    allowDecay: false,
    allowAutoTune: false,
    initialBrain: {
      nodes: [
        {
          id: 'in-branch',
          kind: 'input',
          sensorKey: 'branchAhead',
          signalKind: 'scalar',
          label: 'Branch Ahead',
          icon: '🌿',
          fixed: true,
          x: 78,
          y: 102,
        },
        {
          id: 'in-hawk',
          kind: 'input',
          sensorKey: 'skyShadow',
          signalKind: 'scalar',
          label: 'Sky Shadow',
          icon: '🦅',
          fixed: true,
          x: 78,
          y: 238,
        },
        {
          id: 'out-walk',
          kind: 'output',
          outputKey: 'walk',
          signalKind: 'scalar',
          label: 'Walk',
          icon: '🐞',
          fixed: true,
          x: 718,
          y: 170,
        },
      ],
      wires: [],
    },
    par: { maxBlocks: 1, maxWires: 3 },
    walkCases: [
      {
        id: 'walk-1',
        name: 'Morning Patrol',
        tiles: [
          { kind: 'start', label: 'Start' },
          { kind: 'sturdy', hasAphid: true },
          { kind: 'sturdy' },
          { kind: 'sturdy', hasAphid: true },
          { kind: 'goal', label: 'Goal' },
          { kind: 'flimsy', label: 'Flimsy (1)' },
          { kind: 'gap', label: 'Drop' },
        ],
        hawkTicks: [2, 3],
        maxTicks: 9,
      },
      {
        id: 'walk-2',
        name: 'Double Swoop',
        tiles: [
          { kind: 'start', label: 'Start' },
          { kind: 'sturdy' },
          { kind: 'sturdy', hasAphid: true },
          { kind: 'sturdy', hasAphid: true },
          { kind: 'sturdy' },
          { kind: 'goal', label: 'Goal' },
          { kind: 'gap', label: 'Drop' },
        ],
        hawkTicks: [1, 4, 5],
        maxTicks: 10,
      },
      {
        id: 'walk-3',
        name: 'Flimsy Finish',
        tiles: [
          { kind: 'start', label: 'Start' },
          { kind: 'sturdy', hasAphid: true },
          { kind: 'sturdy', hasAphid: true },
          { kind: 'goal', label: 'Goal' },
          { kind: 'flimsy', label: 'Flimsy (1)' },
          { kind: 'flimsy', label: 'Flimsy (1)' },
          { kind: 'gap', label: 'Drop' },
        ],
        hawkTicks: [2],
        maxTicks: 8,
      },
    ],
    referenceSolution: {
      nodes: [
        { id: 'in-branch', kind: 'input', sensorKey: 'branchAhead', signalKind: 'scalar', label: 'Branch Ahead', icon: '🌿', fixed: true, x: 78, y: 88 },
        { id: 'in-hawk', kind: 'input', sensorKey: 'skyShadow', signalKind: 'scalar', label: 'Sky Shadow', icon: '🦅', fixed: true, x: 78, y: 212 },
        { id: 'n1', kind: 'neuron', mode: 'threshold', threshold: 2, label: 'Go Safe', x: 300, y: 150 },
        { id: 'out-walk', kind: 'output', outputKey: 'walk', signalKind: 'scalar', label: 'Walk', icon: '🐞', fixed: true, x: 522, y: 150 },
      ],
      wires: [
        { id: 'w1', fromNode: 'in-branch', fromPort: 'out', toNode: 'n1', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w2', fromNode: 'in-hawk', fromPort: 'out', toNode: 'n1', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'w3', fromNode: 'n1', fromPort: 'out', toNode: 'out-walk', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    },
  },

  // =========================================================================
  // ACT 2 — LEVEL 9: THE PERFECT SIP
  // =========================================================================
  {
    id: 'l9-the-perfect-sip',
    number: 9,
    act: 2,
    actTitle: 'Act 2 · Bio-Robotics',
    title: 'The Perfect Sip',
    subtitle: 'Synapse Decay & Inhibition',
    stageMode: 'tap-pour',
    bossMemo:
      'Breakroom automation! Cups pause under our nectar tap for several ticks—keep pouring and they overflow! Deliver EXACTLY 2 drops to every good cup, and don’t pour a single drop into cracked mugs. Tip: tap a wire to enable Decay.',
    hint:
      'Wire Cup Present (+1) with Decay = 2 into a Neuron (Threshold = 1) so it fires for exactly 2 ticks on each new cup, then shuts off automatically! Wire Cracked Cup (-2) into the same Neuron to skip broken mugs.',
    realAINote:
      'Synaptic depression (short-term adaptation) lets biological neurons fire strongly on sudden changes and fade out during constant stimuli—functioning like a built-in edge detector and timer without needing an external clock.',
    palette: ['neuron'],
    neuronModes: ['threshold'],
    defaultNeuronMode: 'threshold',
    allowNegativeWeights: true,
    allowDecay: true,
    allowAutoTune: false,
    initialBrain: {
      nodes: [
        {
          id: 'in-cup',
          kind: 'input',
          sensorKey: 'cupPresent',
          signalKind: 'scalar',
          label: 'Cup Present',
          icon: '☕',
          fixed: true,
          x: 78,
          y: 102,
        },
        {
          id: 'in-cracked',
          kind: 'input',
          sensorKey: 'cupCracked',
          signalKind: 'scalar',
          label: 'Cracked Mug',
          icon: '💥',
          fixed: true,
          x: 78,
          y: 238,
        },
        {
          id: 'out-pour',
          kind: 'output',
          outputKey: 'pour',
          signalKind: 'scalar',
          label: 'Pour Tap',
          icon: '🍯',
          fixed: true,
          x: 718,
          y: 170,
        },
      ],
      wires: [],
    },
    par: { maxBlocks: 1, maxWires: 3 },
    pourCases: [
      {
        id: 'pour-1',
        name: 'Single Serving',
        cups: [
          { slotIndex: 0, cracked: false, startTick: 2, duration: 5, requiredDrops: 2 },
        ],
        totalTicks: 8,
      },
      {
        id: 'pour-2',
        name: 'Crack Check',
        cups: [
          { slotIndex: 0, cracked: false, startTick: 2, duration: 4, requiredDrops: 2 },
          { slotIndex: 1, cracked: true, startTick: 7, duration: 3, requiredDrops: 0 },
          { slotIndex: 2, cracked: false, startTick: 11, duration: 5, requiredDrops: 2 },
        ],
        totalTicks: 17,
      },
      {
        id: 'pour-3',
        name: 'Morning Rush',
        cups: [
          { slotIndex: 0, cracked: true, startTick: 2, duration: 3, requiredDrops: 0 },
          { slotIndex: 1, cracked: false, startTick: 6, duration: 3, requiredDrops: 2 },
          { slotIndex: 2, cracked: false, startTick: 10, duration: 6, requiredDrops: 2 },
        ],
        totalTicks: 17,
      },
    ],
    referenceSolution: {
      nodes: [
        { id: 'in-cup', kind: 'input', sensorKey: 'cupPresent', signalKind: 'scalar', label: 'Cup Present', icon: '☕', fixed: true, x: 78, y: 88 },
        { id: 'in-cracked', kind: 'input', sensorKey: 'cupCracked', signalKind: 'scalar', label: 'Cracked Mug', icon: '💥', fixed: true, x: 78, y: 212 },
        { id: 'n1', kind: 'neuron', mode: 'threshold', threshold: 1, label: '2-Drop Valve', x: 300, y: 150 },
        { id: 'out-pour', kind: 'output', outputKey: 'pour', signalKind: 'scalar', label: 'Pour Tap', icon: '🍯', fixed: true, x: 522, y: 150 },
      ],
      wires: [
        { id: 'w1', fromNode: 'in-cup', fromPort: 'out', toNode: 'n1', toPort: 'in', kind: 'scalar', weight: 1, decayTicks: 2 },
        { id: 'w2', fromNode: 'in-cracked', fromPort: 'out', toNode: 'n1', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'w3', fromNode: 'n1', fromPort: 'out', toNode: 'out-pour', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    },
  },

  // =========================================================================
  // ACT 3 — LEVEL 14: POISONOUS MIMICS (TOPOLOGY + AUTO-TUNE)
  // =========================================================================
  {
    id: 'l14-poisonous-mimics',
    number: 14,
    act: 3,
    actTitle: 'Act 3 · The Inspection Line',
    title: 'Poisonous Mimics',
    subtitle: 'Hidden Layers & Auto-Tune',
    stageMode: 'inspection',
    bossMemo:
      'Quality Control! Edible specimens are either SMALL+RED or BIG+BLUE. Watch out: SMALL+BLUE and BIG+RED are toxic mimics! Values are noisy, so use Auto-Tune wires + Smooth neurons and press TRAIN. Budget cap: 3 neurons max.',
    hint:
      'A single Smooth neuron can only draw one straight cut—so it stalls around 50–75% on diagonal mimics (XOR)! Place 2 Smooth hidden neurons wired from both Size & Redness, feeding into 1 Smooth output neuron → Eat, mark those wires Auto-Tune, and hit TRAIN!',
    realAINote:
      'Minsky & Papert famously proved in 1969 that a single-layer perceptron cannot solve XOR. Adding just 2 hidden smooth (sigmoid) neurons trained via backpropagation bends the decision boundary to solve it cleanly!',
    palette: ['neuron'],
    neuronModes: ['smooth', 'threshold'],
    defaultNeuronMode: 'smooth',
    allowNegativeWeights: true,
    allowDecay: false,
    allowAutoTune: true,
    maxPlaceableNodes: 3,
    trainingSamples: mimicPracticeSamples,
    initialBrain: {
      nodes: [
        {
          id: 'in-size',
          kind: 'input',
          sensorKey: 'size',
          signalKind: 'scalar',
          label: 'Size',
          icon: '📏',
          fixed: true,
          x: 78,
          y: 102,
        },
        {
          id: 'in-red',
          kind: 'input',
          sensorKey: 'redness',
          signalKind: 'scalar',
          label: 'Redness',
          icon: '🔴',
          fixed: true,
          x: 78,
          y: 238,
        },
        {
          id: 'out-eat',
          kind: 'output',
          outputKey: 'eat',
          signalKind: 'scalar',
          label: 'Eat (🔔 Err)',
          icon: '🍓',
          fixed: true,
          x: 718,
          y: 170,
        },
      ],
      wires: [],
    },
    par: { maxBlocks: 3, maxWires: 7 },
    inspectionCases: [
      {
        id: 'insp-practice',
        name: 'Practice Branch (Labeled)',
        isPractice: true,
        tiles: mimicPracticeSamples.map((s) => ({
          kind: 'specimen',
          traits: { size: s.inputs.size as number, redness: s.inputs.redness as number },
          expectedEat: s.targets.eat >= 1,
        })),
      },
      {
        id: 'insp-final',
        name: 'Final Inspection (Unseen!)',
        isPractice: false,
        tiles: [
          { kind: 'specimen', traits: { size: 0.25, redness: 1.75 }, expectedEat: true },
          { kind: 'specimen', traits: { size: 1.85, redness: 1.8 }, expectedEat: false },
          { kind: 'specimen', traits: { size: 1.7, redness: 0.2 }, expectedEat: true },
          { kind: 'specimen', traits: { size: 0.2, redness: 0.3 }, expectedEat: false },
          { kind: 'specimen', traits: { size: 0.15, redness: 1.9 }, expectedEat: true },
          { kind: 'specimen', traits: { size: 1.9, redness: 0.25 }, expectedEat: true },
        ],
      },
    ],
    referenceSolution: {
      nodes: [
        { id: 'in-size', kind: 'input', sensorKey: 'size', signalKind: 'scalar', label: 'Size', icon: '📏', fixed: true, x: 78, y: 88 },
        { id: 'in-red', kind: 'input', sensorKey: 'redness', signalKind: 'scalar', label: 'Redness', icon: '🔴', fixed: true, x: 78, y: 212 },
        { id: 'h1', kind: 'neuron', mode: 'smooth', threshold: 0, label: 'Hidden 1', x: 230, y: 82 },
        { id: 'h2', kind: 'neuron', mode: 'smooth', threshold: 0, label: 'Hidden 2', x: 230, y: 218 },
        { id: 'nOut', kind: 'neuron', mode: 'smooth', threshold: 0, label: 'Decide', x: 388, y: 150 },
        { id: 'out-eat', kind: 'output', outputKey: 'eat', signalKind: 'scalar', label: 'Eat (🔔 Err)', icon: '🍓', fixed: true, x: 522, y: 150 },
      ],
      wires: [
        { id: 'w1', fromNode: 'in-size', fromPort: 'out', toNode: 'h1', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w2', fromNode: 'in-red', fromPort: 'out', toNode: 'h1', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w3', fromNode: 'in-size', fromPort: 'out', toNode: 'h2', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w4', fromNode: 'in-red', fromPort: 'out', toNode: 'h2', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w5', fromNode: 'h1', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w6', fromNode: 'h2', fromPort: 'out', toNode: 'nOut', toPort: 'in', kind: 'scalar', weight: 1, trainable: true },
        { id: 'w7', fromNode: 'nOut', fromPort: 'out', toNode: 'out-eat', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    },
  },

  // =========================================================================
  // ACT 4a — LEVEL 19: CALL THE VIP (1-WIRE ATTENTION Q/K/V)
  // =========================================================================
  {
    id: 'l19-call-the-vip',
    number: 19,
    act: 4,
    actTitle: 'Act 4 · The Colony',
    title: 'Call the VIP',
    subtitle: 'Shared Brains & Antenna Spotlights',
    stageMode: 'colony',
    bossMemo:
      'Big promotion! We now place 5 bugs on the branch at once—all sharing YOUR ONE circuit board. Exactly one bug wears the VIP Crown, and its slot changes every test. Use the new Antenna block so EVERY bug reports the VIP’s Berry Count!',
    hint:
      'Add a Bias (+2) and an Antenna block. Wire Bias → 🔍 SEARCH (everyone looks for +2), Has Crown → 🏷️ TAG (only the VIP advertises +2), Berry Count → 📦 CARRY, and Antenna OUT → Report!',
    realAINote:
      'Welcome to Self-Attention! Every bug runs the exact same shared blueprint (Transformer weight-sharing), while Query (SEARCH) × Key (TAG) dynamically routes Value (CARRY) across whichever position matches—no fixed wires required.',
    palette: ['bias', 'antenna', 'neuron'],
    neuronModes: ['linear', 'threshold'],
    defaultNeuronMode: 'linear',
    allowNegativeWeights: true,
    allowDecay: false,
    allowAutoTune: false,
    initialBrain: {
      nodes: [
        {
          id: 'in-crown',
          kind: 'input',
          sensorKey: 'crown',
          signalKind: 'scalar',
          label: 'Has Crown',
          icon: '👑',
          fixed: true,
          x: 78,
          y: 102,
        },
        {
          id: 'in-berries',
          kind: 'input',
          sensorKey: 'berries',
          signalKind: 'scalar',
          label: 'Berry Count',
          icon: '🫐',
          fixed: true,
          x: 78,
          y: 238,
        },
        {
          id: 'out-report',
          kind: 'output',
          outputKey: 'report',
          signalKind: 'scalar',
          label: 'Report',
          icon: '📢',
          fixed: true,
          x: 718,
          y: 170,
        },
      ],
      wires: [],
    },
    par: { maxBlocks: 2, maxWires: 4 },
    colonyCases: [
      {
        id: 'vip-1',
        name: 'Center VIP',
        slots: [
          { kind: 'colony-slot', hasCrown: false, berries: 1, expectedOutput: 4 },
          { kind: 'colony-slot', hasCrown: false, berries: 2, expectedOutput: 4 },
          { kind: 'colony-slot', hasCrown: true, berries: 4, expectedOutput: 4 },
          { kind: 'colony-slot', hasCrown: false, berries: 1, expectedOutput: 4 },
          { kind: 'colony-slot', hasCrown: false, berries: 3, expectedOutput: 4 },
        ],
      },
      {
        id: 'vip-2',
        name: 'Left-End VIP',
        slots: [
          { kind: 'colony-slot', hasCrown: true, berries: 3, expectedOutput: 3 },
          { kind: 'colony-slot', hasCrown: false, berries: 1, expectedOutput: 3 },
          { kind: 'colony-slot', hasCrown: false, berries: 4, expectedOutput: 3 },
          { kind: 'colony-slot', hasCrown: false, berries: 2, expectedOutput: 3 },
          { kind: 'colony-slot', hasCrown: false, berries: 1, expectedOutput: 3 },
        ],
      },
      {
        id: 'vip-3',
        name: 'Right-End VIP',
        slots: [
          { kind: 'colony-slot', hasCrown: false, berries: 4, expectedOutput: 2 },
          { kind: 'colony-slot', hasCrown: false, berries: 3, expectedOutput: 2 },
          { kind: 'colony-slot', hasCrown: false, berries: 1, expectedOutput: 2 },
          { kind: 'colony-slot', hasCrown: false, berries: 4, expectedOutput: 2 },
          { kind: 'colony-slot', hasCrown: true, berries: 2, expectedOutput: 2 },
        ],
      },
    ],
    referenceSolution: {
      nodes: [
        { id: 'in-crown', kind: 'input', sensorKey: 'crown', signalKind: 'scalar', label: 'Has Crown', icon: '👑', fixed: true, x: 78, y: 84 },
        { id: 'in-berries', kind: 'input', sensorKey: 'berries', signalKind: 'scalar', label: 'Berry Count', icon: '🫐', fixed: true, x: 78, y: 214 },
        { id: 'b1', kind: 'bias', biasValue: 2, label: 'Bias +2', x: 185, y: 40 },
        { id: 'att1', kind: 'antenna', sharpness: 2.0, label: 'Antenna', x: 335, y: 150 },
        { id: 'out-report', kind: 'output', outputKey: 'report', signalKind: 'scalar', label: 'Report', icon: '📢', fixed: true, x: 522, y: 150 },
      ],
      wires: [
        { id: 'wq', fromNode: 'b1', fromPort: 'out', toNode: 'att1', toPort: 'search', kind: 'scalar', weight: 1 },
        { id: 'wk', fromNode: 'in-crown', fromPort: 'out', toNode: 'att1', toPort: 'tag', kind: 'scalar', weight: 1 },
        { id: 'wv', fromNode: 'in-berries', fromPort: 'out', toNode: 'att1', toPort: 'carry', kind: 'scalar', weight: 1 },
        { id: 'wo', fromNode: 'att1', fromPort: 'out', toNode: 'out-report', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    },
  },

  // =========================================================================
  // ACT 4b — LEVEL 20: MATCH MY BADGE (3-LANE BUNDLES + KEY MASKING!)
  // =========================================================================
  {
    id: 'l20-match-my-badge',
    number: 20,
    act: 4,
    actTitle: 'Act 4 · The Colony',
    title: 'Match My Badge',
    subtitle: '3-Lane Bundles & Key Masking',
    stageMode: 'colony',
    bossMemo:
      'Security upgrade! Three Key bugs carry colored badges (Red/Green/Blue) and secret Codes. Two Lock bugs wear matching colors and must report their Key’s Code. Watch out: if Lock bugs also advertise their Color as a TAG, they match themselves and dilute the code in half!',
    hint:
      'Wire Color directly into 🔍 SEARCH and Code into 📦 CARRY. For 🏷️ TAG, use Split → 3 Threshold(2) Neurons (each getting one color lane at +1 AND Is Lock at -2!) → Merge → 🏷️ TAG so only Key bugs advertise their badge!',
    realAINote:
      'You just built Content-Based Vector Attention with Key Masking! Each 3-lane Bundle is a miniature Token Embedding, and silencing Lock keys mirrors how Transformers project embeddings through separate Q and K networks (W_Q vs W_K).',
    palette: ['antenna', 'split', 'merge', 'neuron', 'bias'],
    neuronModes: ['threshold', 'linear'],
    defaultNeuronMode: 'threshold',
    allowNegativeWeights: true,
    allowDecay: false,
    allowAutoTune: false,
    initialBrain: {
      nodes: [
        {
          id: 'in-color',
          kind: 'input',
          sensorKey: 'color',
          signalKind: 'bundle',
          channelLabels: ['R', 'G', 'B'],
          label: 'Color Badge',
          icon: '🎨',
          fixed: true,
          x: 76,
          y: 78,
        },
        {
          id: 'in-lock',
          kind: 'input',
          sensorKey: 'isLock',
          signalKind: 'scalar',
          label: 'Is Lock',
          icon: '🔒',
          fixed: true,
          x: 76,
          y: 174,
        },
        {
          id: 'in-code',
          kind: 'input',
          sensorKey: 'code',
          signalKind: 'scalar',
          label: 'Secret Code',
          icon: '🔑',
          fixed: true,
          x: 76,
          y: 270,
        },
        {
          id: 'out-unlock',
          kind: 'output',
          outputKey: 'unlock',
          signalKind: 'scalar',
          label: 'Unlock',
          icon: '🔓',
          fixed: true,
          x: 722,
          y: 170,
        },
      ],
      wires: [],
    },
    par: { maxBlocks: 6, maxWires: 14 },
    colonyCases: [
      {
        id: 'badge-1',
        name: 'Vault Row A',
        checkLocksOnly: true,
        slots: [
          { kind: 'colony-slot', colorName: 'red', colorVec: RED, isLock: false, code: 3 },
          { kind: 'colony-slot', colorName: 'green', colorVec: GREEN, isLock: false, code: 1 },
          { kind: 'colony-slot', colorName: 'blue', colorVec: BLUE, isLock: false, code: 4 },
          { kind: 'colony-slot', colorName: 'red', colorVec: RED, isLock: true, code: 0, expectedOutput: 3 },
          { kind: 'colony-slot', colorName: 'blue', colorVec: BLUE, isLock: true, code: 0, expectedOutput: 4 },
        ],
      },
      {
        id: 'badge-2',
        name: 'Shuffled Vault',
        checkLocksOnly: true,
        slots: [
          { kind: 'colony-slot', colorName: 'green', colorVec: GREEN, isLock: true, code: 0, expectedOutput: 2 },
          { kind: 'colony-slot', colorName: 'blue', colorVec: BLUE, isLock: false, code: 1 },
          { kind: 'colony-slot', colorName: 'red', colorVec: RED, isLock: true, code: 0, expectedOutput: 4 },
          { kind: 'colony-slot', colorName: 'green', colorVec: GREEN, isLock: false, code: 2 },
          { kind: 'colony-slot', colorName: 'red', colorVec: RED, isLock: false, code: 4 },
        ],
      },
      {
        id: 'badge-3',
        name: 'Double Blue Lock',
        checkLocksOnly: true,
        slots: [
          { kind: 'colony-slot', colorName: 'blue', colorVec: BLUE, isLock: true, code: 0, expectedOutput: 3 },
          { kind: 'colony-slot', colorName: 'red', colorVec: RED, isLock: false, code: 2 },
          { kind: 'colony-slot', colorName: 'blue', colorVec: BLUE, isLock: false, code: 3 },
          { kind: 'colony-slot', colorName: 'green', colorVec: GREEN, isLock: false, code: 1 },
          { kind: 'colony-slot', colorName: 'blue', colorVec: BLUE, isLock: true, code: 0, expectedOutput: 3 },
        ],
      },
    ],
    referenceSolution: {
      nodes: [
        { id: 'in-color', kind: 'input', sensorKey: 'color', signalKind: 'bundle', channelLabels: ['R', 'G', 'B'], label: 'Color Badge', icon: '🎨', fixed: true, x: 72, y: 66 },
        { id: 'in-lock', kind: 'input', sensorKey: 'isLock', signalKind: 'scalar', label: 'Is Lock', icon: '🔒', fixed: true, x: 72, y: 162 },
        { id: 'in-code', kind: 'input', sensorKey: 'code', signalKind: 'scalar', label: 'Secret Code', icon: '🔑', fixed: true, x: 72, y: 252 },
        { id: 'sp', kind: 'split', label: 'Split', x: 168, y: 112 },
        { id: 'nr', kind: 'neuron', mode: 'threshold', threshold: 2, label: 'Key R', x: 258, y: 66 },
        { id: 'ng', kind: 'neuron', mode: 'threshold', threshold: 2, label: 'Key G', x: 258, y: 132 },
        { id: 'nb', kind: 'neuron', mode: 'threshold', threshold: 2, label: 'Key B', x: 258, y: 198 },
        { id: 'mg', kind: 'merge', label: 'Merge', x: 344, y: 132 },
        { id: 'att', kind: 'antenna', sharpness: 2.0, label: 'Antenna', x: 438, y: 158 },
        { id: 'out-unlock', kind: 'output', outputKey: 'unlock', signalKind: 'scalar', label: 'Unlock', icon: '🔓', fixed: true, x: 540, y: 158 },
      ],
      wires: [
        { id: 'w-sp', fromNode: 'in-color', fromPort: 'out', toNode: 'sp', toPort: 'in', kind: 'bundle', weight: 1 },
        { id: 'w-r', fromNode: 'sp', fromPort: 'c0', toNode: 'nr', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w-g', fromNode: 'sp', fromPort: 'c1', toNode: 'ng', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w-b', fromNode: 'sp', fromPort: 'c2', toNode: 'nb', toPort: 'in', kind: 'scalar', weight: 1 },
        { id: 'w-lr', fromNode: 'in-lock', fromPort: 'out', toNode: 'nr', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'w-lg', fromNode: 'in-lock', fromPort: 'out', toNode: 'ng', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'w-lb', fromNode: 'in-lock', fromPort: 'out', toNode: 'nb', toPort: 'in', kind: 'scalar', weight: -2 },
        { id: 'w-mr', fromNode: 'nr', fromPort: 'out', toNode: 'mg', toPort: 'c0', kind: 'scalar', weight: 1 },
        { id: 'w-mg', fromNode: 'ng', fromPort: 'out', toNode: 'mg', toPort: 'c1', kind: 'scalar', weight: 1 },
        { id: 'w-mb', fromNode: 'nb', fromPort: 'out', toNode: 'mg', toPort: 'c2', kind: 'scalar', weight: 1 },
        { id: 'w-q', fromNode: 'in-color', fromPort: 'out', toNode: 'att', toPort: 'search', kind: 'bundle', weight: 1 },
        { id: 'w-k', fromNode: 'mg', fromPort: 'out', toNode: 'att', toPort: 'tag', kind: 'bundle', weight: 1 },
        { id: 'w-v', fromNode: 'in-code', fromPort: 'out', toNode: 'att', toPort: 'carry', kind: 'scalar', weight: 1 },
        { id: 'w-o', fromNode: 'att', fromPort: 'out', toNode: 'out-unlock', toPort: 'in', kind: 'scalar', weight: 1 },
      ],
    },
  },
];
