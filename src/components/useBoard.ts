import { KeyboardEvent, PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import { BrainGraph, BrainNode, BrainWire, PaletteBlockKind } from '../engine/types';
import { addBlock, discard, Part, rewireInputPort, wire } from '../game/circuits';
import { CanopyLevelSpec } from '../game/types';
import { boardLayout, nearest, nearestInput, Point, settleBlock, Socket } from './boardLayout';

type Source = Part | { kind: 'socket'; port: Socket } | { kind: 'tray'; tool: PaletteBlockKind };
export interface RewireBundle {
  fromPortId: string;
  wires: BrainWire[];
}
interface Gesture {
  pointer: number;
  source: Source;
  start: Point;
  dragged?: boolean;
  bundle?: RewireBundle;
  addition?: BrainNode;
  result?: BrainGraph;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

function connected(graph: BrainGraph, first: Socket, second: Socket) {
  const [a, b] = first.direction === 'out' ? [first, second] : [second, first];
  const existing = graph.wires.find(w => w.fromNode === a.node.id && w.fromPort === a.name
    && w.toNode === b.node.id && w.toPort === b.name);
  const link = wire(a.node.id, b.node.id, 1, b.name);
  return existing ? { existing, next: graph } : { next: { ...graph, wires: [...graph.wires, link] } };
}

function removeBundle(graph: BrainGraph, bundle: BrainWire[]): BrainGraph {
  const ids = new Set(bundle.map(w => w.id));
  return { ...graph, wires: graph.wires.filter(w => !ids.has(w.id)) };
}

export function useBoard(brain: BrainGraph, onEdit: (graph: BrainGraph) => void,
  onPreview: (graph?: BrainGraph) => void, tick: number, level: CanopyLevelSpec) {
  const { allowSelfLoop, hintSolution } = level;
  const board = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [size, setSize] = useState({ width: 720, height: 350 });
  const [pending, setPending] = useState<string>();
  const [rewiring, setRewiring] = useState<RewireBundle>();
  const [cursor, setCursor] = useState<Point>();
  const [selected, select] = useState<Part>();
  const [preview, setPreview] = useState<BrainGraph>();
  const graph = preview ?? brain;
  const layout = useMemo(() => boardLayout(graph, size), [graph, size]);
  const source = pending ? layout.sockets.get(pending) : undefined;
  function receiverAt(port: Socket, point: Point) {
    const end = nearest(layout.pieces, port, point);
    return allowSelfLoop || end?.node.id !== port.node.id ? end : undefined;
  }
  const target = source && cursor ? receiverAt(source, cursor) : undefined;
  const rewireTarget = useMemo(() => {
    if (!rewiring || !cursor) return undefined;
    const dest = nearestInput(layout.pieces, cursor);
    if (!dest) return undefined;
    if (dest.id === rewiring.fromPortId) return dest;
    const check = rewireInputPort(brain, rewiring.wires, { nodeId: dest.node.id, portName: dest.name }, !!allowSelfLoop);
    return check.moved > 0 ? dest : undefined;
  }, [rewiring, cursor, layout.pieces, brain, allowSelfLoop]);

  useLayoutEffect(() => {
    const el = board.current!;
    const resize = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width > 0 && height > 0) {
        setSize(prev => prev.width === width && prev.height === height ? prev : { width, height });
      }
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : undefined;
    observer?.observe(el);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);
    resize();
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, []);

  function clear() {
    gesture.current = null;
    select(undefined);
    setPending(undefined);
    setRewiring(undefined);
    setPreview(undefined);
    setCursor(undefined);
  }

  useEffect(() => {
    // Keep the slider available between edits to the same part.
    if (selected && !tick && (selected.kind === 'node' ? brain.nodes : brain.wires).some(p => p.id === selected.id)) {
      setPreview(undefined);
    } else clear();
  }, [brain, tick]);

  useEffect(() => {
    if (selected && preview) onPreview(preview);
    else if (rewiring) {
      if (!rewireTarget) onPreview(removeBundle(brain, rewiring.wires));
      else if (rewireTarget.id === rewiring.fromPortId) onPreview(undefined);
      else onPreview(rewireInputPort(brain, rewiring.wires, { nodeId: rewireTarget.node.id, portName: rewireTarget.name }, !!allowSelfLoop).next);
    } else if (source && target) onPreview(connected(brain, source, target).next);
    else onPreview(undefined);
  }, [brain, selected, preview, rewiring, rewireTarget?.id, source?.id, target?.id, allowSelfLoop, onPreview]);

  useEffect(() => {
    function cancel(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape' && (pending || rewiring || selected || gesture.current) && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        clear();
      }
    }
    function outside(e: globalThis.PointerEvent) {
      const el = e.target as Element | null;
      if (!board.current?.contains(el) && !el?.closest('.meter')) clear();
    }
    document.addEventListener('keydown', cancel);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      document.removeEventListener('keydown', cancel);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [pending, rewiring, selected]);

  function commit(next: BrainGraph, sound?: 'place' | 'remove' | 'connect') {
    clear();
    if (sound) sfx[sound]();
    onEdit(next);
  }

  function connect(first: Socket, second: Socket) {
    if (first.node.id === second.node.id && !allowSelfLoop) {
      sfx.bonk();
      clear();
      return;
    }
    const { existing, next } = connected(brain, first, second);
    if (existing) {
      clear();
      select({ kind: 'wire', id: existing.id });
    } else commit(next, 'connect');
  }

  function tap(item: Source) {
    if (item.kind === 'tray') {
      const next = addBlock(brain, item.tool, hintSolution);
      return place(next, next.nodes.at(-1)!.id, true);
    }
    if (item.kind === 'socket') {
      if (source && item.port.direction !== source.direction) return connect(source, item.port);
      clear();
      setPending(pending === item.port.id ? undefined : item.port.id);
      sfx.place();
      return;
    }
    if (item.kind === 'node' && source) {
      const port = layout.pieces.find(p => p.node.id === item.id)?.sockets
        .find(p => p.direction !== source.direction);
      if (port) return connect(source, port);
    }
    clear();
    if (selected?.id !== item.id) select(item);
    sfx.click();
  }

  function place(next: BrainGraph, id: string, avoidWires = false) {
    const settled = settleBlock(next, id, size, { avoidWires });
    if (settled) return commit(settled, 'place');
    sfx.bonk();
    clear();
  }

  function local(e: PointerEvent): Point {
    const rect = board.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function begin(e: PointerEvent, item: Source) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { pointer: e.pointerId, source: item, start: local(e) };
  }

  // The grip determines the gesture. A node body moves, an output or empty input
  // socket creates a new wire, and a connected input socket drags its wire bundle.
  function move(e: PointerEvent) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointer) return;
    const p = local(e);
    const dx = p.x - g.start.x, dy = p.y - g.start.y;
    if (!g.dragged && Math.hypot(dx, dy) < 7) return;
    const firstMove = !g.dragged;
    g.dragged = true;
    const item = g.source;
    if (item.kind === 'wire') return;
    select(undefined);
    if (item.kind === 'socket') {
      if (firstMove && item.port.direction === 'in') {
        const attached = brain.wires.filter(w => w.toNode === item.port.node.id && w.toPort === item.port.name);
        if (attached.length) g.bundle = { fromPortId: item.port.id, wires: attached };
      }
      if (g.bundle) {
        setPending(undefined);
        setRewiring(g.bundle);
        setCursor(p);
        return;
      }
      setRewiring(undefined);
      setPending(item.port.id);
      setCursor(p);
      return;
    }

    setPending(undefined);
    setRewiring(undefined);
    const placing = item.kind === 'tray';
    const node = placing ? (g.addition ??= addBlock(brain, item.tool).nodes.at(-1)!)
      : brain.nodes.find(n => n.id === item.id)!;
    const placed = {
      ...node,
      x: clamp(Math.round(placing ? p.x * 720 / size.width : node.x + dx * 720 / size.width), 215, 505),
      y: clamp(Math.round(placing ? p.y * 350 / size.height : node.y + dy * 350 / size.height), 34, 316),
    };
    const outside = p.x < -18 || p.x > size.width + 18 || p.y < -18 || p.y > size.height + 18;
    g.result = outside ? undefined : { ...brain, nodes: placing ? [...brain.nodes, placed] :
      brain.nodes.map(n => n.id === node.id ? placed : n) };
    setPreview(g.result);
  }

  function end(e: PointerEvent) {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointer) return;
    move(e);
    gesture.current = null;
    if (!g.dragged) return tap(g.source);
    if (g.bundle) {
      const dest = nearestInput(layout.pieces, local(e));
      if (!dest) return commit(removeBundle(brain, g.bundle.wires), 'remove');
      if (dest.id === g.bundle.fromPortId) return clear();
      const res = rewireInputPort(brain, g.bundle.wires, { nodeId: dest.node.id, portName: dest.name }, !!allowSelfLoop);
      if (res.moved > 0) return commit(res.next, 'connect');
      sfx.bonk();
      return clear();
    }
    if (g.source.kind === 'socket') {
      const receiver = receiverAt(g.source.port, local(e));
      if (receiver) return connect(g.source.port, receiver);
    } else if (g.result) {
      return place(g.result, g.source.kind === 'tray' ? g.addition!.id : g.source.id);
    }
    clear();
  }

  function handlers(item: Source) {
    return {
      onPointerDown: (e: PointerEvent) => begin(e, item),
      onKeyDown: (e: KeyboardEvent) => {
        if ((item.kind === 'node' || item.kind === 'wire') && ['Delete', 'Backspace'].includes(e.key)) {
          e.preventDefault();
          commit(discard(brain, item), 'remove');
        }
      },
      onClick: (e: { detail: number }) => { if (!e.detail) tap(item); },
    };
  }

  return {
    graph, layout, board, source, cursor, target, rewiring, rewireTarget,
    moving: !!preview && !selected, selected, handlers, commit, clear, setPreview,
    events: { onPointerMove: move, onPointerUp: end, onPointerCancel: clear },
  };
}
