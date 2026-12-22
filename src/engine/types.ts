export type DiscreteWeight = -2 | -1 | 1 | 2;
export type DecayTicks = 0 | 1 | 2 | 3;

export type AbstractionChipKind = 'latch' | 'pacemaker' | 'inch_motor' | 'ant_walk';

export type BrainNodeKind =
  | 'input'
  | 'output'
  | 'bias'
  | 'neuron'
  | AbstractionChipKind;

export type PaletteBlockKind = 'neuron' | 'bias' | AbstractionChipKind;

export interface PortDef {
  name: string;
  direction: 'in' | 'out';
  label?: string;
  dx: number;
  dy: number;
  color?: string;
}

export interface BrainNode {
  id: string;
  kind: BrainNodeKind;
  x: number;
  y: number;
  fixed?: boolean;
  /** Semantic sensor/actuator key for input/output nodes (e.g. 'branchAhead', 'walk') */
  key?: string;
  label?: string;
  shortLabel?: string;
  icon?: string;
  /** Stepped threshold for neuron nodes (1..4, default 2) */
  threshold?: number;
  /** Constant value for bias nodes (-2, -1, 1, 2; default 1) */
  biasValue?: number;
  /** Half-period in ticks for pacemaker chips (2..4, default 2) */
  period?: number;
}

export interface BrainWire {
  id: string;
  fromNode: string;
  fromPort: string;
  toNode: string;
  toPort: string;
  weight: DiscreteWeight;
  decayTicks?: DecayTicks;
}

export interface BrainGraph {
  nodes: BrainNode[];
  wires: BrainWire[];
}

export interface NodeDimensions {
  w: number;
  h: number;
}

export function getNodeDimensions(kind: BrainNodeKind): NodeDimensions {
  switch (kind) {
    case 'input':
    case 'output':
      return { w: 138, h: 48 };
    case 'bias':
      return { w: 66, h: 44 };
    case 'neuron':
      return { w: 64, h: 64 };
    case 'latch':
      return { w: 126, h: 70 };
    case 'pacemaker':
      return { w: 126, h: 70 };
    case 'inch_motor':
      return { w: 124, h: 98 };
    case 'ant_walk':
      return { w: 124, h: 98 };
  }
}

export function getNodePorts(node: BrainNode): PortDef[] {
  const { w } = getNodeDimensions(node.kind);
  const hw = w / 2;

  switch (node.kind) {
    case 'input':
      return [{ name: 'out', direction: 'out', dx: hw, dy: 0 }];
    case 'output':
      return [{ name: 'in', direction: 'in', dx: -hw, dy: 0 }];
    case 'bias':
      return [{ name: 'out', direction: 'out', dx: hw, dy: 0 }];
    case 'neuron':
      return [
        { name: 'in', direction: 'in', dx: -hw, dy: 0 },
        { name: 'out', direction: 'out', dx: hw, dy: 0 },
      ];
    case 'latch':
      return [
        { name: 'set', direction: 'in', label: 'SET', dx: -hw, dy: -16, color: '#2b9348' },
        { name: 'reset', direction: 'in', label: 'RST', dx: -hw, dy: 16, color: '#d9483b' },
        { name: 'out', direction: 'out', label: 'MEM', dx: hw, dy: 0, color: '#d97706' },
      ];
    case 'pacemaker':
      return [
        { name: 'enable', direction: 'in', label: 'ON', dx: -hw, dy: 0, color: '#2b9348' },
        { name: 'beatA', direction: 'out', label: 'A', dx: hw, dy: -16, color: '#2563eb' },
        { name: 'beatB', direction: 'out', label: 'B', dx: hw, dy: 16, color: '#d97706' },
      ];
    case 'inch_motor':
      return [
        { name: 'fwd', direction: 'in', label: 'FWD', dx: -hw, dy: -26 },
        { name: 'left', direction: 'in', label: 'L', dx: -hw, dy: 0 },
        { name: 'right', direction: 'in', label: 'R', dx: -hw, dy: 26 },
        { name: 'arch', direction: 'out', label: 'ARC', dx: hw, dy: -32 },
        { name: 'grabF', direction: 'out', label: 'GF', dx: hw, dy: -16 },
        { name: 'grabB', direction: 'out', label: 'GB', dx: hw, dy: 0 },
        { name: 'bendL', direction: 'out', label: 'BL', dx: hw, dy: 16 },
        { name: 'bendR', direction: 'out', label: 'BR', dx: hw, dy: 32 },
      ];
    case 'ant_walk':
      return [
        { name: 'walk', direction: 'in', label: 'WLK', dx: -hw, dy: -30 },
        { name: 'rev', direction: 'in', label: 'REV', dx: -hw, dy: -10 },
        { name: 'left', direction: 'in', label: 'L', dx: -hw, dy: 10 },
        { name: 'right', direction: 'in', label: 'R', dx: -hw, dy: 30 },
        { name: 'tripodALift', direction: 'out', label: 'AL', dx: hw, dy: -30 },
        { name: 'tripodASwing', direction: 'out', label: 'AS', dx: hw, dy: -10 },
        { name: 'tripodBLift', direction: 'out', label: 'BL', dx: hw, dy: 10 },
        { name: 'tripodBSwing', direction: 'out', label: 'BS', dx: hw, dy: 30 },
      ];
  }
}

