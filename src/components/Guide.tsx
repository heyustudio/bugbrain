import { portKey } from '../engine/brain';
import { Hint } from '../game/hints';
import { CanopyLevelSpec } from '../game/types';
import { Icon } from './Controls';
import { Sparks } from './Sparks';
import { boardLayout, wireCurve } from './boardLayout';

type Layout = ReturnType<typeof boardLayout>;

function caption(hint: Hint, level: CanopyLevelSpec) {
  switch (hint.action) {
    case 'join':
      if (hint.link.fromNode === hint.link.toNode) return 'Loop back to remember.';
      return level.hint;
    case 'adjust':
      return <>Tap, then slide to <Sparks value={hint.value} signed={hint.signed}/></>;
    case 'cut': return 'Tap the wire to remove it.';
    case 'add': return hint.tool === 'bias' ? 'Drag in an Always block.' : 'Drag in a neuron.';
    case 'run': return 'Ready to play!';
  }
}

export function HintBubble({ hint, level, dismiss }: {
  hint: Hint; level: CanopyLevelSpec; dismiss: () => void;
}) {
  return (
    <button className="outcome hint" onClick={dismiss}>
      {caption(hint, level)} <Icon name="close"/>
    </button>
  );
}

export function Guide({ hint, layout }: { hint: Hint; layout: Layout }) {
  if (hint.action === 'join') {
    const { link } = hint;
    const a = layout.sockets.get(portKey(link.fromNode, link.fromPort));
    const b = layout.sockets.get(portKey(link.toNode, link.toPort));
    if (!a || !b) return null;
    const line = wireCurve(a, b, a.node.id === b.node.id, layout.height);
    return (
      <div aria-hidden="true" className="demonstration">
        <svg width="100%" height="100%"><path d={line.path}/></svg>
        <div className="tracing" style={{ offsetPath: `path('${line.path}')` }}><Icon name="hand"/></div>
      </div>
    );
  }
  if (hint.action === 'adjust' || hint.action === 'cut') {
    const part = hint.action === 'adjust' ? hint.part : { kind: 'wire', id: hint.link.id };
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
