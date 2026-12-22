import {
  CanvasTexture, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, SphereGeometry,
  Sprite, SpriteMaterial, SRGBColorSpace,
} from 'three';
import { CanopyWorldState, GridPoint } from '../game/types';
import { biteTime, contact, lerp, snapTime } from './motion';

function dangerMarker(parent: Object3D) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cc2336';
  ctx.strokeStyle = '#ffdda0';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(48, 48, 43, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = '#fffad7';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.moveTo(30, 30);
  ctx.lineTo(66, 66);
  ctx.moveTo(66, 30);
  ctx.lineTo(30, 66);
  ctx.stroke();
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, depthWrite: false }));
  sprite.renderOrder = 5;
  parent.add(sprite);
  return sprite;
}

function dots(parent: Object3D, amount: number) {
  const mesh = new InstancedMesh(new SphereGeometry(1, 8, 6),
    new MeshBasicMaterial({ color: 0xfff091 }), amount);
  mesh.frustumCulled = false;
  parent.add(mesh);
  const matrix = new Matrix4();
  return {
    mesh,
    put(x: number, y: number, z: number, radius: number) {
      matrix.makeScale(radius, radius, radius).setPosition(x, y, z);
      mesh.setMatrixAt(mesh.count++, matrix);
    },
  };
}

export function effects(parent: Object3D, maxTicks: number) {
  const path = dots(parent, (maxTicks + 4) * 5);
  const sparks = dots(parent, 16);
  const marker = dangerMarker(parent);

  return (world: CanopyWorldState, trail: CanopyWorldState[] | undefined, elapsed: number, tickMs: number,
    time: number, pixelsPerUnit: number) => {
    const end = trail?.at(-1) ?? world;
    const target: GridPoint = contact(end);
    marker.visible = !!end.failReason && end.failReason !== 'timeout' &&
      (!!trail || (end.ladybug.action === 'fall' && elapsed > 660));
    marker.position.set(target.gx, .025, target.gy);
    marker.scale.setScalar(Math.min(.54, Math.max(.28, 21 / pixelsPerUnit)));

    path.mesh.count = 0;
    if (trail) {
      const phase = (time * 3) % 1;
      for (const state of trail) {
        const { prevGx, prevGy, action } = state.ladybug;
        if (action !== 'walk' && action !== 'fall') continue;
        const next = contact(state);
        for (let i = 0; i < 5; i++) {
          const u = (i + phase) / 5;
          path.put(lerp(prevGx, next.gx, u), .034, lerp(prevGy, next.gy, u), .045);
        }
      }
      path.mesh.instanceMatrix.needsUpdate = true;
    }

    sparks.mesh.count = 0;
    const win = world.status === 'won';
    const snap = world.snappedTwig;
    const burst = win || snap || world.ateAphidThisTick || world.berryTriggered;
    const age = (elapsed - (snap ? snapTime : world.ladybug.action === 'walk' ? tickMs * biteTime : 0)) / (win ? 710 : 380);
    if (!burst || age < 0 || age >= 1) return;
    const origin = contact(world);
    sparks.mesh.material.color.setHex(snap ? 0xffad56 : world.berryTriggered ? 0xff5a75 : 0xfff389);
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const distance = (.16 + age * (i % 3 + 3) * .16) * (win ? 1.45 : 1);
      const y = .22 + age * ((i % 4) * .36 + 1.16 - age * 2.06);
      sparks.put(origin.gx + Math.cos(a) * distance, y, origin.gy + Math.sin(a) * distance,
        (.028 + (i % 3) * .014) * (1 - age * age));
    }
    sparks.mesh.instanceMatrix.needsUpdate = true;
  };
}
