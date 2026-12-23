import { CSSProperties, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import { BrainGraph, BrainNode } from '../engine/types';
import { discard, Part, settings, tune, wire } from '../game/circuits';
import { CanopyLevelSpec } from '../game/types';
import { Round } from './Controls';
import { ControlHand, SliderHand } from './Guide';
import { Sparks } from './Sparks';

export function pieceName(node: BrainNode) {
  if (node.kind === 'neuron') return 'Neuron ' + (node.threshold ?? 1);
  if (node.kind === 'bias') return node.label ?? 'Always';
  return node.label ?? node.kind;
}

interface Props {
  level: CanopyLevelSpec;
  brain: BrainGraph;
  part: Part;
  commit: (next: BrainGraph, sound?: 'remove' | 'connect') => void;
  preview: (graph?: BrainGraph) => void;
  onEdit: (graph: BrainGraph) => void;
  onPause: () => void;
  onDone: () => void;
  target?: number;
  removeTarget?: boolean;
  loopTarget?: boolean;
}

export function BoardTools({ level, brain, part, commit, preview, onEdit, onPause, onDone, target, removeTarget, loopTarget }: Props) {
  const [position, setPosition] = useState<number>();
  const sliding = useRef(false);
  const node = part.kind === 'node' && brain.nodes.find(n => n.id === part.id);
  const scale = settings(level, brain, part);
  const choices = scale?.values ?? [];
  const index = position ?? (scale ? choices.indexOf(scale.value) : 0);
  const targetIndex = target !== undefined ? choices.indexOf(target) : -1;
  const canLoop = node && node.kind === 'neuron' && level.allowSelfLoop &&
    !brain.wires.some(w => w.fromNode === node.id && w.toNode === node.id);

  function finish(i?: number) {
    sliding.current = false;
    setPosition(undefined);
    preview(undefined);
    if (scale && i !== undefined && choices[i] !== scale.value) onEdit(tune(brain, part, choices[i]));
  }

  return (
    <div className="meter" role="group" aria-label="Edit circuit" data-testid={`${part.kind}-inspector`}
      onPointerDownCapture={onPause} onKeyDownCapture={onPause}>
      {scale && choices.length > 1 && (scale.property === 'weight' ? (
        <div className={`weights ${choices.length === 2 ? 'pair' : ''}`} role="group" aria-label="Wire sparks"
          data-testid="weight-picker">
          {choices.map((value, i) => {
            const active = scale.value === value;
            const label = `${value > 0 ? '+' : ''}${value} ${Math.abs(value) === 1 ? 'spark' : 'sparks'}`;
            return (
              <button key={value} type="button"
                className={`weight-btn ${value < 0 ? 'negative' : 'positive'} ${active ? 'active' : ''}`}
                data-testid={`weight-btn-${value}`}
                aria-label={label} aria-pressed={active}
                onClick={() => {
                  sfx.tune(i);
                  if (value !== scale.value) commit(tune(brain, part, value));
                  else onDone();
                }}>
                <Sparks value={value} signed/>
                {target === value && !active && <ControlHand/>}
              </button>
            );
          })}
        </div>
      ) : (
        <div className={`dial ${scale.property}`} style={{
          '--mark': (100 * index / (choices.length - 1)) + '%',
        } as CSSProperties}>
          <div className="rail">
            <span className="fill"/>
            {choices.map((value, i) =>
              <span key={value} className={`notch ${index === i ? 'active' : ''}`}
                style={{ left: (100 * i / (choices.length - 1)) + '%' }}>
                <Sparks value={value} slots/>
              </span>
            )}
            <span className="thumb">
              <Sparks value={choices[index]} slots filled={choices[index]}/>
            </span>
            {targetIndex >= 0 && targetIndex !== index && position === undefined && (
              <SliderHand from={index} to={targetIndex} count={choices.length}/>
            )}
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
      ))}
      {canLoop && node && <Round icon="loop" tone="green" label="Loop back"
        onClick={() => commit({ ...brain, wires: [...brain.wires, wire(node.id, node.id)] }, 'connect')}>
        {loopTarget && <ControlHand/>}
      </Round>}
      <Round label={part.kind === 'wire' ? 'Remove wire' : 'Remove block'} icon="bin"
        data-testid={`delete-${part.kind}-btn`} onClick={() => commit(discard(brain, part), 'remove')}>
        {removeTarget && <ControlHand/>}
      </Round>
    </div>
  );
}
