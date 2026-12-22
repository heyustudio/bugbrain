import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getHawkPosition } from '../game/simulator';
import {
  CanopyLevelSpec,
  CanopyWorldState,
  KenneyTileId,
} from '../game/types';
import { SpriteAtlas, getCachedAtlas, loadSpriteAtlas } from '../iso/assets';
import {
  Particle,
  drawAphid,
  drawHawkShadow,
  drawLadybug,
  drawSensorCones,
  drawSoaringHawk,
} from '../iso/critters';
import {
  TILE_H,
  TILE_W,
  gridToIso,
  lerpDir,
} from '../iso/projection';

interface IsometricStageProps {
  level: CanopyLevelSpec;
  world: CanopyWorldState;
  /** Duration of one simulation tick in milliseconds (for smooth interpolation) */
  tickMs: number;
  /** Timestamp (performance.now()) when `world` was last updated */
  worldChangedAt: number;
  isPlaying: boolean;
}

type CameraMode = 'follow' | 'overview' | 'manual';

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

interface RenderItem {
  depth: number;
  subOrder: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

function drawRoundedCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(24, -6, 22, 0, Math.PI * 2);
  ctx.arc(46, 2, 18, 0, Math.PI * 2);
  ctx.arc(-22, 4, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const IsometricStage: React.FC<IsometricStageProps> = ({
  level,
  world,
  tickMs,
  worldChangedAt,
  isPlaying,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<SpriteAtlas | null>(getCachedAtlas());

  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [showCones, setShowCones] = useState(true);
  const cameraModeRef = useRef<CameraMode>('overview');
  const showConesRef = useRef(true);

  const camRef = useRef<CameraState>({ x: 0, y: 0, zoom: 1 });
  const manualTargetZoomRef = useRef<number>(1);
  const particlesRef = useRef<Particle[]>([]);
  const lastEventTickRef = useRef<number>(-1);

  const worldRef = useRef(world);
  const levelRef = useRef(level);
  const tickMsRef = useRef(tickMs);
  const changedAtRef = useRef(worldChangedAt);
  const isPlayingRef = useRef(isPlaying);

  worldRef.current = world;
  levelRef.current = level;
  tickMsRef.current = tickMs;
  changedAtRef.current = worldChangedAt;
  isPlayingRef.current = isPlaying;
  cameraModeRef.current = cameraMode;
  showConesRef.current = showCones;

  // Compute world bounds in isometric space so "Full Map" overview fits any viewport crisply
  const worldBounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const include = (gx: number, gy: number, gz: number) => {
      const p = gridToIso(gx, gy, gz);
      minX = Math.min(minX, p.x - 68);
      maxX = Math.max(maxX, p.x + 68);
      minY = Math.min(minY, p.y - 74);
      maxY = Math.max(maxY, p.y + 106);
    };

    for (const d of level.deck) include(d.gx, d.gy, 0);
    for (const s of level.scenery) include(s.gx, s.gy, s.gz);

    return {
      minX,
      maxX,
      minY,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      w: Math.max(240, maxX - minX),
      h: Math.max(200, maxY - minY),
    };
  }, [level]);

  const worldBoundsRef = useRef(worldBounds);
  worldBoundsRef.current = worldBounds;

  // Switch cleanly to overview whenever changing levels, and snap camera immediately
  useEffect(() => {
    setCameraMode('overview');
    cameraModeRef.current = 'overview';
    particlesRef.current = [];
    lastEventTickRef.current = -1;
    camRef.current = { x: worldBounds.cx, y: worldBounds.cy, zoom: 1 };
  }, [level.id, worldBounds]);

  // Spawn celebratory / impact particles on interesting discrete tick events
  useEffect(() => {
    if (world.tick === lastEventTickRef.current) return;
    lastEventTickRef.current = world.tick;

    const spawnBurst = (
      gx: number,
      gy: number,
      count: number,
      colors: string[],
      kind: Particle['kind'],
    ) => {
      const pt = gridToIso(gx, gy, 0);
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = 45 + Math.random() * 90;
        particlesRef.current.push({
          x: pt.x + (Math.random() - 0.5) * 14,
          y: pt.y - 14 + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed * 0.65 - 55 - Math.random() * 40,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.35,
          size: 3.5 + Math.random() * 3.5,
          color: colors[i % colors.length],
          kind,
        });
      }
    };

    if (world.ateAphidThisTick) {
      spawnBurst(
        world.ladybug.gx,
        world.ladybug.gy,
        14,
        ['#d9f99d', '#84cc16', '#fde047', '#ffffff'],
        'sparkle',
      );
    }
    if (world.berryTriggered) {
      spawnBurst(
        world.ladybug.gx,
        world.ladybug.gy,
        16,
        ['#fb7185', '#e11d48', '#fde047', '#fff1f2'],
        'sparkle',
      );
    }
    if (world.snappedTwig) {
      spawnBurst(
        world.snappedTwig.gx,
        world.snappedTwig.gy,
        12,
        ['#a16207', '#ca8a04', '#713f12', '#65a30d'],
        'crumb',
      );
    }
    if (world.status === 'won') {
      spawnBurst(
        world.ladybug.gx,
        world.ladybug.gy,
        24,
        ['#fde047', '#4ade80', '#38bdf8', '#fb7185'],
        'sparkle',
      );
    }
  }, [world]);

