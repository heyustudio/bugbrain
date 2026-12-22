import { portKey } from '../engine/brain';
import { BrainGraph, BrainNode, getNodePorts, PortDef } from '../engine/types';

export interface Point { x: number; y: number }
interface Size { width: number; height: number }

export interface Socket extends Point {
  id: string;
  node: BrainNode;
  name: string;
  direction: PortDef['direction'];
}

export interface Piece extends Size, Point {
  node: BrainNode;
  sockets: Socket[];
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

// Saves use the original 720 × 350 board. Lay out the fixed pieces in rows and
// project the player's placed pieces into the free space between them.
export function boardLayout({ nodes, wires }: BrainGraph, { width, height }: Size) {
  const inputs = nodes.filter(n => n.kind === 'input');
  const outputs = nodes.filter(n => n.kind === 'output');
  const rows = Math.max(inputs.length, outputs.length);
  const large = rows === 1;
  const span = Math.min(width * (large ? .265 : .2), height / rows * 1.93, 188);
  const movable = nodes.length - inputs.length - outputs.length;
  const perColumn = Math.max(1.75, rows, large ? movable : Math.ceil(movable / 2));
  const diameter = Math.max(30, Math.min(width * (large ? .19 : .121), height / perColumn * .99, 106));
  const stud = clamp(Math.min(span * .24, diameter * .365), 12, 38);
  const sockets = new Map<string, Socket>();

  const pieces = nodes.map((node): Piece => {
    const sensor = node.kind === 'input';
    const group = sensor ? inputs : outputs;
    const chip = node.kind === 'latch';
    const growth = node.kind === 'neuron' ? .82 + (node.threshold ?? 2) * .09 : 1;
    const w = node.fixed ? span : chip ? diameter * 1.24 : diameter * growth;
    const h = node.fixed ? Math.min(w * .65, height / group.length * .78) : chip ? diameter * 1.35 : w;
    const margin = span + w / 2 + stud * 1.52;
    const x = node.fixed ? (sensor ? w / 2 : width - w / 2)
      : clamp(node.x * width / 720, margin, width - margin);
    const y = node.fixed ? height * (group.indexOf(node) + .5) / group.length
      : clamp(node.y * height / 350, h / 2, height - h / 2);

    const ports = getNodePorts(node).map(({ name, direction, dy }) => {
      const id = portKey(node.id, name);
      const port = {
        id, node, name, direction,
        x: x + (direction === 'out' ? 1 : -1) * w / 2,
        y: y + Math.sign(dy) * h * .26,
      };
      sockets.set(id, port);
      return port;
    });

    return { node, width: w, height: h, x, y, sockets: ports };
  });

  const curves = new Map<string, ReturnType<typeof wireCurve>>();
  for (const link of wires) {
    const a = sockets.get(portKey(link.fromNode, link.fromPort));
    const b = sockets.get(portKey(link.toNode, link.toPort));
    if (a && b) curves.set(link.id, wireCurve(a, b, a.node.id === b.node.id, height));
  }
  return { pieces, sockets, curves, stud, large, height };
}

// A release on another block should never bury its sockets. Snap to the
// nearest free spot beside the existing pieces, or reject a full board.
export function settleBlock(graph: BrainGraph, id: string, size: Size): BrainGraph | undefined {
  const { pieces, stud } = boardLayout(graph, size);
  const block = pieces.find(p => p.node.id === id)!;
  const others = pieces.filter(p => p !== block && !p.node.fixed);
  const dx = (p: Piece) => (p.width + block.width) / 2 + stud + 6;
  const dy = (p: Piece) => (p.height + block.height) / 2 + 6;
  const free = (x: number, y: number) => others.every(p =>
    Math.abs(x - p.x) >= dx(p) - .5 || Math.abs(y - p.y) >= dy(p) - .5);
  if (free(block.x, block.y)) return graph;

  const left = pieces.find(p => p.node.fixed)!.width + block.width / 2 + stud * 1.52;
  const top = block.height / 2;
  const xs = [block.x, left, size.width - left, ...others.flatMap(p => [p.x - dx(p), p.x + dx(p)])];
  const ys = [block.y, top, size.height - top, ...others.flatMap(p => [p.y - dy(p), p.y + dy(p)])];
  let best: Point | undefined;
  let distance = Infinity;
  for (const x of xs) for (const y of ys) {
    if (x < left || y < top || x > size.width - left || y > size.height - top || !free(x, y)) continue;
    const d = Math.hypot(x - block.x, y - block.y);
    if (d < distance) {
      distance = d;
      best = { x: x * 720 / size.width, y: y * 350 / size.height };
    }
  }
  if (best) return { ...graph, nodes: graph.nodes.map(n => n.id === id ? { ...n, ...best } : n) };
}

// A dragged wire snaps to the whole receiving piece.
export function nearest(pieces: Piece[], source: Socket, point: Point) {
  let best: Socket | undefined;
  let distance = 28;
  for (const piece of pieces) {
    const dx = Math.abs(point.x - piece.x);
    const dy = Math.abs(point.y - piece.y);
    for (const p of piece.sockets) {
      if (p.direction === source.direction) continue;
      const inside = dx <= piece.width / 2 && dy <= piece.height / 2 && p.node !== source.node;
      const d = inside ? Math.abs(point.y - p.y) / piece.height : Math.hypot(point.x - p.x, point.y - p.y);
      if (d < distance && (p.node !== source.node || d < piece.width * .48)) {
        best = p;
        distance = d;
      }
    }
  }
  return best;
}

export function wireCurve(a: Point, b: Point, loop = false, height?: number) {
  if (loop) {
    const r = (a.x - b.x) / 2;
    const dy = r * (a.y < r * 2.6 ? 2.92 : -2.92);
    return {
      path: `M${a.x},${a.y} c${r * 1.5},${dy} ${-3.5 * r},${dy} ${-2 * r},0`,
      x: a.x - r, y: a.y + dy * .75,
    };
  }
  // On small screens the two socket hit areas can cover nearly all of a
  // short connection. Bow it into free space so the midpoint stays tappable.
  const midY = (a.y + b.y) / 2;
  const gap = Math.hypot(b.x - a.x, b.y - a.y);
  const bend = height && gap < 57 && Math.abs(b.y - a.y) < 24
    ? (midY < height * .5 ? -1 : 1) * Math.min(32, (57 - gap) * 1.4) : 0;
  const dx = Math.max(14, Math.abs(b.x - a.x) * .41);
  return {
    path: `M${a.x} ${a.y} C${a.x + dx} ${a.y + bend} ${b.x - dx} ${b.y + bend} ${b.x} ${b.y}`,
    x: (a.x + b.x) / 2, y: midY + .75 * bend,
  };
}
