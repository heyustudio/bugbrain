import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { assetUrl } from '../assets';
import { portKey } from '../engine/brain';
import { Hint } from '../game/hints';
import { arcSampler, boardLayout, Point, Socket, wireCurve } from './boardLayout';
import { Icon } from './Controls';
import { Sparks } from './Sparks';

type Layout = ReturnType<typeof boardLayout>;

// Exact dimensions & index fingertip contact coordinates of public/assets/forest/hand.webp (220x256, right hand back).
export const HAND_ASPECT = 220 / 256;
export const HAND_TIP = { x: 0.124, y: 0.0528 };
export const HAND_ANGLE = 0;
const SWIPE_PERIOD_MS = 2800;

export function handHeightFor(stud: number): number {
  return Math.round(Math.max(44, Math.min(76, stud * 2.25)));
}

export interface SwipeFrame {
  progress: number;
  opacity: number;
  scale: number;
  pressed: boolean;
}

export function swipeFrame(elapsedMs: number): SwipeFrame {
  const p = (((elapsedMs % SWIPE_PERIOD_MS) + SWIPE_PERIOD_MS) % SWIPE_PERIOD_MS) / SWIPE_PERIOD_MS;
  if (p < 0.14) {
    const t = p / 0.14;
    const ease = 1 - (1 - t) * (1 - t);
    return { progress: 0, opacity: t, scale: 1.12 - 0.18 * ease, pressed: t > 0.65 };
  }
  if (p < 0.22) {
    return { progress: 0, opacity: 1, scale: 0.94, pressed: true };
  }
  if (p < 0.64) {
    const t = (p - 0.22) / 0.42;
    const progress = t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
    return { progress, opacity: 1, scale: 0.94, pressed: true };
  }
  if (p < 0.72) {
    const t = (p - 0.64) / 0.08;
    return { progress: 1, opacity: 1, scale: 0.94 + 0.12 * t, pressed: t < 0.35 };
  }
  if (p < 0.84) {
    const t = (p - 0.72) / 0.12;
    return { progress: 1, opacity: 1 - t, scale: 1.06, pressed: false };
  }
  return { progress: 1, opacity: 0, scale: 1.06, pressed: false };
}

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

// Position the hand graphic in explicit pixels so the fingertip sits at (0, 0)
// regardless of rotation, scale, container queries, or WebView font-scaling.
function HandSprite({ height, angle = HAND_ANGLE }: { height: number; angle?: number }) {
  const width = height * HAND_ASPECT;
  const tx = -(HAND_TIP.x * width);
  const ty = -(HAND_TIP.y * height);
  return (
    <span
      className="hand-sprite"
      style={{
        width: `${width}px`,
        height: `${height}px`,
        transform: `rotate(${angle}deg) translate3d(${tx}px, ${ty}px, 0)`,
      }}
    >
      <img src={assetUrl('assets/forest/hand.webp')} alt="" draggable={false}/>
    </span>
  );
}

function TapHand({ point, height }: { point: Point; height: number }) {
  return (
    <span
      aria-hidden="true"
      className="hand-anchor tap-guide"
      style={{ transform: `translate3d(${point.x}px, ${point.y}px, 0)` }}
    >
      <span className="hand-ring"/>
      <span className="hand-motion">
        <HandSprite height={height}/>
      </span>
    </span>
  );
}

export function ControlHand({ height = 46 }: { height?: number }) {
  return (
    <span aria-hidden="true" className="hand-anchor tap-guide control-hand">
      <span className="hand-ring"/>
      <span className="hand-motion">
        <HandSprite height={height}/>
      </span>
    </span>
  );
}

