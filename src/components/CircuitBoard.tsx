import { CSSProperties, ReactNode } from 'react';
import { portKey } from '../engine/brain';
import { BrainGraph, PaletteBlockKind } from '../engine/types';
import { Hint } from '../game/hints';
import { CanopyLevelSpec, CanopyWorldState } from '../game/types';
import { BoardTools, pieceName } from './BoardTools';
import { Piece, Socket, wireCurve } from './boardLayout';
import { Icon, Round } from './Controls';
import { Symbol } from './Symbols';
import { ControlHand, Guide, HintBubble } from './Guide';
import { SparkMarks, Sparks } from './Sparks';
import { useBoard } from './useBoard';
import '../styles/board.css';

interface BoardProps {
  brain: BrainGraph;
  level: CanopyLevelSpec;
  world: CanopyWorldState;
  signals: CanopyWorldState;
  onEdit: (brain: BrainGraph) => void;
  onPreview: (brain?: BrainGraph) => void;
  onPause: () => void;
  playing: boolean;
  hint: boolean;
  dismissHint: () => void;
  cue: Hint;
  banner?: ReactNode;
  onToggle: () => void;
  onReset: () => void;
  expanded: boolean;
  onExpand: () => void;
  undo?: () => void;
  resetBoard?: () => void;
}

type Board = ReturnType<typeof useBoard>;

function Wires({ editor, level, world, guided }: {
  editor: Board; level: CanopyLevelSpec; world: CanopyWorldState; guided?: string;
}) {
  const { source, cursor, target, rewiring, rewireTarget, selected, graph, layout, handlers } = editor;
  const { sockets, stud } = layout;
  const draggedIds = rewiring ? new Set(rewiring.wires.map(w => w.id)) : undefined;
  const hitAreas: ReactNode[] = [];
  const badges: ReactNode[] = [];
  const paths = graph.wires.map(link => {
    if (draggedIds?.has(link.id)) return null;
    const a = sockets.get(portKey(link.fromNode, link.fromPort));
    const b = sockets.get(portKey(link.toNode, link.toPort));
    if (!a || !b) return null;
    const loop = link.fromNode === link.toNode;
    const curve = layout.curves.get(link.id)!;
    const lit = world.trace?.wireTraces[link.id]?.active;
    const picked = selected?.id === link.id;
    const badge = link.weight !== 1 || (level.showWeightBadges && !loop) || link.id === guided;
    const controls = handlers({ kind: 'wire', id: link.id });
    const classes = `link ${link.weight < 0 ? 'negative' : ''} ${Math.abs(link.weight) === 2 ? 'strong' : ''}
      ${lit ? 'live' : ''} ${picked || guided === link.id ? 'chosen' : ''}`;

    // Keep the generous touch margins behind all visible cords. Otherwise a
    // nearby wire can steal a tap even when the finger is right on the line.
    hitAreas.push(<path key={link.id} d={curve.path} className="hit" aria-hidden="true" {...controls}/>);
    if (badge) {
      const r = Math.max(11, Math.min(21, stud * .87));
      badges.push(
        <g key={link.id} className={classes} {...controls} aria-hidden="true" data-badge={link.id}
          transform={`translate(${curve.x} ${curve.y}) scale(${r / 19})`}>
          <rect x="-26" y="-17" width="52" height="34" rx="17"/>
          <SparkMarks value={link.weight} signed/>
        </g>,
      );
    }
    return (
      <g key={link.id} data-testid={`wire-${link.id}`} role="button" tabIndex={0}
        aria-label={`${pieceName(a.node)} to ${pieceName(b.node)}, weight ${link.weight}`}
        className={classes} {...controls} onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            controls.onClick({ detail: 0 });
          } else controls.onKeyDown(e);
        }}>
        <path d={curve.path} className="outline"/>
        <path d={curve.path} className="cord"/>
        <path d={curve.path} className="glint"/>
        {lit && <path d={curve.path} className="pulse"/>}
      </g>
    );
  });

  const bundle = rewiring && cursor ? rewiring.wires.map(link => {
    const a = sockets.get(portKey(link.fromNode, link.fromPort));
    if (!a) return null;
    const end = rewireTarget ?? cursor;
    const loop = !!rewireTarget && a.node.id === rewireTarget.node.id;
    const curve = wireCurve(a, end, loop, rewireTarget && layout.height);
    const classes = `link dragging ${link.weight < 0 ? 'negative' : ''} ${Math.abs(link.weight) === 2 ? 'strong' : ''}`;
    return (
      <g key={`drag-${link.id}`} className={classes} aria-hidden="true">
        <path d={curve.path} className="outline"/>
        <path d={curve.path} className="cord"/>
        <path d={curve.path} className="glint"/>
      </g>
    );
  }) : null;

  return (
    <svg className="wiring" width="100%" height="100%" data-testid="circuit-board-svg">
      {hitAreas}
      {paths}
      {badges}
      {bundle}
      {source && cursor && <path className="draw" d={(source.direction === 'out'
        ? wireCurve(source, target ?? cursor, source.node === target?.node, target && layout.height)
        : wireCurve(target ?? cursor, source, source.node === target?.node, target && layout.height)).path}/>}
    </svg>
  );
}

