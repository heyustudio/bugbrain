import { PointerEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { assetUrl, loadSceneModule } from '../assets';
import { sfx } from '../audio/sfx';
import { CanopyLevelSpec, CanopyWorldState } from '../game/types';
import type { createScene } from '../iso/scene';
import { Pollen } from './Controls';

interface Props {
  level: CanopyLevelSpec;
  world: CanopyWorldState;
  route: CanopyWorldState[];
  trail?: CanopyWorldState[];
  tickMs: number;
  changedAt: number;
  paused: boolean;
  limit: number;
  scrubbing: boolean;
  previewing?: boolean;
  onScrub: (tick?: number) => void;
  onSeek: (tick: number) => void;
  onStep: () => void;
}

export default function IsometricStage({ level, world, route, trail, tickMs, changedAt, paused, limit, scrubbing,
  previewing = false, onScrub, onSeek, onStep }: Props) {
  const [unavailable, setUnavailable] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef({ world, route, trail, tickMs, changedAt, paused, scrubbing, previewing });
  useLayoutEffect(() => { frame.current = { world, route, trail, tickMs, changedAt, paused, scrubbing, previewing }; });
  const drag = useRef<{ pointer: number; x: number; tick: number; destination?: number } | null>(null);

  function start(e: PointerEvent) {
    if (unavailable || paused || !limit || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, x: e.clientX, tick: world.tick };
  }

  function scrub(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const distance = e.clientX - d.x;
    if (d.destination === undefined && Math.abs(distance) < 7) return;
    const step = Math.max(14, e.currentTarget.clientWidth * .78 / limit);
    const tick = Math.min(limit, Math.max(0, d.tick + Math.round(distance / step)));
    if (tick !== d.destination) onScrub(tick);
    d.destination = tick;
  }

  function release(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (d.destination === undefined) onStep();
    else onSeek(d.destination);
  }

  useEffect(() => {
    if (unavailable) return;
    const stage = wrap.current!;
    let disposed = false;
    let scene: ReturnType<typeof createScene> | undefined;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let last = 0;
    let previous: CanopyWorldState | undefined;
    let previousTrail: CanopyWorldState[] | undefined;
    const observer = new ResizeObserver(resize);
    function resize() {
      scene?.resize(stage.clientWidth, stage.clientHeight);
    }
    function draw(now: number) {
      if (!scene) return;
      const { world, route, trail, tickMs, changedAt, paused, scrubbing, previewing } = frame.current;
      const age = Math.max(0, now - changedAt);
      const still = reduced.matches || paused || scrubbing;
      if (scene.needsRedraw() || previous !== world || previousTrail !== trail || (!still && (age < 950 || now - last >= 32))) {
        const appeared = scene.draw(world, trail, still ? 1500 : age, tickMs, still ? 1 : now / 1000, still, route);
        if (appeared && !paused && !scrubbing && !previewing) sfx.hoot();
        previous = world;
        previousTrail = trail;
        last = now;
      }
      raf = requestAnimationFrame(draw);
    }
    // The gesture surface is present from the first frame, even if the 3D
    // module is still arriving. An abandoned level must not create a context.
    loadSceneModule().then(module => {
      if (disposed) return;
      scene = module.createScene(level);
      stage.appendChild(scene.canvas);
      observer.observe(stage);
      resize();
      raf = requestAnimationFrame(draw);
    }).catch(() => { if (!disposed) setUnavailable(true); });
    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(raf);
      sfx.stopOwl();
      scene?.dispose();
    };
  }, [level, unavailable]);

  return (
    <div ref={wrap} className={`forest ${limit ? 'can-scrub' : ''}`} data-testid="isometric-stage"
      onPointerDown={start} onPointerMove={scrub} onPointerUp={release}
      onPointerCancel={() => { drag.current = null; onScrub(undefined); }}>
      <img className="plate" src={assetUrl(`assets/forest/${level.scenery}.webp`)} alt="" draggable={false}/>
      <Pollen/>
      {unavailable && <div className="scene-error" role="alert">
        The forest couldn’t load. Check that WebGL 2 is enabled.
        <button onClick={() => setUnavailable(false)}>Retry</button>
      </div>}
      {scrubbing && <div className="timeline" aria-hidden="true">
        <span style={{ width: (100 * world.tick / limit) + '%' }}/>
      </div>}
    </div>
  );
}
