import React, { useMemo, useRef, useState } from 'react';
import {
  BrainGraph,
  BrainNode,
  BrainWire,
  NeuronMode,
  PortKind,
  SignalValue,
  SingleStepTrace,
  canConnectPorts,
  isVec3,
  toScalar,
} from '../engine/types';
import { LevelSpec } from '../levels/types';

export interface PortSpec {
  name: string;
  direction: 'in' | 'out';
  kind: PortKind;
  dx: number;
  dy: number;
  label?: string;
  color?: string;
}

export function getNodeSize(kind: BrainNode['kind']): { w: number; h: number } {
  switch (kind) {
    case 'input':
    case 'output':
      return { w: 124, h: 52 };
    case 'bias':
      return { w: 74, h: 42 };
    case 'neuron':
      return { w: 74, h: 56 };
    case 'split':
    case 'merge':
      return { w: 66, h: 82 };
    case 'antenna':
      return { w: 112, h: 98 };
  }
}

export function getNodePorts(node: BrainNode): PortSpec[] {
  const { w } = getNodeSize(node.kind);
  const hw = w / 2;
  switch (node.kind) {
    case 'input':
      return [{ name: 'out', direction: 'out', kind: node.signalKind ?? 'scalar', dx: hw, dy: 0 }];
    case 'output':
      return [{ name: 'in', direction: 'in', kind: node.signalKind ?? 'scalar', dx: -hw, dy: 0 }];
    case 'bias':
      return [{ name: 'out', direction: 'out', kind: 'scalar', dx: hw, dy: 0 }];
    case 'neuron':
      return [
        { name: 'in', direction: 'in', kind: 'scalar', dx: -hw, dy: 0 },
        { name: 'out', direction: 'out', kind: 'scalar', dx: hw, dy: 0 },
      ];
    case 'split':
      return [
        { name: 'in', direction: 'in', kind: 'bundle', dx: -hw, dy: 0 },
        { name: 'c0', direction: 'out', kind: 'scalar', dx: hw, dy: -23, label: 'R', color: '#d9483b' },
        { name: 'c1', direction: 'out', kind: 'scalar', dx: hw, dy: 0, label: 'G', color: '#2f8f4e' },
        { name: 'c2', direction: 'out', kind: 'scalar', dx: hw, dy: 23, label: 'B', color: '#2474db' },
      ];
    case 'merge':
      return [
        { name: 'c0', direction: 'in', kind: 'scalar', dx: -hw, dy: -23, label: 'R', color: '#d9483b' },
        { name: 'c1', direction: 'in', kind: 'scalar', dx: -hw, dy: 0, label: 'G', color: '#2f8f4e' },
        { name: 'c2', direction: 'in', kind: 'scalar', dx: -hw, dy: 23, label: 'B', color: '#2474db' },
        { name: 'out', direction: 'out', kind: 'bundle', dx: hw, dy: 0 },
      ];
    case 'antenna':
      return [
        { name: 'search', direction: 'in', kind: 'bundle', dx: -hw, dy: -27, label: '🔍 Q' },
        { name: 'tag', direction: 'in', kind: 'bundle', dx: -hw, dy: 0, label: '🏷 K' },
        { name: 'carry', direction: 'in', kind: 'bundle', dx: -hw, dy: 27, label: '📦 V' },
        { name: 'out', direction: 'out', kind: 'bundle', dx: hw, dy: 0 },
      ];
  }
}

export function getPortAbsPos(node: BrainNode, direction: 'in' | 'out', portName: string): { x: number; y: number } {
  const ports = getNodePorts(node);
  const found = ports.find((p) => p.direction === direction && p.name === portName) ?? ports[0];
  return { x: node.x + (found?.dx ?? 0), y: node.y + (found?.dy ?? 0) };
}

