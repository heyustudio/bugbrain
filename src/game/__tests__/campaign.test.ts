import { describe, expect, it } from 'vitest';
import { boardLayout, nearest, nearestInput, settleBlock } from '../../components/boardLayout';
import { BrainGraph, cloneBrain } from '../../engine/types';
import { addBlock, discard, restoreBrain, rewireInputPort, sameBrain, settings, starterBrain, tune, wire } from '../circuits';
import { nextHint } from '../hints';
import { CHAPTER_1_LEVELS } from '../levels';
import { result, stars, totalStars } from '../progress';
import { playback, runCanopySimulation } from '../simulator';
import { CanopyLevelSpec } from '../types';

function followHints(level: CanopyLevelSpec, start: BrainGraph) {
  let brain = start;
  for (let i = 0; i < 32; i++) {
    const hint = nextHint(level, brain, runCanopySimulation(level, brain).finalWorld);
    switch (hint.action) {
      case 'run': return brain;
      case 'add': brain = addBlock(brain, hint.tool, level.hintSolution); break;
      case 'remove': brain = discard(brain, hint.part); break;
      case 'adjust': {
        const scale = settings(level, brain, hint.part)!;
        expect(scale.values).toContain(hint.value);
        expect(hint.up).toBe(hint.value > scale.value);
        brain = tune(brain, hint.part, hint.value);
        break;
      }
      case 'join': {
        const link = hint.link;
        const { sockets, pieces } = boardLayout(brain, { width: 275, height: 182 });
        const a = sockets.get(link.fromNode + ':out')!;
        const b = sockets.get(link.toNode + ':' + link.toPort)!;
        expect(nearest(pieces, a, b)).toBe(b);
        expect(nearest(pieces, b, a)).toBe(a);
        // A fresh wire always has one positive spark, even if the hint
        // will later ask the player to pull it down.
        brain = { ...brain, wires: [...brain.wires, { ...link, weight: 1 }] };
        break;
      }
    }
  }
  throw new Error('Hints failed to reach the run gesture');
}

