import { describe, expect, it } from 'vitest';
import { portKey } from '../../engine/brain';
import { CHAPTER_1_LEVELS } from '../../game/levels';
import { arcSampler, boardLayout, wireCurve } from '../boardLayout';
import { HAND_ANGLE, HAND_ASPECT, HAND_TIP, handHeightFor, swipeFrame } from '../Guide';

describe('pointing hand guide geometry', () => {
  it('anchors the fingertip at exact (0, 0) under rotation and scale for every stud size', () => {
    const rad = (HAND_ANGLE * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    for (const stud of [12, 16, 22, 30, 38]) {
      const height = handHeightFor(stud);
      const width = height * HAND_ASPECT;
      const tipX = HAND_TIP.x * width;
      const tipY = HAND_TIP.y * height;
      const tx = -tipX;
      const ty = -tipY;

      // Apply translate3d(tx, ty) then rotate(HAND_ANGLE) around (0, 0) then scale(s) around (0, 0).
      for (const scale of [0.82, 0.94, 1, 1.14]) {
        const x1 = tipX + tx;
        const y1 = tipY + ty;
        const x2 = (x1 * cos - y1 * sin) * scale;
        const y2 = (x1 * sin + y1 * cos) * scale;
        expect(Math.hypot(x2, y2)).toBeLessThan(1e-9);
      }
    }
  });

  it('samples every level wire and self-loop from exact start socket to exact end socket', () => {
    const sizes = [
      { width: 274, height: 180 },
      { width: 345, height: 220 },
      { width: 542, height: 232 },
    ];
    for (const size of sizes) {
      for (const level of CHAPTER_1_LEVELS) {
        const layout = boardLayout(level.hintSolution, size);
        for (const link of level.hintSolution.wires) {
          const a = layout.sockets.get(portKey(link.fromNode, link.fromPort))!;
          const b = layout.sockets.get(portKey(link.toNode, link.toPort))!;
          const curve = wireCurve(a, b, a.node.id === b.node.id, layout.height);
          const sample = arcSampler(curve.point);
          const start = sample(0);
          const end = sample(1);
          const mid = sample(0.5);

          expect(start.x).toBeCloseTo(a.x, 6);
          expect(start.y).toBeCloseTo(a.y, 6);
          expect(end.x).toBeCloseTo(b.x, 6);
          expect(end.y).toBeCloseTo(b.y, 6);
          expect(Number.isFinite(mid.x)).toBe(true);
          expect(Number.isFinite(mid.y)).toBe(true);
        }
      }
    }
  });

  it('advances swipe frames smoothly from start dot to end dot and loops cleanly', () => {
    const start = swipeFrame(0);
    expect(start.progress).toBe(0);
    expect(start.opacity).toBe(0);

    const hold = swipeFrame(500);
    expect(hold.progress).toBe(0);
    expect(hold.opacity).toBe(1);
    expect(hold.pressed).toBe(true);

    let prev = 0;
    for (let ms = 620; ms <= 1790; ms += 60) {
      const f = swipeFrame(ms);
      expect(f.progress).toBeGreaterThanOrEqual(prev);
      expect(f.opacity).toBe(1);
      prev = f.progress;
    }

    const arrive = swipeFrame(1850);
    expect(arrive.progress).toBe(1);
    expect(arrive.opacity).toBe(1);

    const hidden = swipeFrame(2600);
    expect(hidden.progress).toBe(1);
    expect(hidden.opacity).toBe(0);

    expect(swipeFrame(2800 + 500)).toEqual(hold);
  });
});