export function getPortAbsPos(
  node: BrainNode,
  direction: 'in' | 'out',
  portName: string,
): { x: number; y: number } {
  const ports = getNodePorts(node);
  const found =
    ports.find((p) => p.direction === direction && p.name === portName) ??
    ports.find((p) => p.direction === direction) ??
    ports[0];
  return {
    x: node.x + (found?.dx ?? 0),
    y: node.y + (found?.dy ?? 0),
  };
}

export function canConnectPorts(
  fromNode: BrainNode,
  fromPort: string,
  toNode: BrainNode,
  toPort: string,
): boolean {
  const outPort = getNodePorts(fromNode).find(
    (p) => p.direction === 'out' && p.name === fromPort,
  );
  const inPort = getNodePorts(toNode).find(
    (p) => p.direction === 'in' && p.name === toPort,
  );
  if (!outPort || !inPort) return false;
  // Inputs cannot receive wires; outputs cannot emit wires; self-loops allowed on neurons/chips
  if (toNode.kind === 'input' || toNode.kind === 'bias') return false;
  if (fromNode.kind === 'output') return false;
  return true;
}

export function cloneBrain(graph: BrainGraph): BrainGraph {
  return {
    nodes: graph.nodes.map((n) => ({ ...n })),
    wires: graph.wires.map((w) => ({ ...w })),
  };
}

export function countPlaceableNodes(graph: BrainGraph): number {
  return graph.nodes.filter((n) => !n.fixed).length;
}

export interface ChipPeekInfo {
  kind: AbstractionChipKind;
  name: string;
  tagline: string;
  unlockedIn: string;
  summary: string;
  internalGraph: BrainGraph;
}

