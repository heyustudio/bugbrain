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
  const isLeftInput = (n: BrainNode) => n.kind === 'input' || (n.kind === 'bias' && !!n.fixed);
  const inputs = nodes.filter(isLeftInput);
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
    const sensor = isLeftInput(node);
    const group = sensor ? inputs : outputs;
    const growth = node.kind === 'neuron' ? .82 + (node.threshold ?? 1) * .09 : 1;
    const w = node.fixed ? span : diameter * growth;
    const h = node.fixed ? Math.min(w * .65, height / group.length * .78) : w;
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
  placeWireLabels(curves, pieces, stud);
  return { pieces, sockets, curves, stud, large, height };
}

function sampleWires(
  graph: BrainGraph,
  curves: Map<string, ReturnType<typeof wireCurve>>,
  ignoreNodeId?: string,
): Point[] {
  const pts: Point[] = [];
  for (const w of graph.wires) {
    if (ignoreNodeId && (w.fromNode === ignoreNodeId || w.toNode === ignoreNodeId)) continue;
    const curve = curves.get(w.id);
    if (!curve) continue;
    for (let i = 0; i <= 24; i++) pts.push(curve.point(i / 24));
    pts.push({ x: curve.x, y: curve.y });
  }
  return pts;
}

function wireClearance(x: number, y: number, blockWidth: number, stud: number, wirePts: Point[]): number {
  if (!wirePts.length) return Infinity;
  const rBody = blockWidth / 2 + 6;
  const rStud = stud / 2 + 6;
  const half = blockWidth / 2;
  let minGap = Infinity;
  for (const q of wirePts) {
    const gBody = Math.hypot(x - q.x, y - q.y) - rBody;
    const gIn = Math.hypot(x - half - q.x, y - q.y) - rStud;
    const gOut = Math.hypot(x + half - q.x, y - q.y) - rStud;
    const g = Math.min(gBody, gIn, gOut);
    if (g < minGap) minGap = g;
  }
  return minGap;
}

// A release on another block should never bury its sockets. Snap to the
// nearest free spot beside the existing pieces, or reject a full board.
// When placing a newly added block (avoidWires = true), also do best-effort
// avoidance of existing wires and crowded centers.
export function settleBlock(
  graph: BrainGraph,
  id: string,
  size: Size,
  options?: { avoidWires?: boolean },
): BrainGraph | undefined {
  const avoidWires = !!options?.avoidWires;
  const { pieces, curves, stud } = boardLayout(graph, size);
  const block = pieces.find(p => p.node.id === id)!;
  const others = pieces.filter(p => p !== block && !p.node.fixed);
  const dx = (p: Piece) => (p.width + block.width) / 2 + stud + 6;
  const dy = (p: Piece) => (p.height + block.height) / 2 + 6;
  const free = (x: number, y: number) => others.every(p =>
    Math.abs(x - p.x) >= dx(p) - .5 || Math.abs(y - p.y) >= dy(p) - .5);

  const wirePts = sampleWires(graph, curves, id);
  const initialWireGap = wireClearance(block.x, block.y, block.width, stud, wirePts);
  if (free(block.x, block.y) && (!avoidWires || initialWireGap >= 4)) return graph;

  const fixedPiece = pieces.find(p => p.node.fixed);
  const left = (fixedPiece?.width ?? 0) + block.width / 2 + stud * 1.52;
  const right = size.width - left;
  const top = block.height / 2;
  const bottom = size.height - top;
  if (left > right + 1 || top > bottom + 1) return undefined;

  const clampX = (x: number) => clamp(x, left, right);
  const clampY = (y: number) => clamp(y, top, bottom);
  const xs = new Set<number>([clampX(block.x), clampX(size.width / 2), left, right]);
  const ys = new Set<number>([clampY(block.y), clampY(size.height / 2), top, bottom]);
  for (const p of others) {
    xs.add(p.x - dx(p));
    xs.add(p.x + dx(p));
    ys.add(p.y - dy(p));
    ys.add(p.y + dy(p));
  }
  const cols = avoidWires ? 11 : 7;
  const rows = avoidWires ? 9 : 7;
  for (let i = 0; i <= cols; i++) xs.add(left + (right - left) * i / cols);
  for (let j = 0; j <= rows; j++) ys.add(top + (bottom - top) * j / rows);

  const blockMargin = (x: number, y: number) => {
    if (!others.length) return 40;
    let best = Infinity;
    for (const p of others) {
      const m = Math.max(Math.abs(x - p.x) - dx(p), Math.abs(y - p.y) - dy(p));
      if (m < best) best = m;
    }
    return best;
  };

  let best: Point | undefined;
  let bestClear = false;
  let bestScore = -Infinity;

  for (const x of xs) for (const y of ys) {
    if (x < left - .5 || y < top - .5 || x > right + .5 || y > bottom + .5 || !free(x, y)) continue;
    const dist = Math.hypot(x - block.x, y - block.y);
    const wGap = wireClearance(x, y, block.width, stud, wirePts);
    if (!avoidWires) {
      const score = -dist + Math.min(wGap, 10) * .05;
      if (score > bestScore) {
        bestScore = score;
        best = { x: x * 720 / size.width, y: y * 350 / size.height };
      }
      continue;
    }
    const clear = wGap >= 0;
    const bGap = Math.max(0, blockMargin(x, y));
    const score = clear
      ? Math.min(wGap, 22) * 1.4 + Math.min(bGap, 32) * .7 - dist * .42
      : wGap * 3 + Math.min(bGap, 24) * .4 - dist * .15;
    if ((clear && !bestClear) || (clear === bestClear && score > bestScore)) {
      bestClear = clear;
      bestScore = score;
      best = { x: x * 720 / size.width, y: y * 350 / size.height };
    }
  }
  if (best) return { ...graph, nodes: graph.nodes.map(n => n.id === id ? { ...n, ...best } : n) };
}

