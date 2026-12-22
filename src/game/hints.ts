import { BrainGraph, BrainWire, PaletteBlockKind } from '../engine/types';
import { Part, starterBrain, wire } from './circuits';
import { CanopyLevelSpec } from './types';

export type Hint =
  | { action: 'join'; link: BrainWire }
  | { action: 'adjust'; part: Part; value: number; up: boolean; signed: boolean }
  | { action: 'cut'; link: BrainWire }
  | { action: 'add'; tool: PaletteBlockKind }
  | { action: 'run' };

// Model one route for each hint. The simulator accepts any working circuit,
// including shortcuts, old saves and player-built alternatives.
const links = [
  [wire('in_ahead', 'out_walk')],
  [wire('in_left', 'both'), wire('in_right', 'both'), wire('both', 'out_turnR')],
  [wire('in_shadow', 'out_walk', -1)],
  [wire('power', 'out_turnR'), wire('in_ahead', 'out_turnR', -1)],
  [
    wire('in_left', 'out_turnL'), wire('in_right', 'out_turnR'),
    wire('in_ahead', 'out_turnL', -1), wire('in_ahead', 'out_turnR', -1),
  ],
  [
    wire('in_berry', 'memory'), wire('memory', 'memory'),
    wire('memory', 'left'), wire('memory', 'out_turnR', -1),
  ],
];

export function nextHint(level: CanopyLevelSpec, brain: BrainGraph): Hint {
  const template = starterBrain(level);
  const aliases = new Map<string, string>();
  for (const part of template.nodes) {
    if (part.fixed) continue;
    const available = brain.nodes.filter(n => !n.fixed && ![...aliases.values()].includes(n.id));
    const match = available.find(n => n.id === part.id)
      ?? available.find(n => n.kind === part.kind && !template.nodes.some(m => m.id === n.id));
    if (!match) return { action: 'add', tool: part.kind as PaletteBlockKind };
    aliases.set(part.id, match.id);
  }
  const expected = [...template.wires, ...links[level.index - 1]].map(link => {
    const from = aliases.get(link.fromNode) ?? link.fromNode;
    const to = aliases.get(link.toNode) ?? link.toNode;
    return wire(from, to, link.weight);
  });

  const matches = (a: BrainWire, b: BrainWire) =>
    a.fromNode === b.fromNode && a.toNode === b.toNode && a.toPort === b.toPort;
  for (const link of expected) {
    const current = brain.wires.find(w => matches(w, link));
    if (!current) return { action: 'join', link };
  }
  for (const part of template.nodes) {
    if (part.fixed) continue;
    const match = brain.nodes.find(n => n.id === aliases.get(part.id))!;
    const value = level.index === 2 ? 2 : part.threshold ?? part.biasValue!;
    const current = match.threshold ?? match.biasValue!;
    if (value !== current) return {
      action: 'adjust', part: { kind: 'node', id: match.id }, value,
      signed: match.kind === 'bias', up: value > current,
    };
  }
  for (const link of expected) {
    const current = brain.wires.find(w => matches(w, link))!;
    if (current.weight !== link.weight) return {
      action: 'adjust', part: { kind: 'wire', id: current.id }, value: link.weight,
      signed: true, up: link.weight > current.weight,
    };
  }
  const extra = brain.wires.find(w => !expected.some(link => matches(w, link)));
  return extra ? { action: 'cut', link: extra } : { action: 'run' };
}
