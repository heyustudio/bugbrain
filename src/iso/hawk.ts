import { ConeGeometry, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { getHawkPosition } from '../game/simulator';
import { HawkPatrol } from '../game/types';
import { flat, group, oval, paint, part } from './shapes';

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
            float lit = smoothstep(bird.z - .12, bird.z + .08, distance(ground, bird.xy));
            diffuseColor.rgb *= mix(vec3(.21, .29, .61), vec3(1.), lit);
          }`);
    };
  }
  return shadows;
}

export function hawk(parent: Object3D, patrol: HawkPatrol, shadow: Vector3) {
  const root = group(parent);
  root.rotation.y = -Math.atan2(patrol.to.gy - patrol.from.gy, patrol.to.gx - patrol.from.gx);
  const russet = paint(0xab4725);
  const dark = paint(0x552433);
  const cream = paint(0xffedbc);
  const black = paint(0x210e23);
  const yellow = paint(0xffa315);
  oval(root, cream, .032, .015, 0, .414, .18, .16);
  oval(root, russet, -.015, .074, 0, .442, .165, .193);
  oval(root, russet, .306, .077, 0, .202, .207, .195);
  for (let i = -2; i <= 2; i++) {
    const tail = oval(root, i % 2 ? russet : dark, -.466, .066, i * .047, .254, .038, .072, 12);
    tail.rotation.y = i * .153;
  }
  const wings = [-1, 1].map(sign => {
    oval(root, cream, .418, .082, sign * .115, .084, .08, .066);
    oval(root, black, .468, .084, sign * .137, .044);
    oval(root, flat(0xffffff), .491, .104, sign * .158, .014);
    oval(root, dark, .449, .157, sign * .091, .054, .027, .13).rotation.x = -sign * .5;
    const wing = group(root, 0, .067, sign * .12);
    for (let i = 0; i < 6; i++) {
      const x = .17 - i * .093;
      const z = .44 - .023 * i;
      oval(wing, dark, x - .09, .02, sign * (z + .145), .091, .045, z + .034, 12).rotation.y = -sign * (.14 + i * .041);
      oval(wing, cream, x - .056, .042, sign * (z + .06), .085, .045, z - .045, 12).rotation.y = -sign * .17;
      oval(wing, russet, x, .05, sign * (z - .052), .121, .055, z, 12).rotation.y = -sign * .13;
    }
    oval(wing, russet, .02, .08, sign * .228, .258, .083, .532);
    return wing;
  });
  const beak = part(root, new ConeGeometry(.098, .22, 12), yellow, .526, .007, 0);
  beak.rotation.z = -2;
  root.traverse(child => { if (child instanceof Mesh) child.castShadow = false; });

  return (tick: number) => {
    const pos = getHawkPosition(patrol, tick);
    root.visible = pos.visible;
    shadow.set(pos.gx, pos.gy, pos.visible ? patrol.shadowRadius : -1);
    const beat = Math.sin(pos.progress * Math.PI * 6);
    root.position.set(pos.gx, 1.03 + .19 * Math.cos(pos.progress * Math.PI * 2), pos.gy);
    wings[0].rotation.x = .12 + beat * .36;
    wings[1].rotation.x = -wings[0].rotation.x;
  };
}
