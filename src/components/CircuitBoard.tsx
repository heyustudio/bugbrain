import React, { useMemo, useRef, useState } from 'react';
import { TickTrace, classifyGraphTopology, portKey } from '../engine/brain';
import {
  AbstractionChipKind,
  BrainGraph,
  BrainNode,
  BrainWire,
  DecayTicks,
  DiscreteWeight,
  PortDef,
  canConnectPorts,
  countPlaceableNodes,
  getNodeDimensions,
  getNodePorts,
  getPortAbsPos,
} from '../engine/types';
import { CanopyLevelSpec } from '../game/types';

interface CircuitBoardProps {
  level: CanopyLevelSpec;
  brain: BrainGraph;
  trace?: TickTrace;
  liveSensors: Record<string, number>;
  selectedNodeId: string | null;
  selectedWireId: string | null;
  onSelectNode: (id: string | null) => void;
  onSelectWire: (id: string | null) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  onAddWire: (fromNode: string, fromPort: string, toNode: string, toPort: string) => void;
  onUpdateWire: (wireId: string, patch: Partial<BrainWire>) => void;
  onDeleteWire: (wireId: string) => void;
  onUpdateNode: (nodeId: string, patch: Partial<BrainNode>) => void;
  onDeleteNode: (nodeId: string) => void;
  onPeekChip: (chip: AbstractionChipKind) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

const BOARD_W = 720;
const BOARD_H = 350;

function makeWirePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  selfLoop: boolean,
  isBackEdge: boolean,
): { d: string; midX: number; midY: number } {
  if (selfLoop) {
    // Graceful high memory halo looping cleanly over the glossy orb
    const topY = y1 - 84;
    return {
      d: `M ${x1} ${y1} C ${x1 + 58} ${topY}, ${x2 - 58} ${topY}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: topY + 14,
    };
  }
  if (isBackEdge && x1 > x2 - 20) {
    const arcY = Math.min(y1, y2) - 62;
    return {
      d: `M ${x1} ${y1} C ${x1 + 44} ${arcY}, ${x2 - 44} ${arcY}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: arcY + 14,
    };
  }
  const dx = Math.max(46, Math.abs(x2 - x1) * 0.44);
  const c1x = x1 + dx;
  const c2x = x2 - dx;
  const midX = 0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2;
  const midY = 0.5 * y1 + 0.5 * y2;
  return {
    d: `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`,
    midX,
    midY,
  };
}