  // Load sprite atlas once
  useEffect(() => {
    let active = true;
    loadSpriteAtlas().then((atlas) => {
      if (active) atlasRef.current = atlas;
    });
    return () => {
      active = false;
    };
  }, []);

  // Drag-pan & wheel-zoom pointer interactions
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      camX: camRef.current.x,
      camY: camRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 4 && cameraModeRef.current !== 'manual') {
      cameraModeRef.current = 'manual';
      setCameraMode('manual');
      manualTargetZoomRef.current = camRef.current.zoom;
    }
    if (cameraModeRef.current === 'manual') {
      const z = Math.max(0.4, camRef.current.zoom);
      camRef.current.x = d.camX - dx / z;
      camRef.current.y = d.camY - dy / z;
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  // Attach non-passive wheel listener for smooth zoom without passive-listener console warnings
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.11;
      const nextZoom = Math.max(0.48, Math.min(2.0, camRef.current.zoom * factor));
      manualTargetZoomRef.current = nextZoom;
      camRef.current.zoom = nextZoom;
      if (cameraModeRef.current === 'overview') {
        cameraModeRef.current = 'manual';
        setCameraMode('manual');
      }
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const adjustZoom = (mult: number) => {
    const nextZoom = Math.max(0.48, Math.min(2.0, camRef.current.zoom * mult));
    manualTargetZoomRef.current = nextZoom;
    camRef.current.zoom = nextZoom;
    if (cameraModeRef.current === 'overview') {
      cameraModeRef.current = 'manual';
      setCameraMode('manual');
    }
  };

  const toggleCameraMode = () => {
    const next: CameraMode = cameraMode === 'follow' ? 'overview' : 'follow';
    cameraModeRef.current = next;
    setCameraMode(next);
    if (next === 'follow') {
      manualTargetZoomRef.current = 1.08;
    }
  };

  // Main 60fps Canvas render loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const timeSec = now / 1000;

      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const rect = wrap.getBoundingClientRect();
      const cssW = Math.max(1, Math.floor(rect.width));
      const cssH = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // -----------------------------------------------------------
      // SKY BACKDROP (Sunlit morning backyard canopy sky!)
      // -----------------------------------------------------------
      const skyGrad = ctx.createLinearGradient(0, 0, 0, cssH);
      skyGrad.addColorStop(0, '#9bd8f9');
      skyGrad.addColorStop(0.55, '#d4f1ff');
      skyGrad.addColorStop(1, '#eef9e6');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, cssW, cssH);

      // Soft warm sun glow in top-left corner
      const sunGrad = ctx.createRadialGradient(cssW * 0.14, cssH * 0.12, 8, cssW * 0.14, cssH * 0.12, cssW * 0.42);
      sunGrad.addColorStop(0, 'rgba(255, 250, 214, 0.72)');
      sunGrad.addColorStop(0.4, 'rgba(255, 245, 198, 0.22)');
      sunGrad.addColorStop(1, 'rgba(255, 245, 198, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, cssW, cssH);

      // Gentle drifting cumulus clouds
      const cloudLoopW = cssW + 220;
      drawRoundedCloud(ctx, ((timeSec * 8 + 60) % cloudLoopW) - 110, cssH * 0.16, 0.9, 0.72);
      drawRoundedCloud(ctx, ((timeSec * 5.5 + cssW * 0.55) % cloudLoopW) - 110, cssH * 0.28, 0.68, 0.58);
      drawRoundedCloud(ctx, ((timeSec * 4 + cssW * 0.85) % cloudLoopW) - 110, cssH * 0.78, 0.8, 0.46);

      const curLevel = levelRef.current;
      const curWorld = worldRef.current;
      const atlas = atlasRef.current;
      const bounds = worldBoundsRef.current;

      // Smooth tick interpolation alpha [0..1]
      const elapsed = now - changedAtRef.current;
      const rawAlpha = curWorld.tick === 0 ? 1 : Math.min(1, Math.max(0, elapsed / Math.max(60, tickMsRef.current)));
      // Smooth ease-out-cubic for crisp tactile stepping
      const easeAlpha = 1 - Math.pow(1 - rawAlpha, 2.4);

      // Interpolated ladybug position & facing direction
      const bugGx =
        curWorld.ladybug.prevGx + (curWorld.ladybug.gx - curWorld.ladybug.prevGx) * easeAlpha;
      const bugGy =
        curWorld.ladybug.prevGy + (curWorld.ladybug.gy - curWorld.ladybug.prevGy) * easeAlpha;
      const bugDirFloat = lerpDir(curWorld.ladybug.prevDir, curWorld.ladybug.dir, easeAlpha);
      const bugIso = gridToIso(bugGx, bugGy, 0);

      // Continuous time for smooth soaring hawk interpolation
      const continuousTick =
        curWorld.tick === 0
          ? 0
          : Math.max(0, curWorld.tick - 1) + (isPlayingRef.current ? rawAlpha : easeAlpha);

      // Update camera smoothly toward target
      const cam = camRef.current;
      const mode = cameraModeRef.current;
      if (mode === 'overview') {
        const padX = 48;
        const padY = 66;
        const fitZoom = Math.min(
          1.18,
          Math.max(
            0.46,
            Math.min((cssW - padX) / bounds.w, (cssH - padY) / bounds.h),
          ),
        );
        const lerpRate = Math.min(1, dt * 8);
        cam.x += (bounds.cx - cam.x) * lerpRate;
        cam.y += (bounds.cy - cam.y) * lerpRate;
        cam.zoom += (fitZoom - cam.zoom) * lerpRate;
      } else if (mode === 'follow') {
        const desiredZoom = Math.min(1.25, Math.max(0.75, cssW < 500 ? 0.85 : 1.05));
        const lerpRate = Math.min(1, dt * 7);
        cam.x += (bugIso.x - cam.x) * lerpRate;
        cam.y += (bugIso.y - 12 - cam.y) * lerpRate;
        cam.zoom += (desiredZoom - cam.zoom) * lerpRate;
      }

      // Apply world camera transform
      ctx.save();
      ctx.translate(cssW / 2, cssH / 2 + 8);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const drawKenneyBlock = (gx: number, gy: number, gz: number, sprite: KenneyTileId, alpha = 1) => {
        const img = atlas?.tiles[sprite];
        const p = gridToIso(gx, gy, gz);
        if (img) {
          if (alpha < 1) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(img, p.x - TILE_W / 2, p.y - 32, TILE_W + 0.6, TILE_H + 0.6);
            ctx.restore();
          } else {
            ctx.drawImage(img, p.x - TILE_W / 2, p.y - 32, TILE_W + 0.6, TILE_H + 0.6);
          }
        } else {
          // Graceful vector fallback while sprites finish loading
          ctx.fillStyle = sprite.startsWith('leaf') ? '#4ade80' : '#b45309';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 32);
          ctx.lineTo(p.x + 55, p.y);
          ctx.lineTo(p.x, p.y + 32);
          ctx.lineTo(p.x - 55, p.y);
          ctx.closePath();
          ctx.fill();
        }
      };

      // -----------------------------------------------------------
      // LAYER 0 + LAYER 1: Exact 3D Isometric Painter's Sort
      // Scenery (gz <= -1), lower-terrace decor, & Walkable Deck (gz = 0)
      // Sorted strictly by (gx + gy + gz) so back-terrace flowers/leaves
      // tuck cleanly BEHIND oak branches while front-terrace props stay crisp!
      // -----------------------------------------------------------
      const terrainItems: RenderItem[] = [];

      for (const s of curLevel.scenery) {
        const bob = s.sprite.startsWith('leaf')
          ? Math.sin(timeSec * 1.4 + s.gx * 0.9 + s.gy * 1.3) * 1.4
          : 0;
        terrainItems.push({
          depth: s.gx + s.gy + s.gz,
          subOrder: s.gz * 10,
          draw: (c) => {
            c.save();
            c.translate(0, bob);
            drawKenneyBlock(s.gx, s.gy, s.gz, s.sprite);
            c.restore();
          },
        });
      }

      // Decor props resting on gz = -1 scenery blocks (flowers, mushrooms, acorns)
      for (const d of curLevel.decor) {
        const img = atlas?.props[d.prop];
        if (!img) continue;
        const baseGz = d.gz - 1;
        const p = gridToIso(d.gx, d.gy, baseGz);
        const sc = d.scale ?? 0.9;
        const drawW = TILE_W * sc;
        const drawH = TILE_H * sc;
        const bob = Math.sin(timeSec * 1.4 + d.gx * 0.9 + d.gy * 1.3) * 1.4;
        terrainItems.push({
          depth: d.gx + d.gy + baseGz + 0.02,
          subOrder: baseGz * 10 + 4,
          draw: (c) => {
            c.drawImage(
              img,
              p.x - drawW / 2 + (d.offsetX ?? 0),
              p.y - drawH * 0.72 + (d.offsetY ?? 0) + bob,
              drawW,
              drawH,
            );
          },
        });
      }

      // Walkable deck blocks & flimsy twigs (gz = 0)
      for (const tile of curLevel.deck) {
        if (tile.kind === 'twig_x' || tile.kind === 'twig_y') {
          const isSnapped =
            curWorld.snappedTwig &&
            curWorld.snappedTwig.gx === tile.gx &&
            curWorld.snappedTwig.gy === tile.gy;
          const img = atlas?.props[tile.kind];
          const p = gridToIso(tile.gx, tile.gy, 0);
          terrainItems.push({
            depth: tile.gx + tile.gy,
            subOrder: 5,
            draw: (c) => {
              c.save();
              if (isSnapped) {
                c.translate(p.x, p.y + easeAlpha * easeAlpha * 70);
                c.rotate(easeAlpha * 0.5);
                c.globalAlpha = Math.max(0, 1 - easeAlpha * 1.1);
                c.translate(-p.x, -p.y);
              } else {
                const sway = Math.sin(timeSec * 3.5 + tile.gx + tile.gy) * 1.2;
                c.translate(0, sway);
              }
              if (img) {
                c.drawImage(img, p.x - TILE_W / 2, p.y - 32, TILE_W + 0.6, TILE_H + 0.6);
              }
              c.restore();
            },
          });
        } else {
          const sprite: KenneyTileId =
            tile.tileSprite ?? (tile.kind === 'trunk' ? 'oak_log' : 'oak_branch');
          terrainItems.push({
            depth: tile.gx + tile.gy,
            subOrder: 2,
            draw: () => drawKenneyBlock(tile.gx, tile.gy, 0, sprite),
          });
        }
      }

      terrainItems.sort((a, b) =>
        a.depth !== b.depth ? a.depth - b.depth : a.subOrder - b.subOrder,
      );
      for (const item of terrainItems) item.draw(ctx);

      // -----------------------------------------------------------
      // LAYER 2: Surface Decals, Berry Aura, Live Sensor Cones, Hawk Shadows
      // -----------------------------------------------------------
      // Glowing tile marker under each Berry Sign so player sees the exact trigger tile
      for (const b of curLevel.berrySigns) {
        const bp = gridToIso(b.gx, b.gy, 0);
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.4);
        ctx.save();
        ctx.translate(bp.x, bp.y);
        ctx.scale(1, 0.58);
        ctx.beginPath();
        ctx.arc(0, 0, 32 + pulse * 4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(225, 29, 72, ${0.14 + pulse * 0.09})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(244, 63, 94, ${0.48 + pulse * 0.25})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // Live sensor cones around ladybug
      if (showConesRef.current && curWorld.status !== 'failed') {
        const activeKeys = new Set(
          curLevel.initialBrain.nodes
            .filter((n) => n.kind === 'input' && n.key)
            .map((n) => n.key!),
        );
        drawSensorCones(
          ctx,
          curWorld.ladybug.gx,
          curWorld.ladybug.gy,
          curWorld.ladybug.dir,
          curWorld.sensors,
          activeKeys,
          timeSec,
        );
      }

      // Hawk shadows sweeping across the canopy
      const hawkDraws: {
        shadowX: number;
        shadowY: number;
        angle: number;
      }[] = [];
      for (const hawk of curLevel.hawks) {
        const pos = getHawkPosition(hawk, continuousTick);
        if (!pos.visible) continue;
        const hp = gridToIso(pos.gx, pos.gy, 0);
        const fromIso = gridToIso(hawk.from.gx, hawk.from.gy, 0);
        const toIso = gridToIso(hawk.to.gx, hawk.to.gy, 0);
        const headingAngle = Math.atan2(toIso.y - fromIso.y, toIso.x - fromIso.x);
        drawHawkShadow(ctx, hp.x, hp.y, headingAngle, timeSec);
        hawkDraws.push({ shadowX: hp.x, shadowY: hp.y, angle: headingAngle });
      }

      // -----------------------------------------------------------
      // LAYER 3: Depth-Sorted Surface Entities & Props (gz = 1)
      // -----------------------------------------------------------
      const layer3: RenderItem[] = [];

      // Mossy Oak Stump obstacles sitting squarely on 'stump' tiles
      for (const tile of curLevel.deck) {
        if (tile.kind !== 'stump') continue;
        const img = atlas?.props.oak_stump;
        const p = gridToIso(tile.gx, tile.gy, 0);
        layer3.push({
          depth: tile.gx + tile.gy,
          subOrder: 2,
          draw: (c) => {
            if (img) {
              const drawW = TILE_W * 1.02;
              const drawH = TILE_H * 1.02;
              c.drawImage(img, p.x - drawW / 2, p.y - drawH * 0.73, drawW, drawH);
            }
          },
        });
      }

      // Berry Signposts (tucked gently on the upper-back rim of the branch tile so ladybug walks cleanly past!)
      for (const b of curLevel.berrySigns) {
        const img = atlas?.props.berry_sign;
        const p = gridToIso(b.gx, b.gy, 0);
        layer3.push({
          depth: b.gx + b.gy - 0.35,
          subOrder: 1,
          draw: (c) => {
            if (img) {
              const drawW = TILE_W * 0.84;
              const drawH = TILE_H * 0.84;
              const bob = Math.sin(timeSec * 2.8) * 1.5;
              c.drawImage(img, p.x - drawW / 2 + 24, p.y - drawH * 0.76 - 8 + bob, drawW, drawH);
            }
          },
        });
      }

      // Living Aphids (not yet eaten)
      const eatenSet = new Set(curWorld.eatenAphidIds);
      curLevel.aphids.forEach((aphid, idx) => {
        if (eatenSet.has(aphid.id)) return;
        const ap = gridToIso(aphid.gx, aphid.gy, 0);
        layer3.push({
          depth: aphid.gx + aphid.gy,
          subOrder: 3,
          draw: (c) => drawAphid(c, ap.x, ap.y, timeSec, idx * 1.7),
        });
      });

      // Hero Ladybug!
      layer3.push({
        depth: bugGx + bugGy + 0.05,
        subOrder: 4,
        draw: (c) =>
          drawLadybug(
            c,
            bugIso.x,
            bugIso.y,
            bugDirFloat,
            curWorld.ladybug.action,
            curWorld.ladybug.tucked,
            easeAlpha,
            timeSec,
            curWorld.status === 'won',
          ),
      });

      layer3.sort((a, b) => (a.depth !== b.depth ? a.depth - b.depth : a.subOrder - b.subOrder));
      for (const item of layer3) item.draw(ctx);

      // -----------------------------------------------------------
      // LAYER 4: Particles & High-Altitude Soaring Hawks
      // -----------------------------------------------------------
      const aliveParticles: Particle[] = [];
      for (const pt of particlesRef.current) {
        pt.life += dt;
        if (pt.life >= pt.maxLife) continue;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 170 * dt;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        if (pt.kind === 'sparkle') {
          ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
        } else {
          ctx.rect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.7);
        }
        ctx.fill();
        ctx.restore();
        aliveParticles.push(pt);
      }
      particlesRef.current = aliveParticles;

      // Floating sunlit golden pollen motes across canopy
      for (let i = 0; i < 12; i++) {
        const mx = bounds.cx + Math.sin(timeSec * 0.35 + i * 2.1) * (bounds.w * 0.45);
        const my = bounds.cy + Math.cos(timeSec * 0.28 + i * 1.7) * (bounds.h * 0.38);
        const ma = 0.22 + 0.22 * Math.sin(timeSec * 1.8 + i);
        ctx.fillStyle = `rgba(255, 251, 204, ${ma})`;
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soaring hawks overhead in parallax
      for (const hd of hawkDraws) {
        drawSoaringHawk(ctx, hd.shadowX, hd.shadowY, hd.angle, timeSec);
      }

      ctx.restore(); // end camera transform
      ctx.restore(); // end dpr scale

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Build compact live sensor pills for HUD
  const sensorNodes = useMemo(
    () => level.initialBrain.nodes.filter((n) => n.kind === 'input' && n.key),
    [level],
  );

  return (
    <div
      ref={wrapRef}
      className="iso-stage-wrap"
      data-testid="isometric-stage"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <canvas ref={canvasRef} className="iso-stage-canvas" data-testid="isometric-canvas" />

      {/* Top-Left HUD: Aphid Count, Tick & Live Sensor Pills */}
      <div className="stage-hud-left">
        <div className="hud-chip hud-aphids" data-testid="aphid-counter">
          <span className="hud-dot-aphid" />
          <strong>
            {world.eatenAphidIds.length}/{level.aphids.length}
          </strong>
          <span className="hud-muted hide-sm">Aphids</span>
        </div>
        <div className="hud-chip" data-testid="tick-counter">
          <span className="hud-muted">T</span>
          <strong>{world.tick}</strong>
        </div>
        <div className="hud-sensor-strip hide-sm">
          {sensorNodes.map((sn) => {
            const val = world.sensors[sn.key!] ?? 0;
            return (
              <span
                key={sn.id}
                className={`hud-sensor-pill ${val > 0 ? 'lit' : ''} ${sn.key === 'skyShadow' && val > 0 ? 'warn' : ''} ${sn.key === 'berrySign' && val > 0 ? 'berry' : ''}`}
                title={`${sn.label}: ${val}`}
              >
                <span>{sn.icon}</span>
                <span>{val}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Top-Right HUD: Camera Follow / Full Map, Zoom & Sensor Cones */}
      <div className="stage-hud-right" onPointerDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`hud-btn ${cameraMode === 'follow' ? 'active' : ''}`}
          onClick={toggleCameraMode}
          data-testid="camera-mode-btn"
          title="Toggle Follow Bug / Full Canopy Map"
        >
          {cameraMode === 'follow' ? '🎯' : '🗺'}
          <span className="hide-sm">{cameraMode === 'follow' ? 'Follow' : 'Full Map'}</span>
        </button>
        <button
          type="button"
          className={`hud-btn ${showCones ? 'active' : ''}`}
          onClick={() => setShowCones((v) => !v)}
          data-testid="sensor-cones-btn"
          title="Toggle Live Sensor Cones"
        >
          👁<span className="hide-sm">Cones</span>
        </button>
        <div className="hud-zoom-group">
          <button
            type="button"
            className="hud-btn icon-only"
            onClick={() => adjustZoom(0.84)}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="hud-btn icon-only"
            onClick={() => adjustZoom(1.18)}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>
      </div>

      {/* Bottom contextual status toast */}
      {world.statusMessage && (
        <div
          className={`stage-toast ${world.status === 'failed' ? 'error' : world.status === 'won' ? 'success' : 'info'}`}
          data-testid="stage-status-toast"
        >
          {world.statusMessage}
        </div>
      )}
    </div>
  );
};