function Tile({ piece, editor, world }: {
  piece: Piece; editor: Board; world: CanopyWorldState;
}) {
  const { source, target, rewiring, rewireTarget, selected, handlers } = editor;
  const { node, x, y, width, height } = piece;
  const value = world.trace?.nodeValues[node.id] ?? (node.key ? world.sensors[node.key] : node.biasValue);
  const lit = !!value && !!world.trace;
  const chosen = selected?.id === node.id;
  const style = { left: x, top: y, width, height, '--unit': height + 'px' } as CSSProperties;
  const label = pieceName(node);
  const studProps = (p: Socket) => ({
    className: `stud ${p.direction} ${source?.id === p.id || rewiring?.fromPortId === p.id ? 'picked' : ''}
      ${target?.id === p.id || rewireTarget?.id === p.id ? 'snap' : ''}
      ${(source && p.direction !== source.direction) || (rewiring && p.direction === 'in' && p.id !== rewiring.fromPortId) ? 'ready' : ''}`,
    'data-testid': `port-${node.id}-${p.direction}-${p.name}`,
  });
  if (node.fixed) {
    const port = piece.sockets[0];
    const input = node.kind === 'input' || node.kind === 'bias';
    return (
      <button style={style} data-testid={`node-${node.id}`}
        className={`tile ${input ? 'input' : node.kind} ${lit ? 'lit' : ''}`} {...handlers({ kind: 'socket', port })} title={label}
        aria-label={label + (node.kind === 'input' ? ' sensor' : node.kind === 'bias' ? ' input' : ' action')} aria-pressed={source?.id === port.id}>
        <Symbol kind={node.key ?? node.kind}/>
        <span {...studProps(port)}>{input && !!value && <Sparks value={value}/>}</span>
      </button>
    );
  }
  const threshold = node.threshold ?? 1;
  const incoming = world.trace?.portSums[portKey(node.id, 'in')] ?? 0;
  const filled = world.trace ? Math.max(0, Math.min(threshold, incoming)) : 0;
  return (
    <div style={style} className={`block ${node.kind} ${lit ? 'lit' : ''} ${chosen ? 'chosen' : ''}`}>
      <button className="core" aria-label={label} {...handlers({ kind: 'node', id: node.id })} data-testid={`node-${node.id}`}>
        <Sparks value={threshold} slots filled={filled}/>
      </button>
      {piece.sockets.map(port => (
        <button key={port.id} {...studProps(port)} {...handlers({ kind: 'socket', port })}
          style={{ top: height / 2 + port.y - y }} aria-pressed={source?.id === port.id}
          aria-label={`${label} ${port.name}`}>
          {port.direction === 'out' && lit && <Sparks value={1}/>}
        </button>
      ))}
    </div>
  );
}

