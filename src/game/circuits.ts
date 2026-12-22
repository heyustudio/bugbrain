import { BrainGraph, BrainNode, BrainWire, cloneBrain, DiscreteWeight, PaletteBlockKind } from '../engine/types';
import { CanopyLevelSpec } from './types';

export function wire(fromNode: string, toNode: string, weight: DiscreteWeight = 1, toPort = 'in'): BrainWire {
  return {
    id: `${fromNode}>${toNode}:${toPort}`,
    fromNode, fromPort: 'out', toNode, toPort, weight,
  };
}

// Each new puzzle brings forward the parts of the circuit the player already knows.
// The engine's initialBrain is still the empty board for free play.
export function starterBrain(level: CanopyLevelSpec): BrainGraph {
  const graph = cloneBrain(level.initialBrain);
  const { nodes, wires } = graph;
  const neuron = (id: string, x: number, y: number, threshold: number) =>
    nodes.push({ id, x, y, kind: 'neuron', threshold });

  switch (level.index) {
    case 2:
      wires.push(wire('in_ahead', 'out_walk'));
      neuron('both', 360, 238, 1);
      break;
    case 3:
    case 4:
    case 5:
      wires.push(wire('in_ahead', 'out_walk'));
      break;
    case 6:
      neuron('left', 445, 175, 2);
      neuron('memory', 273, 288, 1);
      wires.push(
        wire('in_ahead', 'out_walk'),
        wire('in_shadow', 'out_walk', -1),
        wire('in_left', 'left'), wire('in_ahead', 'left', -1), wire('left', 'out_turnL'),
        wire('in_right', 'out_turnR'), wire('in_ahead', 'out_turnR', -1),
      );
      break;
  }
  return graph;
}

export function sameBrain(a: BrainGraph, b: BrainGraph): boolean {
  if (a.nodes.length !== b.nodes.length || a.wires.length !== b.wires.length) return false;
  for (let i = 0; i < a.nodes.length; i++) {
    const na = a.nodes[i], nb = b.nodes[i];
    if (na.id !== nb.id || na.kind !== nb.kind || na.x !== nb.x || na.y !== nb.y ||
      na.threshold !== nb.threshold || na.biasValue !== nb.biasValue || na.period !== nb.period) {
      return false;
    }
  }
  for (let i = 0; i < a.wires.length; i++) {
    const wa = a.wires[i], wb = b.wires[i];
    if (wa.fromNode !== wb.fromNode || wa.fromPort !== wb.fromPort ||
      wa.toNode !== wb.toNode || wa.toPort !== wb.toPort ||
      wa.weight !== wb.weight || (wa.decayTicks ?? 0) !== (wb.decayTicks ?? 0)) {
      return false;
    }
  }
  return true;
}

function scaleWeight(weight: DiscreteWeight, factor: number): DiscreteWeight {
  const scaled = weight * factor;
  if (scaled <= -2) return -2;
  if (scaled < 0) return -1;
  if (scaled >= 2) return 2;
  return 1;
}

export function restoreBrain(level: CanopyLevelSpec, saved?: BrainGraph) {
  if (!saved || !Array.isArray(saved.nodes) || !Array.isArray(saved.wires)) return starterBrain(level);
  const graph = cloneBrain(saved);
  const fixedBias = level.initialBrain.nodes.find(n => n.kind === 'bias');
  const legacyBias = new Map(
    graph.nodes.filter(n => !n.fixed && n.kind === 'bias').map(n => [n.id, n.biasValue ?? 1]),
  );
  // Refresh labels, discard removed legacy node kinds, and drop wires whose endpoints no longer exist.
  graph.nodes = [
    ...level.initialBrain.nodes.map(n => ({ ...n })),
    ...graph.nodes.filter(n => !n.fixed && n.kind !== 'bias' && (n.kind as string) !== 'latch'),
  ];
  const ids = new Set(graph.nodes.map(n => n.id));
  const seen = new Set<string>();
  const wires: BrainWire[] = [];
  for (const w of graph.wires) {
    const factor = legacyBias.get(w.fromNode);
    const link = factor !== undefined && fixedBias
      ? {
          ...w,
          fromNode: fixedBias.id,
          id: `${fixedBias.id}>${w.toNode}:${w.toPort}`,
          weight: scaleWeight(w.weight, factor),
        }
      : w;
    const key = `${link.fromNode}:${link.fromPort}>${link.toNode}:${link.toPort}`;
    if (ids.has(link.fromNode) && ids.has(link.toNode) && !seen.has(key)) {
      seen.add(key);
      wires.push(link);
    }
  }
  graph.wires = wires;
  return graph;
}

export function addBlock(graph: BrainGraph, kind: PaletteBlockKind): BrainGraph {
  const movable = graph.nodes.filter(n => !n.fixed);
  const spaces = [
    [360, 175], [425, 54], [425, 290], [260, 56], [260, 290], [240, 175], [480, 175],
  ];
  const distance = ([x, y]: number[]) => Math.min(...movable.map(n => Math.hypot(n.x - x, n.y - y)));
  const [x, y] = spaces.reduce((best, point) => distance(point) > distance(best) ? point : best);
  let serial = 1;
  while (graph.nodes.some(n => n.id === `${kind}_${serial}`)) serial++;
  const node: BrainNode = { id: `${kind}_${serial}`, kind, x, y };
  if (kind === 'neuron') node.threshold = 2;
  return { ...graph, nodes: [...graph.nodes, node] };
}

export function removeBlock(graph: BrainGraph, id: string): BrainGraph {
  return {
    nodes: graph.nodes.filter(n => n.id !== id || n.fixed),
    wires: graph.wires.filter(w => w.fromNode !== id && w.toNode !== id),
  };
}

export type Part = { kind: 'node' | 'wire'; id: string };

export interface Scale {
  property: 'weight' | 'threshold';
  value: number;
  values: readonly number[];
}

export function settings(level: CanopyLevelSpec, graph: BrainGraph, part: Part): Scale | undefined {
  if (part.kind === 'wire') {
    const link = graph.wires.find(w => w.id === part.id);
    if (link) return { property: 'weight', value: link.weight, values: level.allowedWeights };
    return;
  }
  const node = graph.nodes.find(n => n.id === part.id);
  if (node?.kind === 'neuron') {
    return { property: 'threshold', value: node.threshold ?? 2, values: [1, 2, 3, 4] };
  }
}

export function tune(graph: BrainGraph, part: Part, value: number): BrainGraph {
  if (part.kind === 'wire') {
    return { ...graph, wires: graph.wires.map(w => w.id === part.id ? { ...w, weight: value as DiscreteWeight } : w) };
  }
  return { ...graph, nodes: graph.nodes.map(n => n.id === part.id ? { ...n, threshold: value } : n) };
}

export function discard(graph: BrainGraph, part: Part) {
  return part.kind === 'wire'
    ? { ...graph, wires: graph.wires.filter(w => w.id !== part.id) }
    : removeBlock(graph, part.id);
}
