import { CSSProperties, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import { BrainGraph, BrainNode } from '../engine/types';
import { discard, Part, settings, tune, wire } from '../game/circuits';
import { CanopyLevelSpec } from '../game/types';
import { Round } from './Controls';
import { LatchInfo } from './Modals';
import { Sparks } from './Sparks';

export function pieceName(node: BrainNode) {
  if (node.kind === 'neuron') return 'Neuron ' + (node.threshold ?? 2);
  if (node.kind === 'bias') return 'Constant ' + (node.biasValue ?? 1);
  if (node.kind === 'latch') return 'Latch';
  return node.label ?? node.kind;
}

interface Props {
  level: CanopyLevelSpec;
  brain: BrainGraph;
  part: Part;
  commit: (next: BrainGraph, sound?: 'remove' | 'connect') => void;
  preview: (graph?: BrainGraph) => void;
  onEdit: (graph: BrainGraph) => void;
  target?: number;
}

export function BoardTools({ level, brain, part, commit, preview, onEdit, target }: Props) {
  const [peek, setPeek] = useState(false);
  const [position, setPosition] = useState<number>();
  const sliding = useRef(false);
  const node = part.kind === 'node' && brain.nodes.find(n => n.id === part.id);
  const scale = settings(level, brain, part);
  const choices = scale?.values ?? [];
  const index = position ?? (scale ? choices.indexOf(scale.value) : 0);
  const canLoop = node && node.kind === 'neuron' && level.index >= 5 &&
    !brain.wires.some(w => w.fromNode === node.id && w.toNode === node.id);

  function finish(i?: number) {
    sliding.current = false;
    setPosition(undefined);
    preview(undefined);
    if (scale && i !== undefined && choices[i] !== scale.value) onEdit(tune(brain, part, choices[i]));
  }

  return (
    <div className="meter" role="group" aria-label="Edit circuit" data-testid={`${part.kind}-inspector`}>
      {scale && choices.length > 1 && (
        <div className={`dial ${scale.property}`} style={{
          '--mark': (100 * index / (choices.length - 1)) + '%',
        } as CSSProperties}>
          <div className="rail">
            {choices.map((value, i) =>
              <span key={value} className={`notch ${index === i ? 'active' : ''} ${target === value ? 'goal' : ''}`}
                style={{ left: (100 * i / (choices.length - 1)) + '%' }}>
                <Sparks value={value} signed={scale.property !== 'threshold'}/>
              </span>
            )}
            <span className="thumb"/>
          </div>
          <input type="range" min={0} max={choices.length - 1} step={1} value={index}
            data-testid={`${scale.property}-slider`} aria-label={scale.property}
            aria-valuetext={choices[index] + (Math.abs(choices[index]) === 1 ? ' spark' : ' sparks')}
            onKeyDown={e => { if (e.key !== 'Escape' && !e.metaKey && !e.ctrlKey) e.stopPropagation(); }}
            onPointerDown={e => {
              if (e.isPrimary && e.button === 0) {
                e.currentTarget.setPointerCapture(e.pointerId);
                sliding.current = true;
              }
            }}
            onChange={e => {
              const i = e.currentTarget.valueAsNumber;
              sfx.tune(i);
              if (sliding.current) {
                setPosition(i);
                preview(tune(brain, part, choices[i]));
              } else finish(i);
            }}
            onPointerUp={e => { if (sliding.current && e.isPrimary) finish(e.currentTarget.valueAsNumber); }}
            onPointerCancel={() => finish()}/>
        </div>
      )}
      {node && node.kind === 'latch' && <Round label="How the latch works" data-testid="peek-chip-btn"
        icon="help" onClick={() => setPeek(true)}/>}
      {canLoop && node && <Round icon="loop" tone="green" label="Loop back"
        onClick={() => commit({ ...brain, wires: [...brain.wires, wire(node.id, node.id)] }, 'connect')}/>}
      <Round label={part.kind === 'wire' ? 'Remove wire' : 'Remove block'} icon="bin"
        data-testid={`delete-${part.kind}-btn`} onClick={() => commit(discard(brain, part), 'remove')}/>
      {peek && <LatchInfo onClose={() => setPeek(false)}/>}
    </div>
  );
}