describe('Climbing Home campaign', () => {
  it.each(CHAPTER_1_LEVELS)('$title starts as a puzzle and can be solved by gesture', level => {
    const initial = starterBrain(level);
    const untouched = cloneBrain(initial);
    expect(sameBrain(initial, untouched)).toBe(true);
    expect(runCanopySimulation(level, initial).finalWorld.status).toBe('failed');
    const brain = followHints(level, initial);
    expect(sameBrain(brain, initial)).toBe(false);
    const { finalWorld } = runCanopySimulation(level, brain);
    expect(finalWorld.status).toBe('won');
    expect(stars(result(level, brain, finalWorld.tick))).toBe(level.speedSolution ? 2 : 3);
    expect(initial).toEqual(untouched);
    expect(level.initialBrain.wires).toHaveLength(0);
  });

  it('keeps unfinished saves, drops wires to removed legacy sensors, updates labels and guides completion', () => {
    const level = CHAPTER_1_LEVELS[5];
    const saved = cloneBrain(level.initialBrain);
    saved.nodes[0].label = 'Branch Ahead';
    saved.nodes[0].icon = 'legacy';
    saved.wires.push(wire('in_ahead', 'out_walk'), wire('in_bump', 'out_turnR'));
    const draft = restoreBrain(level, saved);
    expect(draft.nodes[0].label).toBe('Ahead');
    expect(draft.nodes[0].icon).toBeUndefined();
    expect(draft.wires).toEqual([wire('in_ahead', 'out_walk')]);
    const solved = followHints(level, draft);
    expect(runCanopySimulation(level, solved).finalWorld.status).toBe('won');
    expect(saved.nodes[0].label).toBe('Branch Ahead');
  });

  it('drops removed legacy latch nodes and their wires when restoring old saves', () => {
    const level = CHAPTER_1_LEVELS[19];
    const legacy = cloneBrain(starterBrain(level));
    legacy.nodes.push({ id: 'legacy_latch', kind: 'latch' as never, x: 273, y: 288 });
    legacy.wires.push(wire('in_berry', 'legacy_latch', 1, 'set'), wire('legacy_latch', 'left'));
    const restored = restoreBrain(level, legacy);
    expect(restored.nodes.some(n => n.id === 'legacy_latch')).toBe(false);
    expect(restored.wires.some(w => w.fromNode === 'legacy_latch' || w.toNode === 'legacy_latch')).toBe(false);
    const solved = followHints(level, restored);
    expect(runCanopySimulation(level, solved).finalWorld.status).toBe('won');
  });

  it('migrates legacy placeable bias nodes onto the fixed ring’s bias input and drops them elsewhere', () => {
    const ring = CHAPTER_1_LEVELS[10];
    const saved = {
      nodes: [
        ...ring.initialBrain.nodes.filter(n => n.kind !== 'bias'),
        { id: 'bias_1', kind: 'bias' as const, biasValue: -1, x: 350, y: 258 },
      ],
      wires: [
        wire('in_ahead', 'out_walk'),
        wire('bias_1', 'out_turnR', -1),
        wire('in_ahead', 'out_turnR', -1),
      ],
    };
    const migrated = restoreBrain(ring, saved);
    expect(migrated.nodes.filter(n => n.kind === 'bias')).toHaveLength(1);
    expect(migrated.nodes.find(n => n.kind === 'bias')?.fixed).toBe(true);
    expect(migrated.wires.find(w => w.fromNode === 'power')?.weight).toBe(1);
    expect(runCanopySimulation(ring, migrated).finalWorld.status).toBe('won');

    const boughs = CHAPTER_1_LEVELS[5];
    const saved5 = cloneBrain(starterBrain(boughs));
    saved5.nodes.push({ id: 'bias_1', kind: 'bias', biasValue: 1, x: 350, y: 258 });
    saved5.wires.push(wire('bias_1', 'out_turnR', 1));
    const restored5 = restoreBrain(boughs, saved5);
    expect(restored5.nodes.some(n => n.kind === 'bias')).toBe(false);
    expect(restored5.wires.some(w => w.fromNode === 'bias_1')).toBe(false);
  });

  it('places the fixed ring’s bias tile in the left input column', () => {
    const ring = CHAPTER_1_LEVELS[10];
    const { pieces } = boardLayout(starterBrain(ring), { width: 632, height: 364 });
    const ahead = pieces.find(p => p.node.id === 'in_ahead')!;
    const power = pieces.find(p => p.node.id === 'power')!;
    expect(power.x).toBe(ahead.x);
    expect(power.width).toBe(ahead.width);
    expect(power.height).toBe(ahead.height);
    expect(power.y).toBeGreaterThan(ahead.y);
  });

  it('supports bundle-dragging wires from connected input ports while preserving weights and rules', () => {
    const level = CHAPTER_1_LEVELS[7];
    const base = addBlock(level.initialBrain, 'neuron');
    const n = base.nodes.at(-1)!;
    const bundle = [wire('in_right', 'out_turnR', 1), wire('in_ahead', 'out_turnR', -1)];
    const start: BrainGraph = { ...base, wires: [wire('in_ahead', 'out_walk'), ...bundle] };

    // Moving the whole bundle from out_turnR onto the neuron preserves both weights.
    const moved = rewireInputPort(start, bundle, { nodeId: n.id, portName: 'in' }, false);
    expect(moved.moved).toBe(2);
    expect(moved.rejected).toBe(false);
    expect(moved.next.wires).toEqual([
      wire('in_ahead', 'out_walk'),
      wire('in_right', n.id, 1),
      wire('in_ahead', n.id, -1),
    ]);

    // Deduplicates when destination already receives a wire from the same source.
    const withDup: BrainGraph = { ...moved.next, wires: [...moved.next.wires, wire('in_right', 'out_turnL', 1)] };
    const merged = rewireInputPort(withDup, [wire('in_right', n.id, 1), wire('in_ahead', n.id, -1)], { nodeId: 'out_turnL', portName: 'in' }, false);
    expect(merged.next.wires.filter(w => w.fromNode === 'in_right' && w.toNode === 'out_turnL')).toHaveLength(1);

    // Rejects illegal self-loop when allowSelfLoop is false, allows it when true.
    const selfSource: BrainGraph = { ...base, wires: [wire(n.id, 'out_turnR')] };
    expect(rewireInputPort(selfSource, selfSource.wires, { nodeId: n.id, portName: 'in' }, false).rejected).toBe(true);
    expect(rewireInputPort(selfSource, selfSource.wires, { nodeId: n.id, portName: 'in' }, true).moved).toBe(1);

    // nearestInput snaps only to input sockets.
    const { pieces, sockets } = boardLayout(start, { width: 632, height: 364 });
    const inPort = sockets.get(`${n.id}:in`)!;
    const outPort = sockets.get('in_ahead:out')!;
    expect(nearestInput(pieces, inPort)).toBe(inPort);
    expect(nearestInput(pieces, outPort)).toBeUndefined();
  });

  it.each([{ width: 274, height: 180 }, { width: 345, height: 311 }, { width: 620, height: 630 }])(
    'keeps wire targets clear of sockets and blocks at $width px', size => {
      for (const level of CHAPTER_1_LEVELS) {
        const { curves, sockets, pieces, stud } = boardLayout(level.hintSolution, size);
        for (const [id, point] of curves) {
          for (const p of sockets.values()) {
            const gap = Math.hypot(p.x - point.x, p.y - point.y);
            expect(gap, level.title + ' ' + id).toBeGreaterThan(Math.max(20, stud / 2 + 10));
          }
          for (const p of pieces.filter(p => !p.node.fixed)) {
            expect(Math.hypot(p.x - point.x, p.y - point.y)).toBeGreaterThan(p.width / 2 + 6);
          }
        }
      }
    });

  it.each([{ width: 290, height: 205 }, { width: 632, height: 364 }])(
    'can move a block onto the busy finale without hiding existing sockets at $width px', size => {
      const initial = cloneBrain(CHAPTER_1_LEVELS[19].speedSolution!);
      const stack = addBlock(initial, 'neuron');
      const added = stack.nodes.at(-1)!;
      const memory = stack.nodes.find(n => n.id === 'memory')!;
      added.x = memory.x;
      added.y = memory.y;
      const placedGraph = settleBlock(stack, added.id, size)!;
      expect(placedGraph.wires).toEqual(initial.wires);
      expect(placedGraph.nodes.slice(0, -1)).toEqual(initial.nodes);
      const { pieces, stud } = boardLayout(placedGraph, size);
      const placed = pieces.at(-1)!;
      for (const other of pieces.slice(0, -1)) {
        expect(Math.abs(placed.x - other.x) > (placed.width + other.width) / 2 + stud ||
          Math.abs(placed.y - other.y) > (placed.height + other.height) / 2).toBe(true);
      }
    });

  it('keeps the best move and block stars independently across replays', () => {
    const level = CHAPTER_1_LEVELS[13];
    const effRun = runCanopySimulation(level, level.hintSolution).finalWorld;
    const spdRun = runCanopySimulation(level, level.speedSolution!).finalWorld;
    const first = result(level, level.hintSolution, effRun.tick);
    const second = result(level, level.speedSolution!, spdRun.tick, first);
    expect(stars(first)).toBe(2);
    expect(second.bestBlocks).toBe(0);
    expect(second.bestTicks).toBe(level.par.maxTicks);
    expect(totalStars({ [level.id]: second })).toBe(3);
  });

  it('does not spoil bonus stars once a winning circuit is already built', () => {
    const ring = CHAPTER_1_LEVELS[10];
    const reverse = cloneBrain(ring.hintSolution);
    reverse.wires = reverse.wires.map(w => w.toNode === 'out_turnR' ? wire(w.fromNode, 'out_turnL', w.weight) : w);
    const first = runCanopySimulation(ring, reverse).finalWorld;
    expect(first.status).toBe('won');
    expect(stars(result(ring, reverse, first.tick))).toBe(2);
    expect(nextHint(ring, reverse, first)).toEqual({ action: 'run' });
  });

  it('cuts idle and cycling failures short but plays every winning step, including owl pauses', () => {
    const turn = CHAPTER_1_LEVELS[5];
    const stuck = starterBrain(turn);
    const steps = playback(turn, stuck);
    expect(steps.at(-1)?.tick).toBeLessThan(turn.maxTicks);
    expect(steps.at(-1)?.failReason).toBe('timeout');
    const fork = CHAPTER_1_LEVELS[12];
    const looping = playback(fork, CHAPTER_1_LEVELS[11].hintSolution);
    expect(looping.at(-1)?.failReason).toBe('timeout');
    expect(looping.at(-1)!.tick).toBeLessThan(fork.maxTicks / 2);
    expect(looping.filter(w => w.ladybug.action === 'turnR').length).toBeGreaterThanOrEqual(4);
    for (const level of CHAPTER_1_LEVELS) {
      expect(playback(level, level.hintSolution)).toEqual(runCanopySimulation(level, level.hintSolution).history);
      if (level.speedSolution) {
        expect(playback(level, level.speedSolution)).toEqual(runCanopySimulation(level, level.speedSolution).history);
      }
    }
  });
});
