import { describe, expect, it } from 'vitest';
import { boardLayout, nearest, settleBlock } from '../../components/boardLayout';
import { BrainGraph, cloneBrain } from '../../engine/types';
import { addBlock, discard, restoreBrain, settings, starterBrain, tune, wire } from '../circuits';
import { nextHint } from '../hints';
import { CHAPTER_1_LEVELS } from '../levels';
import { result, stars, totalStars } from '../progress';
import { playback, runCanopySimulation } from '../simulator';
import { CanopyLevelSpec } from '../types';

function followHints(level: CanopyLevelSpec, start: BrainGraph) {
  let brain = start;
  for (let i = 0; i < 32; i++) {
    const hint = nextHint(level, brain);
    switch (hint.action) {
      case 'run': return brain;
      case 'add': brain = addBlock(brain, hint.tool); break;
      case 'cut': brain = discard(brain, { kind: 'wire', id: hint.link.id }); break;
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

describe('Sunlit Canopy campaign', () => {
  it.each(CHAPTER_1_LEVELS)('$title starts as a puzzle and can earn three stars by gesture', level => {
    const initial = starterBrain(level);
    const untouched = cloneBrain(initial);
    expect(runCanopySimulation(level, initial).finalWorld.status).toBe('failed');
    const brain = followHints(level, initial);
    const { finalWorld } = runCanopySimulation(level, brain);
    expect(finalWorld.status).toBe('won');
    expect(stars(result(level, brain, finalWorld.tick))).toBe(3);
    expect(initial).toEqual(untouched);
    expect(level.initialBrain.wires).toHaveLength(0);
  });

  it('keeps unfinished saves, updates old sensor labels and guides a replacement neuron', () => {
    const level = CHAPTER_1_LEVELS[1];
    const saved = cloneBrain(level.initialBrain);
    saved.nodes[0].label = 'Branch Ahead';
    saved.nodes[0].icon = 'legacy';
    saved.wires.push(wire('in_ahead', 'out_walk'));
    const draft = restoreBrain(level, saved);
    expect(draft.nodes[0].label).toBe('Ahead');
    expect(draft.nodes[0].icon).toBeUndefined();
    expect(draft.wires).toEqual(saved.wires);
    const solved = followHints(level, draft);
    expect(runCanopySimulation(level, solved).finalWorld.status).toBe('won');
    expect(saved.nodes[0].label).toBe('Branch Ahead');
  });

  it('can substitute the unlocked latch for the feedback neuron', () => {
    const level = CHAPTER_1_LEVELS[5];
    const starter = discard(starterBrain(level), { kind: 'node', id: 'memory' });
    const solved = followHints(level, addBlock(starter, 'latch'));
    expect(solved.wires.some(w => w.toPort === 'set')).toBe(true);
    expect(solved.wires.some(w => w.fromNode === w.toNode)).toBe(false);
    expect(runCanopySimulation(level, solved).finalWorld.status).toBe('won');
  });

  it('leaves a selectable span between short connections and the socket hit areas', () => {
    const level = CHAPTER_1_LEVELS[5];
    const graph = followHints(level, starterBrain(level));
    const { curves, sockets } = boardLayout(graph, { width: 274, height: 180 });
    for (const link of graph.wires) {
      const mid = curves.get(link.id)!;
      for (const port of [link.fromNode + ':out', link.toNode + ':in']) {
        const p = sockets.get(port)!;
        expect(Math.hypot(p.x - mid.x, p.y - mid.y)).toBeGreaterThan(20);
      }
    }
  });

  it.each([{ width: 290, height: 205 }, { width: 632, height: 364 }])(
    'can move a block onto the busy finale without hiding existing sockets at $width px', size => {
      const initial = starterBrain(CHAPTER_1_LEVELS[5]);
      const stack = addBlock(initial, 'bias');
      const added = stack.nodes.at(-1)!;
      const memory = stack.nodes.find(n => n.id === 'memory')!;
      added.x = memory.x;
      added.y = memory.y;
      const result = settleBlock(stack, added.id, size)!;
      expect(result.wires).toEqual(initial.wires);
      expect(result.nodes.slice(0, -1)).toEqual(initial.nodes);
      const { pieces, stud } = boardLayout(result, size);
      const placed = pieces.at(-1)!;
      for (const other of pieces.slice(0, -1)) {
        expect(Math.abs(placed.x - other.x) > (placed.width + other.width) / 2 + stud ||
          Math.abs(placed.y - other.y) > (placed.height + other.height) / 2).toBe(true);
      }
    });

  it('keeps the best move and block stars independently across replays', () => {
    const level = CHAPTER_1_LEVELS[1];
    const lowBlocks = starterBrain(level);
    const fast = addBlock(lowBlocks, 'neuron');
    const first = result(level, lowBlocks, level.par.maxTicks + 1);
    const second = result(level, fast, level.par.maxTicks, first);
    expect(stars(first)).toBe(2);
    expect(second.bestBlocks).toBe(1);
    expect(second.bestTicks).toBe(level.par.maxTicks);
    expect(totalStars({ [level.id]: second })).toBe(3);
  });

  it('skips a dead end without skipping a valid pause under a hawk', () => {
    const turn = CHAPTER_1_LEVELS[3];
    const stuck = starterBrain(turn);
    stuck.wires.push(wire('power', 'out_walk'));
    const steps = playback(turn, stuck);
    expect(steps.at(-1)?.tick).toBeLessThan(turn.maxTicks);
    expect(steps.at(-1)?.failReason).toBe('timeout');
    const hawk = CHAPTER_1_LEVELS[2];
    const safe = followHints(hawk, starterBrain(hawk));
    expect(playback(hawk, safe)).toEqual(runCanopySimulation(hawk, safe).history);
  });
});