// Expand fixed input/output hit zones outward toward the screen edges (and across
// inter-tile gaps within their column) so releasing near the rim still connects.
const EDGE_REACH = 140;
const OUTER_Y_PAD = 28;

function hitsPiece(pieces: Piece[], piece: Piece, port: Socket, point: Point): boolean {
  if (!piece.node.fixed) {
    return Math.abs(point.x - piece.x) <= piece.width / 2 && Math.abs(point.y - piece.y) <= piece.height / 2;
  }
  const leftSide = port.direction === 'out';
  const minX = leftSide ? piece.x - piece.width / 2 - EDGE_REACH : piece.x - piece.width / 2;
  const maxX = leftSide ? piece.x + piece.width / 2 : piece.x + piece.width / 2 + EDGE_REACH;
  if (point.x < minX || point.x > maxX) return false;

  const siblings = pieces
    .filter(p => p.node.fixed && p.sockets[0]?.direction === port.direction)
    .sort((a, b) => a.y - b.y);
  const idx = siblings.indexOf(piece);
  const prev = idx > 0 ? siblings[idx - 1] : undefined;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : undefined;
  const minY = prev ? (prev.y + piece.y) / 2 : piece.y - piece.height / 2 - OUTER_Y_PAD;
  const maxY = next ? (piece.y + next.y) / 2 : piece.y + piece.height / 2 + OUTER_Y_PAD;
  return point.y >= minY && point.y <= maxY;
}

// A dragged wire snaps to the whole receiving piece (and toward the screen edge for fixed tiles).
export function nearest(pieces: Piece[], source: Socket, point: Point) {
  let best: Socket | undefined;
  let distance = 28;
  for (const piece of pieces) {
    for (const p of piece.sockets) {
      if (p.direction === source.direction) continue;
      const inside = p.node !== source.node && hitsPiece(pieces, piece, p, point);
      const d = inside ? Math.abs(point.y - p.y) / Math.max(piece.height, 1) : Math.hypot(point.x - p.x, point.y - p.y);
      if (d < distance && (p.node !== source.node || d < piece.width * .48)) {
        best = p;
        distance = d;
      }
    }
  }
  return best;
}

// Rewiring a connected input port snaps to any input port (including the whole piece and right screen edge).
export function nearestInput(pieces: Piece[], point: Point) {
  let best: Socket | undefined;
  let distance = 28;
  for (const piece of pieces) {
    for (const p of piece.sockets) {
      if (p.direction !== 'in') continue;
      const inside = hitsPiece(pieces, piece, p, point);
      const d = inside ? Math.abs(point.y - p.y) / Math.max(piece.height, 1) : Math.hypot(point.x - p.x, point.y - p.y);
      if (d < distance) {
        best = p;
        distance = d;
      }
    }
  }
  return best;
}