export function SliderHand({ from, to, count, height = 46 }: {
  from: number;
  to: number;
  count: number;
  height?: number;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const span = Math.max(1, count - 1);
  const startPct = (100 * from) / span;
  const endPct = (100 * to) / span;

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const motion = motionRef.current;
    const ring = ringRef.current;
    if (!anchor || !motion || !ring) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    anchor.style.left = `${reduced ? endPct : startPct}%`;
    anchor.style.top = '50%';
    anchor.style.opacity = reduced ? '1' : '0';
    motion.style.transform = reduced ? 'scale(1)' : 'scale(1.12)';
    ring.style.opacity = '0';
  }, [startPct, endPct]);

  useEffect(() => {
    const anchor = anchorRef.current;
    const motion = motionRef.current;
    const ring = ringRef.current;
    if (!anchor || !motion || !ring) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let origin = 0;
    const delayMs = 210;

    const tick = (now: number) => {
      if (!origin) origin = now;
      const elapsed = now - origin - delayMs;
      if (elapsed < 0) {
        anchor.style.left = `${startPct}%`;
        anchor.style.opacity = '0';
        motion.style.transform = 'scale(1.12)';
        ring.style.opacity = '0';
      } else {
        const frame = swipeFrame(elapsed);
        anchor.style.left = `${startPct + (endPct - startPct) * frame.progress}%`;
        anchor.style.opacity = String(frame.opacity);
        motion.style.transform = `scale(${frame.scale})`;
        ring.style.opacity = frame.pressed ? String(frame.opacity * 0.85) : '0';
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [startPct, endPct]);

  return (
    <span aria-hidden="true" ref={anchorRef} className="hand-anchor tracing slider-hand">
      <span ref={ringRef} className="hand-ring tracing-ring"/>
      <span ref={motionRef} className="hand-motion">
        <HandSprite height={height}/>
      </span>
    </span>
  );
}

function TracingHand({ path, point, height }: {
  path: string;
  point: (t: number) => Point;
  height: number;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const sampler = useMemo(() => arcSampler(point), [path]);

  // Apply an exact initial position before paint so the hand never flashes at (0, 0).
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const motion = motionRef.current;
    const ring = ringRef.current;
    if (!anchor || !motion || !ring) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = reduced ? sampler(0.5) : sampler(0);
    anchor.style.transform = `translate3d(${start.x}px, ${start.y}px, 0)`;
    anchor.style.opacity = reduced ? '1' : '0';
    motion.style.transform = reduced ? 'scale(1)' : 'scale(1.12)';
    ring.style.opacity = '0';
  }, [sampler]);

  useEffect(() => {
    const anchor = anchorRef.current;
    const motion = motionRef.current;
    const ring = ringRef.current;
    if (!anchor || !motion || !ring) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let origin = 0;
    const delayMs = 210;

    const tick = (now: number) => {
      if (!origin) origin = now;
      const elapsed = now - origin - delayMs;
      if (elapsed < 0) {
        const p = sampler(0);
        anchor.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
        anchor.style.opacity = '0';
        motion.style.transform = 'scale(1.12)';
        ring.style.opacity = '0';
      } else {
        const frame = swipeFrame(elapsed);
        const p = sampler(frame.progress);
        anchor.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
        anchor.style.opacity = String(frame.opacity);
        motion.style.transform = `scale(${frame.scale})`;
        ring.style.opacity = frame.pressed ? String(frame.opacity * 0.85) : '0';
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sampler]);

  return (
    <span aria-hidden="true" ref={anchorRef} className="hand-anchor tracing">
      <span ref={ringRef} className="hand-ring tracing-ring"/>
      <span ref={motionRef} className="hand-motion">
        <HandSprite height={height}/>
      </span>
    </span>
  );
}

export function Guide({ hint, layout, source }: { hint: Hint; layout: Layout; source?: Socket }) {
  const height = handHeightFor(layout.stud);
  if (hint.action === 'join') {
    const { link } = hint;
    const a = layout.sockets.get(portKey(link.fromNode, link.fromPort));
    const b = layout.sockets.get(portKey(link.toNode, link.toPort));
    if (!a || !b) return null;
    if (source) {
      const end = source === a ? b : source === b ? a : undefined;
      return end ? <TapHand point={end} height={height}/> : null;
    }
    const line = wireCurve(a, b, a.node.id === b.node.id, layout.height);
    return (
      <div aria-hidden="true" className="demonstration">
        <svg width="100%" height="100%"><path d={line.path}/></svg>
        <TracingHand path={line.path} point={line.point} height={height}/>
      </div>
    );
  }
  if (hint.action === 'adjust' || hint.action === 'remove') {
    const { part } = hint;
    const point = part.kind === 'node' ? layout.pieces.find(p => p.node.id === part.id)
      : layout.curves.get(part.id);
    if (!point) return null;
    return <TapHand point={point} height={height}/>;
  }
  return null;
}
