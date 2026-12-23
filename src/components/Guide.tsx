import { portKey } from '../engine/brain';
import { Hint } from '../game/hints';
import { Socket, boardLayout, wireCurve } from './boardLayout';
import { Icon } from './Controls';
import { Sparks } from './Sparks';

type Layout = ReturnType<typeof boardLayout>;

function caption(hint: Hint) {
  switch (hint.action) {
    case 'join': return hint.tip;
    case 'adjust':
      return <>Tap, then {hint.signed ? 'pick' : 'slide to'} <Sparks value={hint.value} signed={hint.signed} slots={!hint.signed}/></>;
    case 'remove': return hint.part.kind === 'node' ? 'Remove this spare neuron.' : 'Remove this wire.';
    case 'add': return 'Tap + to add a neuron.';
    case 'run': return 'Ready to play!';
  }
}

export function HintBubble({ hint, dismiss }: {
  hint: Hint; dismiss: () => void;
}) {
  return (
    <button className="outcome hint" onClick={dismiss}>
      {caption(hint)} <Icon name="close"/>
    </button>
  );
}

export function Guide({ hint, layout, source }: { hint: Hint; layout: Layout; source?: Socket }) {
  if (hint.action === 'join') {
    const { link } = hint;
    const a = layout.sockets.get(portKey(link.fromNode, link.fromPort));
    const b = layout.sockets.get(portKey(link.toNode, link.toPort));
    if (!a || !b) return null;
    if (source) {
      const end = source === a ? b : source === b ? a : undefined;
      return end && <span aria-hidden="true" className="tap-guide" style={{ left: end.x, top: end.y }}>
        <Icon name="hand"/>
      </span>;
    }
    const line = wireCurve(a, b, a.node.id === b.node.id, layout.height);
    return (
      <div aria-hidden="true" className="demonstration">
        <svg width="100%" height="100%"><path d={line.path}/></svg>
        <div className="tracing" style={{ offsetPath: `path('${line.path}')` }}><Icon name="hand"/></div>
      </div>
    );
  }
  if (hint.action === 'adjust' || hint.action === 'remove') {
    const { part } = hint;
    const point = part.kind === 'node' ? layout.pieces.find(p => p.node.id === part.id)
      : layout.curves.get(part.id);
    if (!point) return null;
    return (
      <span aria-hidden="true" className="tap-guide" style={{ left: point.x, top: point.y }}>
        <Icon name="hand"/>
      </span>
    );
  }
  return null;
}
