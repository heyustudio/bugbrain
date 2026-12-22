import {
  CatmullRomCurve3, Material, Object3D, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { CanopyWorldState, GridPoint } from '../game/types';
import { expressionMap, wingCases } from './face';
import { clamp01, footPhase, lerp, movement, smooth } from './motion';
import { bone, group, oval, paint, part } from './shapes';
import type { SwoopPose } from './swoop';

const up = new Vector3(0, 1, 0);
const size = .347;

function feelers(head: Object3D, material: Material, small = false) {
  const stalks = [-1, 1].map(side => {
    const root = group(head, .18, .49, .255 * side);
    const tip = new Vector3(.31, .69, .24 * side);
    const stem = new CatmullRomCurve3([
      new Vector3(), new Vector3(.07, .4, .067 * side), new Vector3(.2, .614, .173 * side), tip,
    ]);
    part(root, new TubeGeometry(stem, 10, small ? .031 : .044, 7, false), material);
    oval(root, material, tip.x, tip.y, tip.z, small ? .062 : .119);
    return root;
  });
  return (time: number, tilt: number) => {
    stalks.forEach((stalk, i) => {
      stalk.rotation.z = tilt + .083 * Math.sin(3.5 * time + 1.3 * i);
      stalk.rotation.x = .105 * Math.sin(5.2 * time + 2.5 * i);
    });
  };
}

type HeightAt = (x: number, z: number) => number | undefined;

function legs(root: Object3D, material: Material, heightAt: HeightAt) {
  const joints = Array.from({ length: 6 }, (_, index) => {
    const row = index % 3, side = index < 3 ? -1 : 1;
    return {
      row, side, tripod: index % 2, thigh: bone(root, material, .031), shin: bone(root, material, .038),
      foot: oval(root, material, 0, 0, 0, .058, .036, .046, 10),
      base: new Vector3(.215 - row * .219, .19, side * .145),
      rest: new Vector3(.305 - row * .312, .036, side * (row === 1 ? .329 : .254)),
    };
  });

  return (world: CanopyWorldState, motion: ReturnType<typeof movement>, pose: SwoopPose,
    cheer: number, step: boolean) => {
    const { ladybug: bug } = world;
    const { duck = 0, carry = 0, t = 0 } = pose ?? {};
    const { x, z, stride, heading, turn, rotation, startHeading, destination, drop } = motion;
    for (const leg of joints) {
      const { lift, travel } = step ? footPhase(stride, leg.tripod, turn ? 4 : 6) : { lift: 0, travel: 1 };
      const angle = startHeading + travel * rotation;
      const foot = leg.foot.position.copy(leg.rest).applyAxisAngle(up, angle);
      foot.x += lerp(bug.prevGx, destination.gx, travel) - x;
      foot.z += lerp(bug.prevGy, destination.gy, travel) - z;
      const height = drop || carry ? undefined : heightAt(foot.x + x, foot.z + z);
      if (height !== undefined) foot.y += height - root.position.y;
      foot.applyAxisAngle(up, -heading);
      foot.y += lift * .084 + (leg.row === 0 ? cheer * .22 : 0);
      if (carry) {
        foot.y -= (.08 + .06 * Math.sin(t * 35 + leg.row * 2)) * carry;
        foot.x += .074 * Math.sin(t * 29 + leg.side) * carry;
      }
      if (world.snappedTwig) {
        // Close each foot around the twig when it leaves the wide surface.
        // Use its own travel so a planted foot stays pinned.
        const grip = smooth((travel + leg.rest.x - .29) / .25);
        foot.z = lerp(foot.z, leg.side * .051, grip);
        foot.x -= grip * Math.max(0, leg.rest.x - .18);
        foot.y -= grip * (foot.x * Math.sin(motion.breakAngle) + .015);
      }
      if (drop) {
        foot.lerp(leg.rest, smooth(drop * 3));
        foot.y += .07 * Math.sin(drop * 14 + leg.row);
        foot.z *= 1 + drop * .23;
      }
      const joint = leg.base.clone();
      joint.y -= duck * .068;
      const knee = joint.clone().lerp(foot, .56);
      knee.y += .053 + lift * .035;
      knee.z += leg.side * .041;
      leg.thigh(joint, knee);
      leg.shin(knee, foot);
    }
  };
}

export function ladybug(parent: Object3D, heightAt: HeightAt) {
  const root = group(parent);
  const shell = group(root);
  shell.scale.setScalar(size);
  const navy = paint(0x281e34, .39);
  const black = paint(0x251829, .32);
  const gait = legs(root, navy, heightAt);
  oval(shell, navy, -.075, .576, 0, 1.083, .335, .91, 24);
  const dome = part(shell, new SphereGeometry(1, 48, 26, 0, 2 * Math.PI, 0, 1.675), wingCases(), -.275, .71, 0);
  dome.scale.set(1.06, 1.105, 1.017);
  const head = group(shell, .68, .873, 0);
  const face = expressionMap();
  oval(head, face.material, 0, 0, 0, .685, .748, .82, 40);
  const antennae = feelers(head, black);

  return (world: CanopyWorldState, m: ReturnType<typeof movement>, pose: SwoopPose,
    elapsed: number, tickMs: number, time: number, still: boolean, yaw: number, elevation: number) => {
    const bug = world.ladybug;
    const { x, y, z, heading, t, turn, bonk, drop } = m;
    const walking = bug.action === 'walk' || bug.action === 'fall';
    const alive = world.status !== 'failed';
    const caught = bug.action === 'caught';
    const { duck: tuck = 0, lift = 0, warning = 0 } = pose ?? {};
    const eating = world.ateAphidThisTick;
    const bite = eating ? smooth((t - .28) * 3) * smooth((1 - t) * 3) : 0;
    const cheer = world.status === 'won' ? smooth((elapsed - (walking ? tickMs * .68 : 0)) / 165) : 0;
    const blink = !still && alive && (time % 4.7 < .116 || time % 7.4 < .09);
    const startle = caught || (bug.action === 'fall' && t > .24);
    const look = !still && alive && !walking && !turn ? Math.sin(time * 1.82) : 0;

    root.visible = drop < 1;
    const lip = world.failReason === 'fall' ? heightAt(x, z) ?? -.27 : 0;
    root.position.set(x, y + lip + lift, z);
    root.rotation.order = 'YXZ';
    root.rotation.y = heading;
    root.rotation.x = .13 * lift * Math.sin(21 * (pose?.t ?? 0));
    shell.position.set(bonk * .041, -.028 - .067 * tuck - .026 * bite + .035 * cheer, 0);
    shell.rotation.z = -.073 * bite - .14 * bonk - .91 * smooth(drop * 2) + .12 * cheer - Math.min(.084, m.breakAngle);
    shell.rotation.x = turn * -.11 * Math.sin(t * Math.PI);
    head.position.set(.68 - tuck * .19, .875 - .092 * bite - .19 * tuck + .04 * cheer, 0);
    const viewer = yaw - Math.PI / 2 - heading;
    const glance = Math.sin(viewer) * smooth(Math.cos(viewer) * 2.4);
    head.rotation.order = 'YXZ';
    head.rotation.y = glance * (.55 - bite * .3) - .058 * look + .28 * turn * Math.sin(t * Math.PI);
    head.rotation.z = .15 + .5 * elevation + .126 * Number(startle) + .21 * cheer - .16 * bite + .028 * look
      + .36 * warning - .26 * lift - .27 * tuck;
    const expression = cheer > .25 ? 'grin' : tuck ? 'hide' : startle || (warning > .6 && !eating) ? 'surprise' :
      bonk > .25 ? 'brace' : eating && t > .36 ? t < .72 ? 'bite' : 'chew' : blink ? 'blink' : 'look';
    face.set(expression);
    antennae(time, tuck * 1.28 - bonk * .55 + (startle ? .32 : 0) - bite * .3);
    gait(world, m, pose, cheer, walking || !!turn);
  };
}

export function aphid(parent: Object3D, p: GridPoint, index: number) {
  const root = group(parent, p.gx, 0, p.gy);
  root.scale.setScalar(.211);
  const lime = paint(0xb7ed16, .315);
  const gold = paint(0xf2af16);
  const face = expressionMap(true);
  const body = group(root, 0, .571, 0);
  for (let i = 0; i < 4; i++) {
    const r = .647 - .092 * i;
    oval(body, lime, .125 - i * .327, .1 + i * .044, 0, .49, r, r, 20);
  }
  const head = group(body, .727, .125, 0);
  oval(head, face.material, 0, 0, 0, .555, .614, .645, 24);
  const antennae = feelers(head, gold, true);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const leg = oval(root, gold, .591 - .585 * i, .235, sign * .4, .124, .27, .11, 10);
      leg.rotation.x = -sign * .4;
    }
  }
  return (ruby: GridPoint, time: number, hidden: boolean, yaw: number, elevation: number) => {
    root.visible = !hidden;
    if (hidden) return;
    const phase = time + index * .67;
    const dx = ruby.gx - p.gx, dz = ruby.gy - p.gy;
    const close = clamp01(1.46 - Math.hypot(dx, dz));
    // Keep the six contact points planted. Only the head and feelers
    // pivot when an aphid looks up from feeding.
    root.rotation.y = yaw - Math.PI / 2 - .99;
    head.rotation.order = 'YXZ';
    head.rotation.z = .13 + elevation * .6 + close * .18 + .105 * Math.sin(phase * 2.44);
    head.rotation.y = .43 + .107 * Math.sin(phase * 1.56);
    antennae(phase * 1.4, -.22 + close * .32);
    face.set(phase % 3.78 < .136 ? 'blink' : 'look');
  };
}