export const CHIP_PEEK_CATALOG: Record<AbstractionChipKind, ChipPeekInfo> = {
  latch: {
    kind: 'latch',
    name: 'Latch Chip',
    tagline: '1-Bit Self-Loop Memory',
    unlockedIn: 'Chapter 1 · Level 6 (Canopy Explorer)',
    summary:
      'Holds ON once SET pulses, remembering a clue across turns until RST clears it. Inside, it is simply a Threshold ≥ 1 neuron wired back into itself!',
    internalGraph: {
      nodes: [
        { id: 'p_set', kind: 'input', key: 'set', label: 'SET', x: 100, y: 80, fixed: true },
        { id: 'p_rst', kind: 'input', key: 'reset', label: 'RST', x: 100, y: 185, fixed: true },
        { id: 'p_mem', kind: 'neuron', threshold: 1, x: 310, y: 132 },
        { id: 'p_out', kind: 'output', key: 'out', label: 'MEM', x: 510, y: 132, fixed: true },
      ],
      wires: [
        { id: 'pw1', fromNode: 'p_set', fromPort: 'out', toNode: 'p_mem', toPort: 'in', weight: 1 },
        { id: 'pw2', fromNode: 'p_rst', fromPort: 'out', toNode: 'p_mem', toPort: 'in', weight: -2 },
        { id: 'pw3', fromNode: 'p_mem', fromPort: 'out', toNode: 'p_mem', toPort: 'in', weight: 1 },
        { id: 'pw4', fromNode: 'p_mem', fromPort: 'out', toNode: 'p_out', toPort: 'in', weight: 1 },
      ],
    },
  },
  pacemaker: {
    kind: 'pacemaker',
    name: 'Pacemaker Chip',
    tagline: 'Alternating Beat A / Beat B Oscillator',
    unlockedIn: 'Chapter 2 · Level 7 (First Inch)',
    summary:
      'Two neurons powered by Bias take turns inhibiting each other through Decay wires—just like a biological leech heart!',
    internalGraph: {
      nodes: [
        { id: 'pm_bias', kind: 'bias', biasValue: 1, x: 110, y: 132 },
        { id: 'pm_a', kind: 'neuron', threshold: 1, x: 300, y: 78 },
        { id: 'pm_b', kind: 'neuron', threshold: 1, x: 300, y: 188 },
        { id: 'pm_out_a', kind: 'output', key: 'beatA', label: 'Beat A', x: 510, y: 78, fixed: true },
        { id: 'pm_out_b', kind: 'output', key: 'beatB', label: 'Beat B', x: 510, y: 188, fixed: true },
      ],
      wires: [
        { id: 'pmw1', fromNode: 'pm_bias', fromPort: 'out', toNode: 'pm_a', toPort: 'in', weight: 1 },
        { id: 'pmw2', fromNode: 'pm_bias', fromPort: 'out', toNode: 'pm_b', toPort: 'in', weight: 1 },
        { id: 'pmw3', fromNode: 'pm_a', fromPort: 'out', toNode: 'pm_b', toPort: 'in', weight: -2, decayTicks: 2 },
        { id: 'pmw4', fromNode: 'pm_b', fromPort: 'out', toNode: 'pm_a', toPort: 'in', weight: -2, decayTicks: 2 },
        { id: 'pmw5', fromNode: 'pm_a', fromPort: 'out', toNode: 'pm_out_a', toPort: 'in', weight: 1 },
        { id: 'pmw6', fromNode: 'pm_b', fromPort: 'out', toNode: 'pm_out_b', toPort: 'in', weight: 1 },
      ],
    },
  },
  inch_motor: {
    kind: 'inch_motor',
    name: 'Inch Motor Chip',
    tagline: 'Worm Crawl & Steering Controller',
    unlockedIn: 'Chapter 2 · Level 10 (The Worm Turns)',
    summary:
      'Bundles your Pacemaker crawl cycle (Arch Mid, Grab Front, Grab Back) together with Left/Right bending muscles so behavioral AI brains stay compact.',
    internalGraph: {
      nodes: [
        { id: 'im_fwd', kind: 'input', key: 'fwd', label: 'FWD', x: 100, y: 88, fixed: true },
        { id: 'im_pm', kind: 'pacemaker', period: 2, x: 295, y: 132 },
        { id: 'im_arch', kind: 'output', key: 'arch', label: 'Arch + Grab', x: 505, y: 132, fixed: true },
      ],
      wires: [
        { id: 'imw1', fromNode: 'im_fwd', fromPort: 'out', toNode: 'im_pm', toPort: 'enable', weight: 1 },
        { id: 'imw2', fromNode: 'im_pm', fromPort: 'beatA', toNode: 'im_arch', toPort: 'in', weight: 1 },
      ],
    },
  },
  ant_walk: {
    kind: 'ant_walk',
    name: 'Ant Walk Chip',
    tagline: '6-Leg Alternating Tripod Gait',
    unlockedIn: 'Chapter 3 · Level 13 (First Steps)',
    summary:
      'Coordinates all 6 ant legs into alternating Tripod A & Tripod B lift/swing phases driven by Walk, Reverse, Left, and Right commands.',
    internalGraph: {
      nodes: [
        { id: 'aw_wlk', kind: 'input', key: 'walk', label: 'WALK', x: 100, y: 132, fixed: true },
        { id: 'aw_pm', kind: 'pacemaker', period: 2, x: 295, y: 132 },
        { id: 'aw_out', kind: 'output', key: 'tripod', label: 'Tripod A/B', x: 505, y: 132, fixed: true },
      ],
      wires: [
        { id: 'aww1', fromNode: 'aw_wlk', fromPort: 'out', toNode: 'aw_pm', toPort: 'enable', weight: 1 },
        { id: 'aww2', fromNode: 'aw_pm', fromPort: 'beatA', toNode: 'aw_out', toPort: 'in', weight: 1 },
      ],
    },
  },
};