function makeWirePath(x1: number, y1: number, x2: number, y2: number, selfLoop: boolean): { d: string; midX: number; midY: number } {
  if (selfLoop) {
    const topY = y1 - 64;
    return {
      d: `M ${x1} ${y1} C ${x1 + 48} ${topY}, ${x2 - 48} ${topY}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: topY + 14,
    };
  }
  const dx = Math.max(42, Math.abs(x2 - x1) * 0.45);
  const c1x = x1 + dx;
  const c2x = x2 - dx;
  // Cubic Bezier midpoint at t=0.5
  const midX = 0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2;
  const midY = 0.5 * y1 + 0.5 * y2;
  return {
    d: `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`,
    midX,
    midY,
  };
}

interface CircuitBoardProps {
  level: LevelSpec;
  brain: BrainGraph;
  trace?: SingleStepTrace;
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
  onAutoTuneAll?: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

const BOARD_W = 800;
const BOARD_H = 340;

export const CircuitBoard: React.FC<CircuitBoardProps> = ({
  level,
  brain,
  trace,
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
  onAutoTuneAll,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Tap-to-connect pending port (supports starting from either out or in!)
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

  // Active pointer drag stored in refs for zero-latency sync tap handling,
  // mirrored into state for rendering live drag-wire preview.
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
    candPort: PortSpec,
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
    port: PortSpec,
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
      // synthetic events may not have active pointer capture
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
      const nx = Math.max(88, Math.min(BOARD_W - 88, Math.round((pt.x + dn.offsetX) / 6) * 6));
      const ny = Math.max(38, Math.min(BOARD_H - 42, Math.round((pt.y + dn.offsetY) / 6) * 6));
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
        // Magnetic snap to closest compatible port within 34 SVG units
        let bestTarget: { nodeId: string; port: string; direction: 'in' | 'out'; dist: number } | null = null;
        for (const n of brain.nodes) {
          for (const p of getNodePorts(n)) {
            if (!isCompatibleTarget(dw, n, p)) continue;
            const pos = getPortAbsPos(n, p.direction, p.name);
            const d = Math.hypot(pos.x - dw.curX, pos.y - dw.curY);
            if (d <= 34 && (!bestTarget || d < bestTarget.dist)) {
              bestTarget = { nodeId: n.id, port: p.name, direction: p.direction, dist: d };
            }
          }
        }
        if (bestTarget) {
          completeConnection(dw, bestTarget);
          updatePendingPort(null);
        }
      } else {
        // Clean tap -> activate tap-to-connect mode immediately!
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

  const placedCount = brain.nodes.filter((n) => !n.fixed).length;
  const overBudget =
    level.maxPlaceableNodes !== undefined && placedCount >= level.maxPlaceableNodes;

  const formatSig = (val: SignalValue | undefined): string => {
    if (val === undefined) return '';
    if (isVec3(val)) {
      return `[${val.map((v) => Math.round(v * 10) / 10).join(',')}]`;
    }
    return Math.abs(val) < 0.05 ? '0' : (Math.round(val * 10) / 10).toString();
  };

  return (
    <div className="board-svg-wrap" data-testid="circuit-board-wrap">
      {pendingPort && (
        <div className="wire-hint-banner" data-testid="wire-hint-banner">
          Tap a glowing {pendingPort.direction === 'out' ? 'input' : 'output'} port to wire (tap board to cancel)
        </div>
      )}

      {/* Corner undo/redo & budget HUD */}
      <div className="board-corner-stats">
        {level.allowAutoTune && onAutoTuneAll && brain.wires.length > 0 && (
          <button
            type="button"
            className="pill-btn train active"
            style={{ fontSize: 11, minHeight: 26, padding: '2px 8px' }}
            onClick={onAutoTuneAll}
            data-testid="autotune-all-btn"
          >
            ⚡ Auto-Tune All Wires
          </button>
        )}
        <button
          type="button"
          className="pill-btn"
          style={{ fontSize: 11, minHeight: 26, padding: '2px 7px' }}
          disabled={!canUndo}
          onClick={onUndo}
          aria-label="Undo"
          title="Undo"
        >
          ↶
        </button>
        <button
          type="button"
          className="pill-btn"
          style={{ fontSize: 11, minHeight: 26, padding: '2px 7px' }}
          disabled={!canRedo}
          onClick={onRedo}
          aria-label="Redo"
          title="Redo"
        >
          ↷
        </button>
        <span className={`mini-stat ${overBudget ? 'warn' : ''}`} data-testid="block-count-stat">
          Blocks: {placedCount}
          {level.maxPlaceableNodes !== undefined ? `/${level.maxPlaceableNodes}` : ` (Par ≤${level.par.maxBlocks})`}
        </span>
        <span className="mini-stat" data-testid="wire-count-stat">
          Wires: {brain.wires.length}
        </span>
      </div>

      <svg
        ref={svgRef}
        className="board-svg"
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
        {/* ==================== WIRES ==================== */}
        {brain.wires.map((w) => {
          const fromN = nodeMap.get(w.fromNode);
          const toN = nodeMap.get(w.toNode);
          if (!fromN || !toN) return null;
          const p1 = getPortAbsPos(fromN, 'out', w.fromPort);
          const p2 = getPortAbsPos(toN, 'in', w.toPort);
          const selfLoop = w.fromNode === w.toNode;
          const { d, midX, midY } = makeWirePath(p1.x, p1.y, p2.x, p2.y, selfLoop);
          const isSelected = w.id === selectedWireId;
          const wt = trace?.wireTraces[w.id];
          const liveScalar = wt ? Math.abs(toScalar(wt.value)) : 0;
          const isActive = wt
            ? isVec3(wt.value)
              ? wt.value.some((v) => Math.abs(v) > 0.05)
              : liveScalar > 0.05
            : false;

          const baseColor = w.trainable
            ? w.weight < -0.05
              ? '#b8326a'
              : '#7c34b5'
            : (w.decayTicks ?? 0) > 0
              ? '#d68516'
              : w.weight < 0
                ? '#d9483b'
                : '#2474db';

          const strokeW = Math.min(6, 2.2 + Math.abs(w.weight) * 1.15);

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
              {/* Generous invisible hit area for mobile taps */}
              <path d={d} fill="none" stroke="transparent" strokeWidth={22} />

              {/* Selection halo */}
              {isSelected && (
                <path d={d} fill="none" stroke="#e69d18" strokeWidth={strokeW + 6} strokeLinecap="round" opacity={0.55} />
              )}

              {w.kind === 'bundle' ? (
                /* 3-lane RGB Bundle Ribbon */
                <g>
                  <path d={d} fill="none" stroke="#2a201a" strokeWidth={9.5} strokeLinecap="round" />
                  <path d={d} fill="none" stroke="#d9483b" strokeWidth={6.5} strokeLinecap="round" />
                  <path d={d} fill="none" stroke="#2f8f4e" strokeWidth={4} strokeLinecap="round" />
                  <path d={d} fill="none" stroke="#2474db" strokeWidth={1.8} strokeLinecap="round" />
                </g>
              ) : (
                <path
                  d={d}
                  fill="none"
                  stroke={baseColor}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  strokeDasharray={w.trainable ? '7 4' : (w.decayTicks ?? 0) > 0 ? '9 3 2 3' : undefined}
                />
              )}

              {/* Animated flow overlay when carrying live signal */}
              {isActive && (
                <path
                  d={d}
                  fill="none"
                  stroke="#fff8dc"
                  strokeWidth={2}
                  strokeDasharray="4 10"
                  className="wire-flow-anim"
                  pointerEvents="none"
                />
              )}

              {/* Compact midpoint badge (weight / decay / trainable) */}
              {w.kind === 'scalar' && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x={-17}
                    y={-10}
                    width={34}
                    height={20}
                    rx={8}
                    fill={isSelected ? '#2a201a' : '#fdf9ef'}
                    stroke={baseColor}
                    strokeWidth={1.8}
                  />
                  <text
                    x={0}
                    y={3.5}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="900"
                    fill={isSelected ? '#fff5df' : baseColor}
                  >
                    {w.trainable
                      ? `⚡${w.weight >= 0 ? '+' : ''}${Number(w.weight.toFixed(1))}`
                      : (w.decayTicks ?? 0) > 0
                        ? `${w.weight > 0 ? '+' : ''}${w.weight}·D${w.decayTicks}`
                        : `${w.weight > 0 ? '+' : ''}${w.weight}`}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Live drag-wire preview */}
        {dragWirePreview && dragWirePreview.moved && (
          <path
            d={
              dragWirePreview.direction === 'out'
                ? makeWirePath(dragWirePreview.startX, dragWirePreview.startY, dragWirePreview.curX, dragWirePreview.curY, false).d
                : makeWirePath(dragWirePreview.curX, dragWirePreview.curY, dragWirePreview.startX, dragWirePreview.startY, false).d
            }
            fill="none"
            stroke="#e69d18"
            strokeWidth={3.5}
            strokeDasharray="6 4"
            strokeLinecap="round"
            pointerEvents="none"
          />
        )}

        {/* ==================== NODES ==================== */}
        {brain.nodes.map((node) => {
          const { w, h } = getNodeSize(node.kind);
          const isSelected = node.id === selectedNodeId;
          const liveVal = trace?.nodeValues[node.id];
          const isHot =
            liveVal !== undefined &&
            (isVec3(liveVal) ? liveVal.some((v) => Math.abs(v) >= 0.5) : Math.abs(liveVal) >= 0.5);

          const fillByKind: Record<BrainNode['kind'], string> = {
            input: '#edf5e4',
            output: '#fff0d6',
            bias: '#e8f1ff',
            neuron: node.mode === 'smooth' ? '#f5e8ff' : node.mode === 'linear' ? '#e6f5f2' : '#fdf9ef',
            split: '#f9f1e2',
            merge: '#f9f1e2',
            antenna: '#fff6da',
          };

          const borderByKind: Record<BrainNode['kind'], string> = {
            input: '#2f6f3e',
            output: '#b86814',
            bias: '#2474db',
            neuron: node.mode === 'smooth' ? '#7c34b5' : '#382a22',
            split: '#5b4031',
            merge: '#5b4031',
            antenna: '#c77e08',
          };

          const ports = getNodePorts(node);

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              style={{ cursor: node.fixed ? 'pointer' : 'grab' }}
              data-testid={`node-${node.id}`}
            >
              {/* Selection or live-activity glow */}
              {(isSelected || isHot) && (
                <rect
                  x={-w / 2 - 4}
                  y={-h / 2 - 4}
                  width={w + 8}
                  height={h + 8}
                  rx={node.kind === 'neuron' ? 24 : 14}
                  fill="none"
                  stroke={isSelected ? '#e69d18' : '#2f8f4e'}
                  strokeWidth={isSelected ? 3.5 : 2.5}
                  opacity={isSelected ? 0.95 : 0.65}
                />
              )}

              {/* Drop shadow */}
              <rect
                x={-w / 2 + 2}
                y={-h / 2 + 3}
                width={w}
                height={h}
                rx={node.kind === 'neuron' ? 22 : 11}
                fill="rgba(42, 32, 26, 0.16)"
              />

              {/* Main body */}
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                rx={node.kind === 'neuron' ? 22 : 11}
                fill={fillByKind[node.kind]}
                stroke={borderByKind[node.kind]}
                strokeWidth={2.4}
              />

              {/* Node inner labels */}
              {(node.kind === 'input' || node.kind === 'output') && (
                <g pointerEvents="none">
                  <text x={0} y={-5} textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#2a201a">
                    {node.icon ? `${node.icon} ` : ''}
                    {node.label}
                  </text>
                  <text x={0} y={13} textAnchor="middle" fontSize="10" fontWeight="800" fill="#6c5b4f">
                    {liveVal !== undefined
                      ? `Signal: ${formatSig(liveVal)}`
                      : node.signalKind === 'bundle'
                        ? '3-Ch Bundle'
                        : node.kind === 'input'
                          ? 'Sensor'
                          : 'Actuator'}
                  </text>
                </g>
              )}

              {node.kind === 'bias' && (
                <g pointerEvents="none">
                  <text x={0} y={-3} textAnchor="middle" fontSize="10" fontWeight="900" fill="#2474db">
                    BIAS
                  </text>
                  <text x={0} y={13} textAnchor="middle" fontSize="13" fontWeight="900" fill="#2a201a">
                    {(node.biasValue ?? 2) > 0 ? `+${node.biasValue ?? 2}` : node.biasValue ?? 2}
                  </text>
                </g>
              )}

              {node.kind === 'neuron' && (
                <g pointerEvents="none">
                  <text x={0} y={-9} textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#6c5b4f">
                    {node.mode === 'smooth' ? 'SMOOTH' : node.mode === 'linear' ? 'LINEAR' : 'STEP'}
                  </text>
                  <text x={0} y={7} textAnchor="middle" fontSize="12" fontWeight="900" fill="#2a201a">
                    {node.mode === 'smooth'
                      ? `~${Number((node.threshold ?? 0).toFixed(1))}`
                      : node.mode === 'linear'
                        ? 'Σ'
                        : `≥ ${node.threshold ?? 2}`}
                  </text>
                  {liveVal !== undefined && (
                    <text x={0} y={21} textAnchor="middle" fontSize="9.5" fontWeight="900" fill={isHot ? '#2f8f4e' : '#7b6a5d'}>
                      out {formatSig(liveVal)}
                    </text>
                  )}
                </g>
              )}

              {(node.kind === 'split' || node.kind === 'merge') && (
                <g pointerEvents="none">
                  <text
                    x={node.kind === 'split' ? -7 : 7}
                    y={4}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="900"
                    fill="#5b4031"
                  >
                    {node.kind === 'split' ? 'SPLIT' : 'MERGE'}
                  </text>
                </g>
              )}

              {node.kind === 'antenna' && (
                <g pointerEvents="none">
                  <text x={16} y={-32} textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#9c6100">
                    ANTENNA
                  </text>
                  <text x={20} y={5} textAnchor="middle" fontSize="17">
                    📡
                  </text>
                  {liveVal !== undefined && (
                    <text x={16} y={32} textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#2f6f3e">
                      out {formatSig(liveVal)}
                    </text>
                  )}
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
                  port.color ??
                  (port.kind === 'bundle'
                    ? '#e69d18'
                    : port.direction === 'out'
                      ? '#2474db'
                      : '#2f8f4e');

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
                    {/* Invisible generous 36px diameter touch target */}
                    <circle r={18} fill="transparent" />

                    {/* Pulsing ring when valid target during tap/drag wiring */}
                    {(isValidTarget || isPendingSelf) && (
                      <circle
                        r={12}
                        fill="rgba(230, 157, 24, 0.25)"
                        stroke="#e69d18"
                        strokeWidth={2.5}
                        className="port-target-ring"
                      />
                    )}

                    {/* Visible port circle */}
                    <circle
                      r={7}
                      fill={isPendingSelf ? '#e69d18' : portFill}
                      stroke="#2a201a"
                      strokeWidth={2}
                    />

                    {/* Inner port label (for Split/Merge/Antenna) */}
                    {port.label && (
                      <text
                        x={port.direction === 'in' ? 12 : -12}
                        y={3.5}
                        textAnchor={port.direction === 'in' ? 'start' : 'end'}
                        fontSize="9"
                        fontWeight="900"
                        fill="#382a22"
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
          <span className="inspector-label">Wire:</span>
          {selectedWire.kind === 'scalar' && !selectedWire.trainable && (
            <>
              {(level.allowNegativeWeights ? [-2, -1, 1, 2] : [1, 2]).map((wt) => (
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
            </>
          )}

          {selectedWire.kind === 'scalar' && level.allowDecay && (
            <>
              <span className="inspector-label" style={{ marginLeft: 4 }}>
                Decay:
              </span>
              {[0, 1, 2, 3].map((d) => (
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

          {selectedWire.kind === 'scalar' && level.allowAutoTune && (
            <button
              type="button"
              className={`pill-btn train ${selectedWire.trainable ? 'active' : ''}`}
              onClick={() =>
                onUpdateWire(selectedWire.id, {
                  trainable: !selectedWire.trainable,
                  weight: selectedWire.trainable ? 1 : selectedWire.weight,
                })
              }
              data-testid="wire-autotune-toggle"
            >
              ⚡ {selectedWire.trainable ? 'Auto-Tune ON' : 'Auto-Tune'}
            </button>
          )}

          <button
            type="button"
            className="pill-btn danger"
            onClick={() => onDeleteWire(selectedWire.id)}
            data-testid="delete-wire-btn"
          >
            🗑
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
              {level.neuronModes.length > 1 && (
                <>
                  <span className="inspector-label">Mode:</span>
                  {level.neuronModes.map((m: NeuronMode) => (
                    <button
                      key={m}
                      type="button"
                      className={`pill-btn ${selectedNode.mode === m ? 'active' : ''}`}
                      onClick={() =>
                        onUpdateNode(selectedNode.id, {
                          mode: m,
                          threshold: m === 'threshold' ? 2 : 0,
                        })
                      }
                      data-testid={`neuron-mode-${m}`}
                    >
                      {m === 'threshold' ? 'Step' : m === 'smooth' ? 'Smooth' : 'Linear'}
                    </button>
                  ))}
                </>
              )}

              {selectedNode.mode === 'threshold' && (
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

              {selectedNode.mode === 'smooth' && (
                <span className="inspector-label">
                  Smooth Neuron (auto-tuned during ⚡ Train)
                </span>
              )}
            </>
          )}

          {selectedNode.kind === 'bias' && (
            <>
              <span className="inspector-label">Bias Output:</span>
              {[-2, -1, 1, 2].map((bv) => (
                <button
                  key={bv}
                  type="button"
                  className={`pill-btn ${bv > 0 ? 'pos' : 'neg'} ${(selectedNode.biasValue ?? 2) === bv ? 'active' : ''}`}
                  onClick={() => onUpdateNode(selectedNode.id, { biasValue: bv })}
                  data-testid={`bias-btn-${bv}`}
                >
                  {bv > 0 ? `+${bv}` : bv}
                </button>
              ))}
            </>
          )}

          {selectedNode.kind === 'antenna' && (
            <span className="inspector-label">
              📡 🔍 Search (Q) matches 🏷 Tag (K) → pulls 📦 Carry (V)
            </span>
          )}

          {(selectedNode.kind === 'split' || selectedNode.kind === 'merge') && (
            <span className="inspector-label">
              {selectedNode.kind === 'split'
                ? 'Splits 3-lane Bundle into R, G, B wires'
                : 'Merges R, G, B wires into 3-lane Bundle'}
            </span>
          )}

          <button
            type="button"
            className="pill-btn danger"
            onClick={() => onDeleteNode(selectedNode.id)}
            data-testid="delete-node-btn"
          >
            🗑 Delete
          </button>
        </div>
      )}
    </div>
  );
};