function cubic(a: Point, c: Point, d: Point, b: Point) {
  const point = (t: number) => {
    const s = 1 - t;
    return {
      x: s ** 3 * a.x + 3 * s * s * t * c.x + 3 * s * t * t * d.x + t ** 3 * b.x,
      y: s ** 3 * a.y + 3 * s * s * t * c.y + 3 * s * t * t * d.y + t ** 3 * b.y,
    };
  };
  return {
    path: `M${a.x} ${a.y} C${c.x} ${c.y} ${d.x} ${d.y} ${b.x} ${b.y}`,
    point, ...point(.5),
  };
}

// Uniform arc-length sampler along a parametric curve so guide animations move
// at a steady visual speed and land on exact socket centers without CSS offset-path.
export function arcSampler(point: (t: number) => Point, steps = 48): (u: number) => Point {
  const pts: Point[] = [];
  const dist: number[] = [0];
  let total = 0;
  for (let i = 0; i <= steps; i++) {
    const p = point(i / steps);
    if (i > 0) {
      total += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
      dist.push(total);
    }
    pts.push(p);
  }
  return (u: number): Point => {
    if (u <= 0 || total === 0) return pts[0];
    if (u >= 1) return pts[steps];
    const target = u * total;
    let lo = 0, hi = steps;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (dist[mid] <= target) lo = mid;
      else hi = mid;
    }
    const span = dist[hi] - dist[lo];
    const f = span > 0 ? (target - dist[lo]) / span : 0;
    return {
      x: pts[lo].x + (pts[hi].x - pts[lo].x) * f,
      y: pts[lo].y + (pts[hi].y - pts[lo].y) * f,
    };
  };
}

export function wireCurve(a: Point, b: Point, loop = false, height?: number) {
  if (loop) {
    const r = (a.x - b.x) / 2;
    const dy = r * (a.y < r * 2.6 ? 2.92 : -2.92);
    return cubic(a, { x: a.x + 1.5 * r, y: a.y + dy }, { x: b.x - 1.5 * r, y: b.y + dy }, b);
  }
  // On small screens the two socket hit areas can cover nearly all of a
  // short connection. Bow it into free space so the midpoint stays tappable.
  const midY = (a.y + b.y) / 2;
  const gap = Math.hypot(b.x - a.x, b.y - a.y);
  const bend = height && gap < 57 && Math.abs(b.y - a.y) < 24
    ? (midY < height * .5 ? -1 : 1) * Math.min(32, (57 - gap) * 1.4) : 0;
  const dx = Math.max(14, Math.abs(b.x - a.x) * .41);
  return cubic(a, { x: a.x + dx, y: a.y + bend }, { x: b.x - dx, y: b.y + bend }, b);
}

// The weight badge and the teaching hand need the same clear place to tap.
// A geometric midpoint can land inside a neuron or right at a crossing.
function placeWireLabels(curves: Map<string, ReturnType<typeof wireCurve>>, pieces: Piece[], stud: number) {
  const radius = clamp(stud * .87, 11, 21);
  const obstacles = pieces.flatMap(p => [
    ...p.sockets.map(s => ({ ...s, radius: stud / 2 + 7 })),
    ...(p.node.fixed ? [] : [{ x: p.x, y: p.y, radius: p.width / 2 + 4 }]),
  ]);
  const samples = Array.from(curves.values(), curve => ({
    curve, points: Array.from({ length: 25 }, (_, i) => curve.point(i / 24)),
  }));
  for (const { curve, points } of samples) {
    let best = -Infinity;
    for (let i = 4; i <= 20; i++) {
      const p = points[i];
      let gap = radius + 6;
      for (const o of obstacles) gap = Math.min(gap, Math.hypot(p.x - o.x, p.y - o.y) - o.radius);
      for (const other of samples) {
        if (other.curve === curve) continue;
        for (const q of other.points) gap = Math.min(gap, Math.hypot(p.x - q.x, p.y - q.y));
      }
      const score = gap - Math.abs(i - 12) * .7;
      if (score > best) {
        best = score;
        curve.x = p.x;
        curve.y = p.y;
      }
    }
    obstacles.push({ x: curve.x, y: curve.y, radius: radius * 1.3 });
  }
}