export const CircuitBoard: React.FC<CircuitBoardProps> = ({
  level,
  brain,
  trace,
  liveSensors,
  selectedNodeId,
  selectedWireId,
  onSelectNode,
  onSelectWire,
  onMoveNode,
  onAddWire,
  onUpdateWire,
  onDeleteWire,
  onUpdateNode,
  onDeleteNode,
  onPeekChip,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Synchronous ref-backed Tap-to-Connect & Drag-to-Connect (battle-tested mobile & desktop UX!)
  const [pendingPort, setPendingPort] = useState<{
    nodeId: string;
    port: string;
    direction: 'in' | 'out';
  } | null>(null);
  const pendingPortRef = useRef<{
    nodeId: string;
    port: string;
    direction: 'in' | 'out';
  } | null>(null);

  const updatePendingPort = (
    next: { nodeId: string; port: string; direction: 'in' | 'out' } | null,
  ) => {
    pendingPortRef.current = next;
    setPendingPort(next);
  };

  const dragNodeRef = useRef<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const dragWireRef = useRef<{
    nodeId: string;
    port: string;
    direction: 'in' | 'out';
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const [dragWirePreview, setDragWirePreview] = useState<{
    nodeId: string;
    port: string;
    direction: 'in' | 'out';
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const nodeMap = useMemo(() => {
    const m = new Map<string, BrainNode>();
    for (const n of brain.nodes) m.set(n.id, n);
    return m;
  }, [brain.nodes]);

  const { backEdgeIds } = useMemo(() => classifyGraphTopology(brain), [brain]);

  const toSvgCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const res = pt.matrixTransform(ctm.inverse());
    return { x: res.x, y: res.y };
  };

  const isCompatibleTarget = (
    src: { nodeId: string; port: string; direction: 'in' | 'out' },
    candNode: BrainNode,
    candPort: PortDef,
  ): boolean => {
    if (src.direction === candPort.direction) return false;
    const srcNode = nodeMap.get(src.nodeId);
    if (!srcNode) return false;
    if (src.direction === 'out') {
      return canConnectPorts(srcNode, src.port, candNode, candPort.name);
    }
    return canConnectPorts(candNode, candPort.name, srcNode, src.port);
  };

  const completeConnection = (
    a: { nodeId: string; port: string; direction: 'in' | 'out' },
    b: { nodeId: string; port: string; direction: 'in' | 'out' },
  ) => {
    if (a.direction === 'out' && b.direction === 'in') {
      onAddWire(a.nodeId, a.port, b.nodeId, b.port);
    } else if (a.direction === 'in' && b.direction === 'out') {
      onAddWire(b.nodeId, b.port, a.nodeId, a.port);
    }
  };

  const handlePortPointerDown = (
    e: React.PointerEvent,
    node: BrainNode,
    port: PortDef,
  ) => {
    e.stopPropagation();

    const curPending = pendingPortRef.current;
    if (curPending) {
      if (curPending.nodeId === node.id && curPending.port === port.name) {
        updatePendingPort(null);
        return;
      }
      if (isCompatibleTarget(curPending, node, port)) {
        completeConnection(curPending, {
          nodeId: node.id,
          port: port.name,
          direction: port.direction,
        });
        updatePendingPort(null);
        return;
      }
    }

    const pos = getPortAbsPos(node, port.direction, port.name);
    try {
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic events
    }

    const nextDrag = {
      nodeId: node.id,
      port: port.name,
      direction: port.direction,
      startX: pos.x,
      startY: pos.y,
      curX: pos.x,
      curY: pos.y,
      moved: false,
    };
    dragWireRef.current = nextDrag;
    setDragWirePreview(nextDrag);
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: BrainNode) => {
    e.stopPropagation();
    updatePendingPort(null);
    onSelectWire(null);
    onSelectNode(node.id);
    if (node.fixed) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    try {
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic capture error
    }
    dragNodeRef.current = {
      nodeId: node.id,
      offsetX: node.x - pt.x,
      offsetY: node.y - pt.y,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    if (dragNodeRef.current) {
      const dn = dragNodeRef.current;
      const pt = toSvgCoords(e.clientX, e.clientY);
      const nx = Math.max(150, Math.min(BOARD_W - 150, Math.round((pt.x + dn.offsetX) / 8) * 8));
      const ny = Math.max(44, Math.min(BOARD_H - 44, Math.round((pt.y + dn.offsetY) / 8) * 8));
      onMoveNode(dn.nodeId, nx, ny);
    } else if (dragWireRef.current) {
      const dw = dragWireRef.current;
      const pt = toSvgCoords(e.clientX, e.clientY);
      const dist = Math.hypot(pt.x - dw.startX, pt.y - dw.startY);
      const nextDrag = {
        ...dw,
        curX: pt.x,
        curY: pt.y,
        moved: dw.moved || dist > 8,
      };
      dragWireRef.current = nextDrag;
      setDragWirePreview(nextDrag);
    }
  };

  const handleSvgPointerUp = () => {
    if (dragNodeRef.current) {
      dragNodeRef.current = null;
      return;
    }
    const dw = dragWireRef.current;
    if (dw) {
      dragWireRef.current = null;
      setDragWirePreview(null);
      if (dw.moved) {
        // Magnetic snap within 38 SVG units!
        let bestTarget: {
          nodeId: string;
          port: string;
          direction: 'in' | 'out';
          dist: number;
        } | null = null;

        for (const n of brain.nodes) {
          for (const p of getNodePorts(n)) {
            if (!isCompatibleTarget(dw, n, p)) continue;
            const pos = getPortAbsPos(n, p.direction, p.name);
            const d = Math.hypot(pos.x - dw.curX, pos.y - dw.curY);
            if (d <= 38 && (!bestTarget || d < bestTarget.dist)) {
              bestTarget = { nodeId: n.id, port: p.name, direction: p.direction, dist: d };
            }
          }
        }
        if (bestTarget) {
          completeConnection(dw, bestTarget);
          updatePendingPort(null);
        }
      } else {
        // Crisp tap -> engage Tap-to-Connect mode!
        updatePendingPort({
          nodeId: dw.nodeId,
          port: dw.port,
          direction: dw.direction,
        });
        onSelectNode(null);
        onSelectWire(null);
      }
    }
  };

  const activeSourceForHighlight = dragWirePreview ?? pendingPort;
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const selectedWire = selectedWireId
    ? brain.wires.find((w) => w.id === selectedWireId) ?? null
    : null;

  const placedCount = countPlaceableNodes(brain);

  return (
    <div className="circuit-board-wrap" data-testid="circuit-board-wrap">
      {pendingPort && (
        <div className="wire-hint-banner" data-testid="wire-hint-banner">
          Tap a glowing {pendingPort.direction === 'out' ? 'input' : 'output'} port to wire (or tap empty board to cancel)
        </div>
      )}

      {/* Compact Board Top HUD: Undo / Redo + Par count */}
      <div className="board-hud-bar">
        <span className="board-label-chip">🧠 Neural Board</span>
        <div className="board-hud-right">
          <button
            type="button"
            className="mini-btn"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
          >
            ↶
          </button>
          <button
            type="button"
            className="mini-btn"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
          >
            ↷
          </button>
          <span
            className={`mini-badge ${placedCount <= level.par.maxBlocks ? 'par-good' : ''}`}
            data-testid="block-count-stat"
          >
            Blocks: {placedCount} (Par ≤ {level.par.maxBlocks})
          </span>
          <span className="mini-badge" data-testid="wire-count-stat">
            Wires: {brain.wires.length}
          </span>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="circuit-svg"
        viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
        onClick={() => {
          updatePendingPort(null);
          onSelectNode(null);
          onSelectWire(null);
        }}
        data-testid="circuit-board-svg"
      >
        {/* Glossy Toy SVG Gradients & Filters */}
        <defs>
          <radialGradient id="orbIdleGrad" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="42%" stopColor="#e8f3ee" />
            <stop offset="85%" stopColor="#bfd8cc" />
            <stop offset="100%" stopColor="#8eb3a2" />
          </radialGradient>
          <radialGradient id="orbHotGrad" cx="34%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="38%" stopColor="#4ade80" />
            <stop offset="85%" stopColor="#16a34a" />
            <stop offset="100%" stopColor="#15803d" />
          </radialGradient>
          <radialGradient id="biasOrbGrad" cx="35%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#dbeafe" />
            <stop offset="42%" stopColor="#60a5fa" />
            <stop offset="88%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </radialGradient>
          <linearGradient id="chipGoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="sensorCapGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f0fdf4" />
            <stop offset="100%" stopColor="#dcfce7" />
          </linearGradient>
          <linearGradient id="actuatorCapGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff7ed" />
            <stop offset="100%" stopColor="#ffedd5" />
          </linearGradient>
        </defs>

        {/* Subtle lane hints */}
        {brain.wires.length === 0 && (
          <text
            x={BOARD_W / 2}
            y={BOARD_H - 16}
            textAnchor="middle"
            fontSize="12.5"
            fontWeight="700"
            fill="#64748b"
            pointerEvents="none"
          >
            Tap or drag from any colored port to connect a wire · Tap a wire to change weight
          </text>
        )}

        {/* ==================== WIRES ==================== */}
        {brain.wires.map((w) => {
          const fromN = nodeMap.get(w.fromNode);
          const toN = nodeMap.get(w.toNode);
          if (!fromN || !toN) return null;

          const p1 = getPortAbsPos(fromN, 'out', w.fromPort);
          const p2 = getPortAbsPos(toN, 'in', w.toPort);
          const selfLoop = w.fromNode === w.toNode;
          const isBackEdge = backEdgeIds.has(w.id);
          const { d, midX, midY } = makeWirePath(p1.x, p1.y, p2.x, p2.y, selfLoop, isBackEdge);

          const isSelected = w.id === selectedWireId;
          const wt = trace?.wireTraces[w.id];
          const isActive = wt?.active ?? false;
          const hasDecay = (w.decayTicks ?? 0) > 0;

          const baseColor = hasDecay
            ? '#d97706'
            : w.weight < 0
              ? '#e11d48'
              : '#0284c7';
          const strokeW = Math.abs(w.weight) === 2 ? 4.8 : 3.2;

          return (
            <g
              key={w.id}
              style={{ cursor: 'pointer' }}
              role="button"
              aria-label={`Wire from ${fromN.label ?? fromN.kind} to ${toN.label ?? toN.kind} weight ${w.weight}`}
              onClick={(e) => {
                e.stopPropagation();
                updatePendingPort(null);
                onSelectNode(null);
                onSelectWire(w.id);
              }}
              data-testid={`wire-${w.id}`}
            >
              {/* Generous mobile touch hit path */}
              <path d={d} fill="none" stroke="transparent" strokeWidth={24} />

              {/* Selection glow halo */}
              {isSelected && (
                <path
                  d={d}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={strokeW + 7}
                  strokeLinecap="round"
                  opacity={0.45}
                />
              )}

              {/* Subtle soft wire drop shadow */}
              <path
                d={d}
                fill="none"
                stroke="rgba(15, 23, 42, 0.12)"
                strokeWidth={strokeW + 1.5}
                strokeLinecap="round"
                transform="translate(0, 2)"
                pointerEvents="none"
              />

              {/* Main wire curve */}
              <path
                d={d}
                fill="none"
                stroke={baseColor}
                strokeWidth={strokeW}
                strokeLinecap="round"
                strokeDasharray={hasDecay ? '8 4 2 4' : isBackEdge ? '10 3' : undefined}
              />

              {/* Animated luminous pulse when carrying live signal */}
              {isActive && (
                <path
                  d={d}
                  fill="none"
                  stroke="#fef9c3"
                  strokeWidth={2.2}
                  strokeDasharray="5 12"
                  strokeLinecap="round"
                  className="wire-pulse-anim"
                  pointerEvents="none"
                />
              )}

              {/* Inhibitory blunt bar indicator near target for negative weights */}
              {w.weight < 0 && (
                <circle
                  cx={p2.x - 10}
                  cy={p2.y}
                  r={4}
                  fill="#e11d48"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                  pointerEvents="none"
                />
              )}

              {/* Weight & feedback pill badge at midpoint */}
              <g transform={`translate(${midX}, ${midY})`}>
                <rect
                  x={isBackEdge || hasDecay ? -24 : -17}
                  y={-11}
                  width={isBackEdge || hasDecay ? 48 : 34}
                  height={22}
                  rx={11}
                  fill={isSelected ? '#1e293b' : '#ffffff'}
                  stroke={baseColor}
                  strokeWidth={2}
                />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                  fill={isSelected ? '#fef08a' : baseColor}
                >
                  {`${w.weight > 0 ? '+' : ''}${w.weight}${hasDecay ? `·${w.decayTicks}t` : isBackEdge ? '↺' : ''}`}
                </text>
              </g>
            </g>
          );
        })}

        {/* Live drag-wire preview */}
        {dragWirePreview && dragWirePreview.moved && (
          <path
            d={
              dragWirePreview.direction === 'out'
                ? makeWirePath(
                    dragWirePreview.startX,
                    dragWirePreview.startY,
                    dragWirePreview.curX,
                    dragWirePreview.curY,
                    false,
                    false,
                  ).d
                : makeWirePath(
                    dragWirePreview.curX,
                    dragWirePreview.curY,
                    dragWirePreview.startX,
                    dragWirePreview.startY,
                    false,
                    false,
                  ).d
            }
            fill="none"
            stroke="#f59e0b"
            strokeWidth={4}
            strokeDasharray="7 5"
            strokeLinecap="round"
            pointerEvents="none"
          />
        )}

        {/* ==================== NODES ==================== */}
        {brain.nodes.map((node) => {
          const { w, h } = getNodeDimensions(node.kind);
          const isSelected = node.id === selectedNodeId;
          const liveVal =
            node.kind === 'input' && node.key
              ? (liveSensors[node.key] ?? 0)
              : trace?.nodeValues[node.id];
          const isHot = liveVal !== undefined && liveVal >= 1;
          const ports = getNodePorts(node);

          const isChip =
            node.kind === 'latch' ||
            node.kind === 'pacemaker' ||
            node.kind === 'inch_motor' ||
            node.kind === 'ant_walk';

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              style={{ cursor: node.fixed ? 'pointer' : 'grab' }}
              data-testid={`node-${node.id}`}
            >
              {/* GLOSSY TOY NEURON ORB */}
              {node.kind === 'neuron' && (
                <g>
                  {(isSelected || isHot) && (
                    <circle
                      r={36}
                      fill="none"
                      stroke={isSelected ? '#f59e0b' : '#22c55e'}
                      strokeWidth={isSelected ? 4 : 3}
                      opacity={0.7}
                    />
                  )}
                  <circle cx={0} cy={4} r={31} fill="rgba(15, 23, 42, 0.16)" />
                  <circle
                    r={31}
                    fill={isHot ? 'url(#orbHotGrad)' : 'url(#orbIdleGrad)'}
                    stroke={isHot ? '#15803d' : '#47685c'}
                    strokeWidth={2.5}
                  />
                  {/* Glossy specular crescent */}
                  <ellipse
                    cx={-9}
                    cy={-14}
                    rx={12}
                    ry={6}
                    transform="rotate(-24 -9 -14)"
                    fill="rgba(255, 255, 255, 0.58)"
                    pointerEvents="none"
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="900"
                    fill={isHot ? '#ffffff' : '#1e293b'}
                    pointerEvents="none"
                  >
                    ≥{node.threshold ?? 2}
                  </text>
                  <text
                    x={0}
                    y={19}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fill={isHot ? '#ecfdf5' : '#475569'}
                    pointerEvents="none"
                  >
                    {trace
                      ? `Σ${trace.portSums[portKey(node.id, 'in')] ?? 0}→${liveVal ?? 0}`
                      : 'NEURON'}
                  </text>
                </g>
              )}

              {/* BIAS POWER PEARL */}
              {node.kind === 'bias' && (
                <g>
                  {isSelected && (
                    <rect
                      x={-w / 2 - 4}
                      y={-h / 2 - 4}
                      width={w + 8}
                      height={h + 8}
                      rx={22}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth={3.5}
                    />
                  )}
                  <rect
                    x={-w / 2}
                    y={-h / 2 + 3}
                    width={w}
                    height={h}
                    rx={20}
                    fill="rgba(15, 23, 42, 0.14)"
                  />
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={20}
                    fill="url(#biasOrbGrad)"
                    stroke="#1d4ed8"
                    strokeWidth={2.2}
                  />
                  <ellipse
                    cx={-10}
                    cy={-15}
                    rx={13}
                    ry={3.8}
                    fill="rgba(255,255,255,0.36)"
                    pointerEvents="none"
                  />
                  <text
                    x={0}
                    y={-3}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="900"
                    fill="#dbeafe"
                    pointerEvents="none"
                  >
                    BIAS
                  </text>
                  <text
                    x={0}
                    y={13}
                    textAnchor="middle"
                    fontSize="14"
                    fontWeight="900"
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fill="#ffffff"
                    pointerEvents="none"
                  >
                    {(node.biasValue ?? 1) > 0 ? `+${node.biasValue ?? 1}` : node.biasValue ?? 1}
                  </text>
                </g>
              )}

              {/* INPUT SENSOR OR OUTPUT ACTUATOR CAPSULE */}
              {(node.kind === 'input' || node.kind === 'output') && (
                <g>
                  {(isSelected || isHot) && (
                    <rect
                      x={-w / 2 - 3.5}
                      y={-h / 2 - 3.5}
                      width={w + 7}
                      height={h + 7}
                      rx={15}
                      fill="none"
                      stroke={
                        isSelected
                          ? '#f59e0b'
                          : node.kind === 'input'
                            ? '#16a34a'
                            : '#ea580c'
                      }
                      strokeWidth={3}
                      opacity={0.78}
                    />
                  )}
                  <rect
                    x={-w / 2}
                    y={-h / 2 + 3}
                    width={w}
                    height={h}
                    rx={13}
                    fill="rgba(15, 23, 42, 0.12)"
                  />
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={13}
                    fill={node.kind === 'input' ? 'url(#sensorCapGrad)' : 'url(#actuatorCapGrad)'}
                    stroke={node.kind === 'input' ? '#15803d' : '#c2410c'}
                    strokeWidth={2.2}
                  />
                  <text
                    x={node.kind === 'input' ? -6 : 6}
                    y={-3}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="800"
                    fill="#1e293b"
                    pointerEvents="none"
                  >
                    {node.icon ? `${node.icon} ` : ''}
                    {node.label}
                  </text>
                  <text
                    x={node.kind === 'input' ? -6 : 6}
                    y={14}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fill={isHot ? (node.kind === 'input' ? '#15803d' : '#c2410c') : '#64748b'}
                    pointerEvents="none"
                  >
                    {node.kind === 'input'
                      ? `Signal: ${liveVal ?? 0}`
                      : trace
                        ? `Σ${trace.outputSums[node.key ?? ''] ?? 0} · ${isHot ? 'ON' : 'off'}`
                        : 'Actuator'}
                  </text>
                </g>
              )}

              {/* EARNED ABSTRACTION CHIP (Golden Cartridge!) */}
              {isChip && (
                <g>
                  {(isSelected || isHot) && (
                    <rect
                      x={-w / 2 - 4}
                      y={-h / 2 - 4}
                      width={w + 8}
                      height={h + 8}
                      rx={16}
                      fill="none"
                      stroke={isSelected ? '#f59e0b' : '#22c55e'}
                      strokeWidth={3.5}
                    />
                  )}
                  <rect
                    x={-w / 2}
                    y={-h / 2 + 3}
                    width={w}
                    height={h}
                    rx={13}
                    fill="rgba(15, 23, 42, 0.16)"
                  />
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={13}
                    fill="url(#chipGoldGrad)"
                    stroke="#78350f"
                    strokeWidth={2.4}
                  />
                  <rect
                    x={-w / 2 + 6}
                    y={-h / 2 + 6}
                    width={w - 12}
                    height={h - 12}
                    rx={8}
                    fill="rgba(255, 251, 235, 0.88)"
                    pointerEvents="none"
                  />
                  <text
                    x={0}
                    y={-5}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="900"
                    fill="#92400e"
                    pointerEvents="none"
                  >
                    {node.kind === 'latch'
                      ? '🔐 LATCH'
                      : node.kind === 'pacemaker'
                        ? '💓 PACE'
                        : node.kind === 'inch_motor'
                          ? '🐛 MOTOR'
                          : '🐜 WALK'}
                  </text>
                  <text
                    x={0}
                    y={13}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fill={isHot ? '#15803d' : '#78350f'}
                    pointerEvents="none"
                  >
                    {node.kind === 'latch' ? (isHot ? 'MEM: 1' : 'MEM: 0') : isHot ? 'ACTIVE' : 'IDLE'}
                  </text>
                </g>
              )}

              {/* ==================== PORTS ==================== */}
              {ports.map((port) => {
                const isPendingSelf =
                  pendingPort?.nodeId === node.id && pendingPort.port === port.name;
                const isValidTarget =
                  activeSourceForHighlight !== null &&
                  isCompatibleTarget(activeSourceForHighlight, node, port);

                const portFill =
                  port.color ?? (port.direction === 'out' ? '#0284c7' : '#16a34a');

                return (
                  <g
                    key={`${port.direction}-${port.name}`}
                    transform={`translate(${port.dx}, ${port.dy})`}
                    style={{ cursor: 'crosshair' }}
                    role="button"
                    aria-label={`${node.label ?? node.kind} ${port.direction} ${port.name} port`}
                    onPointerDown={(e) => handlePortPointerDown(e, node, port)}
                    onClick={(e) => e.stopPropagation()}
                    data-testid={`port-${node.id}-${port.direction}-${port.name}`}
                  >
                    {/* Generous 38px diameter mobile touch hit circle */}
                    <circle r={19} fill="transparent" />

                    {(isValidTarget || isPendingSelf) && (
                      <circle
                        r={13}
                        fill="rgba(245, 158, 11, 0.28)"
                        stroke="#f59e0b"
                        strokeWidth={2.5}
                        className="port-pulse-ring"
                      />
                    )}

                    <circle
                      r={7.5}
                      fill={isPendingSelf ? '#f59e0b' : portFill}
                      stroke="#ffffff"
                      strokeWidth={2.4}
                    />
                    <circle r={7.5} fill="none" stroke="#1e293b" strokeWidth={1.3} />

                    {port.label && (
                      <text
                        x={port.direction === 'in' ? 12 : -12}
                        y={3.5}
                        textAnchor={port.direction === 'in' ? 'start' : 'end'}
                        fontSize="8.5"
                        fontWeight="900"
                        fill="#78350f"
                        pointerEvents="none"
                      >
                        {port.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* ==================== INLINE TOUCH INSPECTOR PILL ==================== */}
      {selectedWire && (
        <div
          className="inspector-pill"
          onClick={(e) => e.stopPropagation()}
          data-testid="wire-inspector"
        >
          <span className="inspector-label">Weight:</span>
          {level.allowedWeights.map((wt: DiscreteWeight) => (
            <button
              key={wt}
              type="button"
              className={`pill-btn ${wt > 0 ? 'pos' : 'neg'} ${selectedWire.weight === wt ? 'active' : ''}`}
              onClick={() => onUpdateWire(selectedWire.id, { weight: wt })}
              data-testid={`weight-btn-${wt}`}
            >
              {wt > 0 ? `+${wt}` : wt}
            </button>
          ))}

          {level.allowDecay && (
            <>
              <span className="inspector-label" style={{ marginLeft: 4 }}>
                Decay:
              </span>
              {([0, 1, 2, 3] as DecayTicks[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`pill-btn decay ${(selectedWire.decayTicks ?? 0) === d ? 'active' : ''}`}
                  onClick={() => onUpdateWire(selectedWire.id, { decayTicks: d })}
                  data-testid={`decay-btn-${d}`}
                >
                  {d === 0 ? 'Off' : `${d}t`}
                </button>
              ))}
            </>
          )}

          <button
            type="button"
            className="pill-btn danger"
            onClick={() => onDeleteWire(selectedWire.id)}
            data-testid="delete-wire-btn"
            aria-label="Delete wire"
          >
            🗑 Delete
          </button>
        </div>
      )}

      {selectedNode && !selectedNode.fixed && (
        <div
          className="inspector-pill"
          onClick={(e) => e.stopPropagation()}
          data-testid="node-inspector"
        >
          {selectedNode.kind === 'neuron' && (
            <>
              <span className="inspector-label">Threshold:</span>
              {[1, 2, 3, 4].map((th) => (
                <button
                  key={th}
                  type="button"
                  className={`pill-btn ${(selectedNode.threshold ?? 2) === th ? 'active' : ''}`}
                  onClick={() => onUpdateNode(selectedNode.id, { threshold: th })}
                  data-testid={`threshold-btn-${th}`}
                >
                  ≥{th}
                </button>
              ))}
            </>
          )}

          {selectedNode.kind === 'bias' && (
            <>
              <span className="inspector-label">Bias:</span>
              {[1, 2].map((bv) => (
                <button
                  key={bv}
                  type="button"
                  className={`pill-btn pos ${(selectedNode.biasValue ?? 1) === bv ? 'active' : ''}`}
                  onClick={() => onUpdateNode(selectedNode.id, { biasValue: bv })}
                  data-testid={`bias-btn-${bv}`}
                >
                  +{bv}
                </button>
              ))}
            </>
          )}

          {(selectedNode.kind === 'latch' ||
            selectedNode.kind === 'pacemaker' ||
            selectedNode.kind === 'inch_motor' ||
            selectedNode.kind === 'ant_walk') && (
            <button
              type="button"
              className="pill-btn chip"
              onClick={() => onPeekChip(selectedNode.kind as AbstractionChipKind)}
              data-testid="peek-chip-btn"
            >
              👁 Peek Inside
            </button>
          )}

          <button
            type="button"
            className="pill-btn danger"
            onClick={() => onDeleteNode(selectedNode.id)}
            data-testid="delete-node-btn"
            aria-label="Delete block"
          >
            🗑 Delete
          </button>
        </div>
      )}
    </div>
  );
};
