import { ConeGeometry, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { getHawkPosition } from '../game/simulator';
import { CanopyWorldState, HawkPatrol } from '../game/types';
import { flat, group, oval, paint, part, rod } from './shapes';
import { lerp, smooth } from './motion';
import type { View } from './projection';
import type { SwoopPose } from './swoop';

const shadowFeather = .08;

// Project the patrol's actual detection radius onto the walking surface.
// The shader shades the wood only, never empty space under the branch.
export function shadowOnWood(material: MeshStandardMaterial, patrols: HawkPatrol[]) {
  const shadows = patrols.map(() => new Vector3(0, 0, -1));
  if (shadows.length) {
    material.onBeforeCompile = shader => {
      shader.uniforms.patrols = { value: shadows };
      shader.vertexShader = 'varying vec2 ground;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n ground = (modelMatrix * vec4(position, 1.)).xz;');
      shader.fragmentShader = `varying vec2 ground;
        uniform vec3 patrols[${shadows.length}];
        ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          for (int i = 0; i < ${shadows.length}; i++) {
            vec3 bird = patrols[i];
            float lit = smoothstep(bird.z - .12, bird.z + ${shadowFeather}, distance(ground, bird.xy));
            diffuseColor.rgb *= mix(vec3(.21, .29, .61), vec3(1.), lit);
          }`);
    };
  }
  return shadows;
}

export function owl(parent: Object3D, patrol: HawkPatrol, shadow: Vector3,
  overlaps: (x: number, z: number, radius: number) => boolean) {
  let announcedPass: number | undefined;
  let lastClock = 0;
  const root = group(parent);
  const facing = -Math.atan2(patrol.to.gy - patrol.from.gy, patrol.to.gx - patrol.from.gx);
  root.rotation.order = 'YXZ';
  root.rotation.y = facing;
  const russet = paint(0x994123);
  const umber = paint(0x572537);
  const buff = paint(0xe58d4c);
  const cream = paint(0xffebbd);
  const black = paint(0x1a0d26, .26);
  const yellow = paint(0xffaa16);
  const glint = flat(0xfffbe7);

  oval(root, russet, -.08, .036, 0, .48, .31, .293, 24);
  oval(root, cream, .086, -.043, 0, .324, .263, .259, 20);
  const head = group(root, .233, .18, 0);
  oval(head, russet, 0, 0, 0, .305, .327, .387, 28);
  const beak = part(head, new ConeGeometry(.075, .17, 12), yellow, .345, -.099);
  beak.rotation.z = -2.68;
  for (let i = -2; i <= 2; i++) {
    const tail = oval(root, i % 2 ? russet : umber, -.524, .027, i * .064, .3, .036, .087, 12);
    tail.rotation.y = i * .142;
  }

  const halves = [-1, 1].map(sign => {
    const tuft = part(head, new ConeGeometry(.124, .298, 12), russet, .004, .262, sign * .254);
    tuft.rotation.x = sign * .56;
    tuft.rotation.z = .26;
    oval(head, cream, .218, .01, sign * .149, .106, .212, .183, 20);
    const eye = group(head, .309, .042, sign * .152);
    eye.rotation.y = -.23 * sign;
    oval(eye, yellow, 0, 0, 0, .041, .133, .129, 24);
    oval(eye, black, .024, -.007, -.007 * sign, .057, .108, .101, 24);
    oval(eye, glint, .078, .036, .022, .025, .032, .033);
    const brow = oval(head, umber, .277, .186, sign * .171, .064, .042, .179);
    const leg = group(root, .05, -.169, sign * .127);
    oval(leg, yellow, 0, -.113, 0, .048, .117, .054);
    for (const i of [-1, 0, 1]) {
      const toe = new Vector3(.125 - .024 * Math.abs(i), -.216, .059 * i);
      rod(leg, yellow, new Vector3(0, -.18, 0), toe, .032);
      oval(leg, umber, toe.x, toe.y - .027, toe.z, .022, .042, .023);
    }
    const arm = group(root, -.094, .11, sign * .218);
    oval(arm, russet, -.008, .015, sign * .213, .278, .105, .381);
    const wrist = group(arm, .013, 0, sign * .37);
    for (let i = 0; i < 6; i++) {
      const x = .185 - i * .101;
      const reach = .441 - i * .031;
      for (const [j, material] of [umber, cream, buff].entries()) {
        const feather = oval(wrist, material, x - .054, .016 + j * .017,
          sign * (reach - .085 * j), .079, .037, reach + .073 - .055 * j, 12);
        feather.rotation.y = -sign * (.22 + i * .049);
      }
    }
    oval(wrist, russet, .037, .064, sign * .136, .221, .077, .367);
    return { sign, eye, brow, leg, arm, wrist };
  });
  root.traverse(child => { if (child instanceof Mesh) child.castShadow = false; });

  return (world: CanopyWorldState, t: number, pose: SwoopPose, view: View) => {
    const clock = Math.max(0, world.tick - 1 + (world.ladybug.action === 'caught' ? 0 : t));
    const rewinding = clock < lastClock;
    if (rewinding) announcedPass = undefined;
    lastClock = clock;
    const pos = getHawkPosition(patrol, clock);
    const active = pose?.patrol === patrol ? pose : undefined;
    const { strike = 0, warning = 0, lift = 0, miss = 0, caught = false } = active ?? {};
    root.visible = pos.visible || strike > 0;
    shadow.set(pos.gx, pos.gy, pos.visible ? patrol.shadowRadius : -1);
    if (!root.visible) return false;

    // The patrol loops only after the entire wingspan clears the camera.
    // Project the flight path so the same arc works on tall and wide screens.
    const above = (view.project(pos).y / view.unit + 1.8) / Math.cos(view.elevation);
    const climb = smooth((pos.progress - .75) / .23);
    const flight = lerp(1.48, above, 1 - smooth(pos.progress / .2) + climb);
    const target = world.ladybug;
    const height = caught ? 1 + lift : 1.1;
    root.position.set(lerp(pos.gx, target.gx - .2 * Math.cos(facing), strike),
      lerp(flight, height, strike) + .25 * miss,
      lerp(pos.gy, target.gy + .2 * Math.sin(facing), strike));

    const phase = (clock + (active?.caught ? 2 * active.t : 0)) * 5.6;
    const wingbeat = Math.sin(phase);
    const flare = strike * (1 - (active?.carry ?? 0));
    root.rotation.z = -.28 * Math.sin(strike * Math.PI) + .12 * miss + .28 * Math.sin(climb * Math.PI) * (1 - strike);
    root.rotation.x = .15 * Math.cos(pos.progress * 9) * (1 - strike);
    head.rotation.z = -.08 - .33 * warning + .12 * miss;
    head.rotation.x = .12 * miss;
    for (const { sign, eye, brow, leg, arm, wrist } of halves) {
      brow.rotation.x = sign * (-.32 + .8 * miss);
      eye.scale.y = 1 - .32 * warning + .17 * miss;
      leg.rotation.z = lerp(-1.04, .15, strike);
      arm.rotation.x = -sign * (.14 + .43 * wingbeat * (1 - flare) + .61 * flare - .4 * miss);
      wrist.rotation.x = sign * (.24 + .32 * Math.cos(phase) + .14 * strike);
    }
    // A sweep can cross several gaps. Hoot on its first patch of wood.
    const pass = Math.floor((clock + patrol.phaseOffset) / patrol.periodTicks);
    if (pass !== announcedPass && pos.visible && overlaps(pos.gx, pos.gy, patrol.shadowRadius + shadowFeather)) {
      announcedPass = pass;
      return !rewinding;
    }
    return false;
  };
}
