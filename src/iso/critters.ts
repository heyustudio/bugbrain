import { DIR_VECTORS, Direction } from '../game/types';
import { dirToScreenAngle, getTopDiamond, gridToIso } from './projection';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'sparkle' | 'crumb' | 'leaf';
}

/**
 * Draws subtle translucent live sensor wedges on the branch deck around the ladybug
 * so players immediately understand what Branch Ahead / L / R / Bump Nose / Berry / Shadow see.
 */
export function drawSensorCones(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  dir: Direction,
  sensors: Record<string, number>,
  activeSensorKeys: Set<string>,
  timeSec: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);

  const drawTileHighlight = (
    tx: number,
    ty: number,
    strength: number,
    mode: 'branch' | 'bump',
  ) => {
    const pt = gridToIso(tx, ty, 0);
    const verts = getTopDiamond(pt.x, pt.y, 7);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();

    if (mode === 'bump') {
      ctx.fillStyle = `rgba(249, 115, 22, ${0.22 + pulse * 0.14})`;
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.fill();
      ctx.stroke();
    } else if (strength >= 2) {
      ctx.fillStyle = `rgba(34, 197, 94, ${0.14 + pulse * 0.08})`;
      ctx.strokeStyle = 'rgba(22, 163, 74, 0.65)';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    } else if (strength === 1) {
      ctx.fillStyle = `rgba(245, 158, 11, ${0.18 + pulse * 0.1})`;
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.8)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1.4;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  const fwd = DIR_VECTORS[dir];
  const leftVec = DIR_VECTORS[((dir + 3) % 4) as Direction];
  const rightVec = DIR_VECTORS[((dir + 1) % 4) as Direction];

  if (activeSensorKeys.has('branchAhead')) {
    drawTileHighlight(gx + fwd.dx, gy + fwd.dy, sensors.branchAhead ?? 0, 'branch');
  }
  if (activeSensorKeys.has('branchL')) {
    drawTileHighlight(gx + leftVec.dx, gy + leftVec.dy, sensors.branchL ?? 0, 'branch');
  }
  if (activeSensorKeys.has('branchR')) {
    drawTileHighlight(gx + rightVec.dx, gy + rightVec.dy, sensors.branchR ?? 0, 'branch');
  }
  if (activeSensorKeys.has('bumpNose') && (sensors.bumpNose ?? 0) >= 1) {
    drawTileHighlight(gx + fwd.dx, gy + fwd.dy, 1, 'bump');
  }

  // Subtle translucent cone radiating from ladybug toward forward tile
  const origin = gridToIso(gx, gy, 0);
  const angle = dirToScreenAngle(dir);
  ctx.save();
  ctx.translate(origin.x, origin.y - 2);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 36, angle - 0.38, angle + 0.38);
  ctx.closePath();
  const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 36);
  const coneColor =
    (sensors.skyShadow ?? 0) >= 1
      ? 'rgba(139, 92, 246, 0.28)'
      : (sensors.bumpNose ?? 0) >= 1
        ? 'rgba(249, 115, 22, 0.26)'
        : (sensors.branchAhead ?? 2) >= 2
          ? 'rgba(34, 197, 94, 0.22)'
          : 'rgba(245, 158, 11, 0.25)';
  grad.addColorStop(0, coneColor);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Berry Sign glowing halo when standing on berry sign
  if (activeSensorKeys.has('berrySign') && (sensors.berrySign ?? 0) >= 1) {
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(1, 0.58);
    ctx.beginPath();
    ctx.arc(0, 0, 34 + pulse * 6, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(225, 29, 72, ${0.55 + pulse * 0.3})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draws an adorable glossy pear-green Aphid bobbing gently on the branch.
 */
export function drawAphid(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  timeSec: number,
  phaseSeed: number,
): void {
  const bob = Math.sin(timeSec * 3.8 + phaseSeed) * 2.2;
  const wiggle = Math.sin(timeSec * 6.5 + phaseSeed * 2) * 0.14;

  ctx.save();
  ctx.translate(screenX, screenY - 6 + bob);

  // Soft contact shadow
  ctx.fillStyle = 'rgba(30, 52, 24, 0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 7 - bob * 0.4, 12, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny pale legs
  ctx.strokeStyle = '#5c9c24';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (const lx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(lx, 2);
      ctx.lineTo(lx + side * 3, 6.5);
      ctx.stroke();
    }
  }

  // Plump glowing pear-green translucent body
  const bodyGrad = ctx.createRadialGradient(-4, -8, 2, 0, -3, 14);
  bodyGrad.addColorStop(0, '#f3ff9e');
  bodyGrad.addColorStop(0.5, '#a8e838');
  bodyGrad.addColorStop(1, '#5ca818');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#3f7610';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -3, 11.5, 9.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glossy dewdrop highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-4, -7.5, 4.2, 2.3, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Cute antennae wiggling
  ctx.strokeStyle = '#7ac924';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(4, -9);
  ctx.quadraticCurveTo(9, -17, 11 + wiggle * 10, -15);
  ctx.moveTo(-1, -10);
  ctx.quadraticCurveTo(2, -18, 5 - wiggle * 8, -17);
  ctx.stroke();

  // Antennae glowing tips
  ctx.fillStyle = '#f8ffad';
  ctx.beginPath();
  ctx.arc(11 + wiggle * 10, -15, 2, 0, Math.PI * 2);
  ctx.arc(5 - wiggle * 8, -17, 2, 0, Math.PI * 2);
  ctx.fill();

  // Expressive little eyes
  ctx.fillStyle = '#1f2d12';
  ctx.beginPath();
  ctx.arc(5.5, -3.5, 1.8, 0, Math.PI * 2);
  ctx.arc(9.2, -2.6, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(5.9, -4.1, 0.65, 0, Math.PI * 2);
  ctx.arc(9.5, -3.1, 0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws our expressive, articulated 2.5D Ladybug hero!
 */
export function drawLadybug(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  dirFloat: number,
  action: 'idle' | 'walk' | 'turnL' | 'turnR' | 'bonk' | 'freeze' | 'fall' | 'caught',
  tucked: boolean,
  stepAlpha: number,
  timeSec: number,
  celebrating: boolean,
): void {
  const angle = dirToScreenAngle(dirFloat);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  // Compute kinetic animation offsets
  let liftY = 0;
  let wobbleRot = 0;
  let scaleX = 1;
  let scaleY = 1;
  let fallDrop = 0;

  if (action === 'walk') {
    liftY = Math.abs(Math.sin(stepAlpha * Math.PI * 2)) * 3.2;
    wobbleRot = Math.sin(stepAlpha * Math.PI * 2) * 0.06;
  } else if (action === 'turnL' || action === 'turnR') {
    liftY = Math.sin(stepAlpha * Math.PI) * 3.5;
  } else if (action === 'bonk') {
    const recoil = Math.sin(stepAlpha * Math.PI);
    liftY = recoil * 2;
    scaleX = 1 - recoil * 0.12;
    scaleY = 1 + recoil * 0.1;
  } else if (action === 'fall') {
    fallDrop = stepAlpha * stepAlpha * 115;
    wobbleRot = stepAlpha * 3.8;
  } else if (action === 'caught') {
    liftY = Math.sin(stepAlpha * Math.PI) * 14;
    wobbleRot = Math.sin(stepAlpha * Math.PI * 4) * 0.18;
  } else if (celebrating) {
    liftY = Math.abs(Math.sin(timeSec * 7.5)) * 7.5;
  } else {
    // Gentle breathing idle
    scaleY = 1 + Math.sin(timeSec * 3.2) * 0.025;
  }

  if (tucked) {
    scaleX = 1.08;
    scaleY = 0.84;
    liftY = -2;
  }

  ctx.save();
  ctx.translate(screenX, screenY - 6 + fallDrop);

  // Ground contact shadow (fades out when falling)
  if (action !== 'fall' || stepAlpha < 0.35) {
    const shadowAlpha = action === 'fall' ? (1 - stepAlpha * 2.5) * 0.3 : 0.34;
    ctx.fillStyle = `rgba(38, 26, 16, ${Math.max(0, shadowAlpha)})`;
    ctx.beginPath();
    ctx.ellipse(0, 6, tucked ? 21 : 19, tucked ? 11.5 : 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stealth emerald shield shimmer when safely frozen under hawk shadow
  if (tucked) {
    const p = 0.5 + 0.5 * Math.sin(timeSec * 6);
    ctx.save();
    ctx.scale(1, 0.58);
    ctx.beginPath();
    ctx.arc(0, 4, 27 + p * 3, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(52, 211, 153, ${0.65 + p * 0.25})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  ctx.translate(0, -liftY);
  ctx.rotate(wobbleRot);
  ctx.scale(scaleX, scaleY);

  // Articulated 6 scurrying legs
  if (!tucked) {
    const legSwing =
      action === 'walk'
        ? Math.sin(stepAlpha * Math.PI * 4) * 4.5
        : action === 'turnL' || action === 'turnR'
          ? Math.sin(stepAlpha * Math.PI * 3) * 3.5
          : Math.sin(timeSec * 2) * 0.6;

    ctx.strokeStyle = '#231c1a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const perpX = -sinA;
    const perpY = cosA * 0.62;

    for (let i = -1; i <= 1; i++) {
      for (const side of [-1, 1]) {
        const phase = (i + (side > 0 ? 1 : 0)) % 2 === 0 ? legSwing : -legSwing;
        const bx = cosA * (i * 8) + perpX * (side * 10);
        const by = sinA * (i * 5) + perpY * (side * 8) + 2;
        const fx = bx + perpX * (side * 8) + cosA * phase;
        const fy = by + perpY * (side * 6) + 3.5 + sinA * phase * 0.4;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(fx, fy);
        ctx.stroke();
      }
    }
  }

  // Head position (ahead along facing vector)
  const headX = cosA * 15;
  const headY = sinA * 8.5 - 3;
  const drawHeadBehind = sinA < -0.15;

  const drawHead = () => {
    ctx.save();
    ctx.translate(headX, headY);

    // Glossy dark head sphere
    const hGrad = ctx.createRadialGradient(-2, -3, 1, 0, 0, 10);
    hGrad.addColorStop(0, '#4c4648');
    hGrad.addColorStop(0.55, '#262124');
    hGrad.addColorStop(1, '#120f11');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
    ctx.fill();

    // Cute bobbing antennae
    const antBob = Math.sin(timeSec * 5.2) * 1.4;
    ctx.strokeStyle = '#231c1a';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    const aBaseX = cosA * 4;
    const aBaseY = sinA * 2 - 4;
    const sideX = -sinA * 4.5;
    const sideY = cosA * 2.4;

    for (const s of [-1, 1]) {
      const tipX = aBaseX + cosA * 8 + sideX * s * 1.3;
      const tipY = aBaseY + sinA * 4 - 6 + antBob * s + sideY * s;
      ctx.beginPath();
      ctx.moveTo(aBaseX + sideX * s * 0.4, aBaseY);
      ctx.quadraticCurveTo(aBaseX + cosA * 5 + sideX * s, aBaseY - 6, tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = '#262124';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive eyes (periodic blink!)
    const blinking = Math.sin(timeSec * 1.4) > 0.965 && action === 'idle';
    const eyeCenterX = cosA * 5.2;
    const eyeCenterY = sinA * 2.6 - 0.5;
    const eyeSepX = -sinA * 3.8;
    const eyeSepY = cosA * 2.0;

    for (const s of [-1, 1]) {
      const ex = eyeCenterX + eyeSepX * s;
      const ey = eyeCenterY + eyeSepY * s;
      if (blinking) {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ex - 2, ey);
        ctx.lineTo(ex + 2, ey);
        ctx.stroke();
      } else {
        const eyeR = action === 'caught' || action === 'fall' ? 3.5 : 2.9;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#181416';
        ctx.beginPath();
        ctx.arc(ex + cosA * 0.9, ey + sinA * 0.6, eyeR * 0.55, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + cosA * 0.4 - 0.6, ey - 0.9, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  };

  if (drawHeadBehind) drawHead();

  // Domed glossy crimson carapace!
  ctx.save();
  ctx.translate(-cosA * 2, -sinA * 1 - 8);

  // Dark underside rim
  ctx.fillStyle = '#291716';
  ctx.beginPath();
  ctx.ellipse(0, 7, 17.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Plump glossy red shell dome
  const shellGrad = ctx.createRadialGradient(-6, -8, 2, 0, 0, 21);
  shellGrad.addColorStop(0, '#ff6b57');
  shellGrad.addColorStop(0.38, '#ef2d25');
  shellGrad.addColorStop(0.82, '#c5161c');
  shellGrad.addColorStop(1, '#7d0d14');

  ctx.fillStyle = shellGrad;
  ctx.strokeStyle = '#4e0d10';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17.5, 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Center wing-case seam oriented along heading
  ctx.strokeStyle = 'rgba(42, 12, 14, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-cosA * 14, -sinA * 8);
  ctx.quadraticCurveTo(0, -5, cosA * 12, sinA * 6);
  ctx.stroke();

  // 7 iconic black ladybug spots placed in local carapace coordinates
  const sideX = -sinA;
  const sideY = cosA * 0.65;
  const spotCoords: [number, number, number][] = [
    [0, 0, 3.2], // center scutellum spot
    [6, 7.5, 3.0],
    [6, -7.5, 3.0],
    [-2, 10.5, 3.1],
    [-2, -10.5, 3.1],
    [-9.5, 5.5, 2.7],
    [-9.5, -5.5, 2.7],
  ];
  ctx.fillStyle = '#1f181a';
  for (const [fwdOff, sideOff, r] of spotCoords) {
    const sx = cosA * fwdOff * 0.9 + sideX * sideOff;
    const sy = sinA * fwdOff * 0.55 + sideY * sideOff - 2;
    if (sx * sx / 280 + sy * sy / 190 < 0.92) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.82, angle * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ceramic toy specular gleam highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-5.5, -7.5, 6.2, 3.1, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.arc(3.5, -9, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (!drawHeadBehind) drawHead();

  ctx.restore();
}

/**
 * Draws the dark sweeping Hawk shadow on the canopy branch deck (Layer 2).
 */
export function drawHawkShadow(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  headingAngle: number,
  timeSec: number,
): void {
  const flap = 0.92 + 0.1 * Math.sin(timeSec * 6.5);

  ctx.save();
  ctx.translate(screenX, screenY);

  // Subtle dashed danger perimeter on ground so shadow radius is crystal-clear
  ctx.save();
  ctx.scale(1, 0.58);
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 27, 56, 0.13)';
  ctx.fill();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = 'rgba(76, 29, 149, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Sleek wide-winged raptor silhouette shadow
  ctx.rotate(headingAngle);
  ctx.scale(1, flap);
  ctx.fillStyle = 'rgba(22, 24, 48, 0.36)';
  ctx.beginPath();
  // Head & hooked beak (+x forward)
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(22, 5, 13, 6);
  // Sweeping right wing (arched forward edge, wide feathered tip, scalloped trailing edge)
  ctx.quadraticCurveTo(15, 28, 4, 58);
  ctx.lineTo(-4, 55);
  ctx.lineTo(-2, 48);
  ctx.lineTo(-9, 44);
  ctx.quadraticCurveTo(-13, 24, -14, 7);
  // Fanned tail feathers
  ctx.lineTo(-34, 15);
  ctx.quadraticCurveTo(-40, 0, -34, -15);
  ctx.lineTo(-14, -7);
  // Sweeping left wing (mirrored)
  ctx.quadraticCurveTo(-13, -24, -9, -44);
  ctx.lineTo(-2, -48);
  ctx.lineTo(-4, -55);
  ctx.lineTo(4, -58);
  ctx.quadraticCurveTo(15, -28, 13, -6);
  ctx.quadraticCurveTo(22, -5, 30, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draws the stylized soaring Hawk high above the canopy in parallax (Layer 4).
 */
export function drawSoaringHawk(
  ctx: CanvasRenderingContext2D,
  shadowX: number,
  shadowY: number,
  headingAngle: number,
  timeSec: number,
): void {
  const flap = Math.sin(timeSec * 6.5);
  // Sun shines from top-left, so hawk glides cleanly up-left of its ground shadow inside frame!
  const x = shadowX - 36;
  const y = shadowY - 76 + flap * 5;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(headingAngle);

  const wingSpan = 52 + flap * 6;

  // Fanned chestnut tail feathers with dark band
  ctx.fillStyle = '#9a4c26';
  ctx.strokeStyle = '#5c2a12';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-32, -13);
  ctx.quadraticCurveTo(-37, 0, -32, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Broad arched raptor wings with distinct primary feather tips
  const wingGrad = ctx.createLinearGradient(-15, -wingSpan, 15, wingSpan);
  wingGrad.addColorStop(0, '#693116');
  wingGrad.addColorStop(0.5, '#c06d38');
  wingGrad.addColorStop(1, '#693116');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  // Right wing
  ctx.quadraticCurveTo(16, wingSpan * 0.52, 4, wingSpan);
  ctx.lineTo(-3, wingSpan * 0.94);
  ctx.lineTo(-1, wingSpan * 0.82);
  ctx.lineTo(-8, wingSpan * 0.76);
  ctx.quadraticCurveTo(-13, wingSpan * 0.36, -14, 8);
  ctx.lineTo(-14, -8);
  // Left wing
  ctx.quadraticCurveTo(-13, -wingSpan * 0.36, -8, -wingSpan * 0.76);
  ctx.lineTo(-1, -wingSpan * 0.82);
  ctx.lineTo(-3, -wingSpan * 0.94);
  ctx.lineTo(4, -wingSpan);
  ctx.quadraticCurveTo(16, -wingSpan * 0.52, 14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm cream belly / torso
  ctx.fillStyle = '#faecd0';
  ctx.beginPath();
  ctx.ellipse(2, 0, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head & golden hooked beak
  ctx.fillStyle = '#6c3419';
  ctx.beginPath();
  ctx.arc(16, 0, 6.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(21, -3);
  ctx.lineTo(31, 0);
  ctx.lineTo(21, 3);
  ctx.closePath();
  ctx.fill();

  // Sharp hawk eyes
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(18, -3.1, 1.7, 0, Math.PI * 2);
  ctx.arc(18, 3.1, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(18.6, -3.1, 0.85, 0, Math.PI * 2);
  ctx.arc(18.6, 3.1, 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