export function CircuitBoard({ brain, level, world, signals, onEdit, onPreview, onPause, onToggle, playing, onReset,
  expanded, onExpand, undo, resetBoard, hint, dismissHint, cue, banner }: BoardProps) {
  const editor = useBoard(brain, onEdit, onPreview, world.tick, level);
  const { layout, board, selected, clear, handlers } = editor;
  const tutorial = level.tutorial === 'wire' ||
    (level.tutorial === 'weight' && (cue.action === 'adjust' || cue.action === 'join' && cue.link.weight < 0)) ||
    level.tutorial === 'threshold' ||
    (level.tutorial === 'loop' && cue.action === 'join' && cue.link.fromNode === cue.link.toNode);
  const guiding = hint || (!world.tick && tutorial);
  const idle = !editor.cursor && !editor.rewiring && !selected && !editor.moving;
  const adjustTarget = selected && guiding && cue.action === 'adjust' && cue.part.id === selected.id ? cue.value : undefined;
  const removeTarget = !!(selected && hint && cue.action === 'remove' && cue.part.id === selected.id);
  const loopTarget = !!(selected && guiding && cue.action === 'join' && cue.link.fromNode === selected.id && cue.link.toNode === selected.id);
  const toolGuided = adjustTarget !== undefined || removeTarget || loopTarget;
  const showHand = !editor.cursor && !editor.rewiring && (!editor.source || cue.action === 'join') && !toolGuided && !editor.moving
    && guiding;
  const tip = world.status === 'failed' && cue.action === 'join' ? { ...cue, tip: level.hint } : cue;
  const guideWire = (cue.action === 'adjust' || cue.action === 'remove') && cue.part.kind === 'wire'
    ? cue.part.id : undefined;
  const failed = world.status === 'failed';
  const running = world.status === 'running';
  const palette: PaletteBlockKind[] = level.palette;
  const go = failed ? 'Reset' : playing ? 'Pause' : running ? 'Resume' : 'Play';
  const showRunHand = idle && (hint || level.tutorial === 'wire' || level.tutorial === 'threshold') && cue.action === 'run' && !world.tick;

  return (
    <div className="board-controls" {...editor.events}>
      <div className="frame" onPointerDownCapture={onPause} onKeyDownCapture={onPause} data-testid="circuit-board-wrap">
        <div ref={board} className={`surface ${layout.large ? 'roomy' : ''}`}
          style={{ '--stud': layout.stud + 'px' } as CSSProperties}
          onPointerDown={e => { if (e.target === board.current) clear(); }}>
          <Wires editor={editor} level={level} world={signals} guided={showHand ? guideWire : undefined}/>
          {layout.pieces.map(piece =>
            <Tile key={piece.node.id} piece={piece} editor={editor} world={signals}/>
          )}
          {showHand && <Guide hint={cue} layout={layout} source={editor.source}/>}
        </div>
        {hint ? <HintBubble hint={tip} dismiss={dismissHint}/> : banner}
        <Round className="expand-btn" icon={expanded ? 'collapse' : 'expand'}
          label={expanded ? 'Shrink board' : 'Expand board'}
          data-testid="expand-board-btn" aria-pressed={expanded}
          onClick={() => { clear(); onExpand(); }}/>
      </div>
      {selected &&
        <BoardTools key={selected.id} brain={brain} part={selected} level={level} onEdit={onEdit} onPause={onPause}
          target={adjustTarget}
          removeTarget={removeTarget}
          loopTarget={loopTarget}
          commit={editor.commit} preview={editor.setPreview} onDone={clear}/>}
      <div className="edit-actions" onPointerDownCapture={onPause}>
        {palette.map(tool => (
          <button key={tool} className={`supply ${tool}`} {...handlers({ kind: 'tray', tool })}
            aria-label={`Add ${tool}`} data-testid={`add-tool-${tool}`}>
            <span className="core"><Sparks value={1} slots/></span>
            <Icon name="add"/>
            {idle && guiding && cue.action === 'add' && cue.tool === tool && <ControlHand/>}
          </button>
        ))}
      </div>
      <Round className="go"
        data-testid="play-pause-btn" label={go} tone={failed || playing ? 'gold' : 'green'}
        icon={failed ? 'restart' : playing ? 'pause' : 'play'} onClick={() => { clear(); onToggle(); }}>
        {showRunHand && <ControlHand/>}
      </Round>
      <div className="run-actions">
        {running ? (
          <Round icon="restart" label="Reset" data-testid="reset-btn" onClick={onReset}/>
        ) : <>
          {undo && <Round icon="undo" label="Undo" data-testid="undo-btn" onClick={undo}/>}
          {resetBoard && <Round icon="bin" label="Reset board" data-testid="reset-board-btn" onClick={() => { clear(); resetBoard(); }}/>}
        </>}
      </div>
    </div>
  );
}
