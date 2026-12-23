import { BrainGraph, BrainNode, BrainWire, canConnectPorts, cloneBrain, DiscreteWeight, PaletteBlockKind } from '../engine/types';
import { CanopyLevelSpec } from './types';

export function wire(fromNode: string, toNode: string, weight: DiscreteWeight = 1, toPort = 'in'): BrainWire {
  return {
    id: `${fromNode}>${toNode}:${toPort}`,
    fromNode, fromPort: 'out', toNode, toPort, weight,
  };
}

export function starterBrain(level: CanopyLevelSpec): BrainGraph {
  return cloneBrain(level.starter ?? level.initialBrain);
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
    ...graph.nodes.filter(n => !n.fixed && n.kind === 'neuron' && level.palette.includes(n.kind)),
  ];
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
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
    const from = nodes.get(link.fromNode), to = nodes.get(link.toNode);
    if (!from || !to || seen.has(key) || !canConnectPorts(from, link.fromPort, to, link.toPort)) continue;
    if (from === to && !level.allowSelfLoop) continue;
    const choices = level.allowedWeights;
    const weight = choices.includes(link.weight) ? link.weight : link.weight < 0 ? -1 : 1;
    if (!choices.includes(weight)) continue;
    seen.add(key);
    wires.push(wire(from.id, to.id, weight, link.toPort));
  }
  graph.wires = wires;
  return graph;
}

export function rewireInputPort(
  graph: BrainGraph,
  bundle: BrainWire[],
  dest: { nodeId: string; portName: string },
  allowSelfLoop: boolean,
): { next: BrainGraph; moved: number; rejected: boolean } {
  const bundleIds = new Set(bundle.map(w => w.id));
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const to = nodes.get(dest.nodeId);
  if (!to) return { next: graph, moved: 0, rejected: true };

  const kept = graph.wires.filter(w => !bundleIds.has(w.id));
  const added: BrainWire[] = [];
  let rejected = false;

  for (const w of bundle) {
    const from = nodes.get(w.fromNode);
    if (!from || !canConnectPorts(from, w.fromPort, to, dest.portName)) {
      rejected = true;
      continue;
    }
    if (from.id === to.id && !allowSelfLoop) {
      rejected = true;
      continue;
    }
    const existingIdx = kept.findIndex(
      k => k.fromNode === w.fromNode && k.fromPort === w.fromPort && k.toNode === dest.nodeId && k.toPort === dest.portName,
    );
    if (existingIdx >= 0) kept.splice(existingIdx, 1);
    const moved = wire(w.fromNode, dest.nodeId, w.weight, dest.portName);
    moved.fromPort = w.fromPort;
    if (!added.some(a => a.fromNode === moved.fromNode && a.fromPort === moved.fromPort)) {
      added.push(moved);
    }
  }

  return {
    next: { ...graph, wires: [...kept, ...added] },
    moved: added.length,
    rejected: added.length === 0 && rejected,
  };
}

function pointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy;
  if (!len2) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

export function addBlock(graph: BrainGraph, kind: PaletteBlockKind, layout?: BrainGraph): BrainGraph {
  const movable = graph.nodes.filter(n => !n.fixed);
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const segments = graph.wires
    .map(w => [byId.get(w.fromNode), byId.get(w.toNode)] as const)
    .filter((pair): pair is [BrainNode, BrainNode] => !!pair[0] && !!pair[1] && pair[0] !== pair[1]);
  // A tap prefers the level designer's spacing if clear, without supplying wiring or threshold.
  const spot = layout?.nodes.filter(n => !n.fixed && n.kind === kind)[movable.filter(n => n.kind === kind).length];
  const spaces: [number, number][] = [
    ...(spot ? [[spot.x, spot.y] as [number, number]] : []),
    [360, 175], [360, 115], [360, 235], [425, 62], [425, 288], [295, 62], [295, 288],
    [255, 175], [465, 175], [360, 58], [360, 292],
  ];
  const anchor = spot ?? { x: 360, y: 175 };
  const score = ([x, y]: [number, number]) => {
    const nodeGap = movable.length ? Math.min(...movable.map(n => Math.hypot(n.x - x, n.y - y))) : 120;
    const wireGap = segments.length
      ? Math.min(...segments.map(([a, b]) => pointToSegment(x, y, a.x, a.y, b.x, b.y)))
      : 120;
    const clear = nodeGap >= 82 && wireGap >= 46;
    const dist = Math.hypot(x - anchor.x, y - anchor.y);
    return (clear ? 1000 : 0) + Math.min(nodeGap, 110) * 1.4 + Math.min(wireGap, 72) * 1.8 - dist * .35;
  };
  const [x, y] = spaces.reduce((best, point) => score(point) > score(best) ? point : best);
  let serial = 1;
  while (graph.nodes.some(n => n.id === `${kind}_${serial}`)) serial++;
  const node: BrainNode = { id: `${kind}_${serial}`, kind, x, y };
  if (kind === 'neuron') node.threshold = 1;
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
    return { property: 'threshold', value: node.threshold ?? 1, values: [1, 2, 3, 4] };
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
