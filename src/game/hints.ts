import { BrainGraph, BrainWire, PaletteBlockKind } from '../engine/types';
import { Part, wire } from './circuits';
import { LevelRecord, result, stars } from './progress';
import { CanopyLevelSpec, CanopyWorldState } from './types';

export type Hint =
  | { action: 'join'; link: BrainWire; tip: string }
  | { action: 'adjust'; part: Part; value: number; up: boolean; signed: boolean }
  | { action: 'remove'; part: Part }
  | { action: 'add'; tool: PaletteBlockKind }
  | { action: 'run' };

// Explain the connection being demonstrated, using the roles in the
// example before we substitute the player's own node IDs.
function joinTip({ fromNode: from, toNode: to }: BrainWire, level: CanopyLevelSpec) {
  if (from === to) return 'Loop back to remember.';
  if (to === 'memory') return from === 'in_dew' ? 'Clear the loop with a pink wire.' : 'Send a berry spark into memory.';
  if (from === 'memory') return to === 'out_turnL' ? 'Let the memory start a left turn.' : 'A memory stops the right turn.';
  if (from === 'both') return to === 'out_turnL' ? 'Cancel both sparks at a twin fork.' : 'Turn right at a twin fork.';
  if (to === 'both') return from === 'in_left' || from === 'in_right' ? 'Feed both sides into one neuron.' : level.hint;
  if (to === 'out_walk') {
    if (from === 'in_shadow') return 'Stop walking in the shadow.';
    return level.tutorial === 'wire' ? level.hint : 'Walk when there’s a branch ahead.';
  }
  if (from === 'in_shadow') return 'Hold this turn in the shadow.';
  if (from === 'in_ahead') return 'Brake the turn on straight paths.';
  if (from === 'in_right' && to === 'out_turnL') return 'At a lone right branch, turn left twice.';
  if (from === 'in_right') return 'Turn when Ruby sees a right branch.';
  if (from === 'in_left' && to === 'out_turnL') return 'Turn when Ruby sees a left branch.';
  return level.hint;
}

// Match by incoming signals so a player who builds the memory first at
// the summit can keep it, even though the example builds the twins first.
function matchBlocks(template: BrainGraph, brain: BrainGraph) {
  const aliases = new Map<string, string>();
  const placed = brain.nodes.filter(n => !n.fixed);
  const candidates = template.nodes.filter(n => !n.fixed).flatMap(part => {
    const inputs = template.wires.filter(w => w.toNode === part.id);
    return placed.filter(n => n.kind === part.kind).map(node => {
      const matches = inputs.filter(input => brain.wires.some(w => w.toNode === node.id &&
        w.fromNode === (input.fromNode === part.id ? node.id : input.fromNode)));
      return { part, node, score: matches.length + (part.id === node.id ? .5 : 0) };
    });
  });
  const used = new Set<string>();
  for (const { part, node } of candidates.sort((a, b) => b.score - a.score)) {
    if (aliases.has(part.id) || used.has(node.id)) continue;
    aliases.set(part.id, node.id);
    used.add(node.id);
  }
  return { aliases, spare: placed.find(node => !used.has(node.id)) };
}

export function nextHint(level: CanopyLevelSpec, brain: BrainGraph, finish?: CanopyWorldState, best?: LevelRecord): Hint {
  // Celebrate any first win and every improvement. On a replay of the
  // same two-star route, help the player find the missing star.
  if (finish?.status === 'won') {
    const earned = stars(best);
    if (earned === 3 || stars(result(level, brain, finish.tick, best)) > earned) return { action: 'run' };
  }
  const template = level.hintSolution;
  const { aliases, spare } = matchBlocks(template, brain);
  const missing = template.nodes.find(n => !n.fixed && !aliases.has(n.id));
  if (missing) return { action: 'add', tool: missing.kind as PaletteBlockKind };
  if (spare) return { action: 'remove', part: { kind: 'node', id: spare.id } };
  const expected = template.wires.map(link => {
    const from = aliases.get(link.fromNode) ?? link.fromNode;
    const to = aliases.get(link.toNode) ?? link.toNode;
    return wire(from, to, link.weight);
  });

  const matches = (a: BrainWire, b: BrainWire) =>
    a.fromNode === b.fromNode && a.toNode === b.toNode && a.toPort === b.toPort;
  for (const [i, link] of expected.entries()) {
    const current = brain.wires.find(w => matches(w, link));
    if (!current) return { action: 'join', link, tip: joinTip(template.wires[i], level) };
    // Finish tuning the wire while the player still knows which one they
    // just drew. Later wires can cross it on a busy board.
    if (current.weight !== link.weight) return {
      action: 'adjust', part: { kind: 'wire', id: current.id }, value: link.weight,
      signed: true, up: link.weight > current.weight,
    };
  }
  for (const part of template.nodes) {
    if (part.fixed) continue;
    const match = brain.nodes.find(n => n.id === aliases.get(part.id))!;
    const value = part.threshold!;
    const current = match.threshold!;
    if (value !== current) return {
      action: 'adjust', part: { kind: 'node', id: match.id }, value,
      signed: false, up: value > current,
    };
  }
  const extra = brain.wires.find(w => !expected.some(link => matches(w, link)));
  return extra ? { action: 'remove', part: { kind: 'wire', id: extra.id } } : { action: 'run' };
}
