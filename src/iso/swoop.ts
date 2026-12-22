import { getHawkPosition } from '../game/simulator';
import type { CanopyWorldState, HawkPatrol } from '../game/types';
import { smooth } from './motion';

// Both actors use the same timeline, even when seeking straight into a freeze.
// One duck spans the whole pause, without changing the simulation.
export function swoopPose(world: CanopyWorldState, route: CanopyWorldState[], t: number,
  patrols: HawkPatrol[], elevation: number) {
  const { ladybug: bug, tick } = world;
  const caught = bug.action === 'caught';
  const reacting = bug.tucked || caught;
  if (!reacting && (!world.sensors.skyShadow || world.status === 'failed')) return;

  let start = reacting ? tick - 1 : tick;
  while (route[start]?.ladybug.tucked) start--;
  const patrol = patrols.find(bird => {
    const p = getHawkPosition(bird, start);
    return p.visible && Math.hypot(p.gx - bug.gx, p.gy - bug.gy) <= bird.shadowRadius;
  });
  if (!patrol) return;

  const age = tick - start - 1 + t;
  const warning = smooth((age + .85) / .85) * (1 - smooth(age / .35));
  const last = !world.sensors.skyShadow;
  const duck = caught ? (tick > start + 1 ? 1 - smooth(t / .36) : 0)
    : smooth(age / .45) * (last ? 1 - smooth((t - .55) / .45) : 1);
  const contact = .54;
  const reach = smooth(age / contact);
  // If a circuit starts moving after one safe beat, finish the miss
  // before the owl turns back for the catch.
  const nextCaught = route[tick + 1]?.ladybug.action === 'caught';
  const release = (last || nextCaught) && tick === start + 1 ? 1 : 1.85;
  const pullUp = smooth((age - contact) / (release - contact));
  const strike = caught ? smooth(t / contact) : reach * (1 - pullUp);
  const miss = caught ? 0 : smooth((age - contact) / .5) * (1 - pullUp);
  const carry = caught ? smooth((t - contact) / (1 - contact)) : 0;
  // A steeper view foreshortens the gap between Ruby's feet and the bark.
  const lift = carry * (.62 + .5 * smooth((elevation - .45) / .38));
  return { patrol, t, warning, duck, strike, miss, carry, lift, caught };
}

export type SwoopPose = ReturnType<typeof swoopPose>;
