import { describe, expect, it } from 'vitest';
import { ACTORS, SCORING, WORLD } from '../config';
import type { Enemy } from '../simulation/types';
import { zombiePose } from './zombiePose';

function enemy(phase: Enemy['phase'], changes: Partial<Enemy> = {}): Enemy {
  return {
    id: 1,
    kind: 'walker',
    window: 0,
    wave: 1,
    phase,
    hp: 80,
    distance: WORLD.waitZ,
    timer: 0,
    ...changes,
  };
}

describe('zombiePose', () => {
  it('places each window lane on its matching world axis', () => {
    const a = zombiePose(enemy('walking', { window: 0, distance: 9 }), 0, 0);
    const b = zombiePose(enemy('walking', { window: 1, distance: 9 }), 0, 0);
    const c = zombiePose(enemy('walking', { window: 2, distance: 9 }), 0, 0);
    const d = zombiePose(enemy('walking', { window: 3, distance: 9 }), 0, 0);

    expect(a.z).toBeCloseTo(9);
    expect(b.x).toBeCloseTo(9);
    expect(c.z).toBeCloseTo(-9);
    expect(d.x).toBeCloseTo(-9);
  });

  it('uses the queue index to separate zombies into lanes', () => {
    const queued = enemy('queued');

    expect(zombiePose(queued, 0, 12).x).not.toBe(zombiePose(queued, 1, 12).x);
  });

  it('animates the walk cycle without changing the simulation position', () => {
    const walker = enemy('walking', { distance: 10 });
    const first = zombiePose(walker, 0, 0);
    const later = zombiePose(walker, 0, 17);

    expect(first.z).toBe(later.z);
    expect(first.joints.leftLeg).not.toBe(later.joints.leftLeg);
    expect(first.joints.rightArm).not.toBe(later.joints.rightArm);
  });

  it('vaults over the sill and reaches the inside landing line at 78 ticks', () => {
    const climber = enemy('climbing', { timer: 0 });
    const start = zombiePose(climber, 0, 0);
    const vault = zombiePose({ ...climber, timer: SCORING.climbTicks / 2 }, 0, 39);
    const landing = zombiePose({ ...climber, timer: SCORING.climbTicks }, 0, 78);

    expect(start.z).toBe(WORLD.waitZ);
    expect(vault.y).toBeGreaterThan(WORLD.opening.sill);
    expect(landing.z).toBe(WORLD.landZ);
    expect(landing.y).toBeCloseTo(0);
  });

  it('keeps an inside zombie on its simulation distance and facing the player', () => {
    const inside = zombiePose(enemy('inside', { distance: WORLD.landZ, timer: 12 }), 0, 12);

    expect(inside.z).toBe(WORLD.landZ);
    expect(inside.yaw).toBeCloseTo(0);
  });

  it('reaches both arms forward toward the boards while attacking', () => {
    const attacker = zombiePose(enemy('attacking', { timer: 20 }), 0, 20);

    expect(attacker.joints.leftArm).toBeGreaterThan(1);
    expect(attacker.joints.rightArm).toBeGreaterThan(1);
    expect(attacker.joints.torso).toBeLessThan(0);
  });

  it('eases a dead zombie into a non-gory fall pose', () => {
    const fallen = zombiePose(enemy('dead', { hp: 0, timer: ACTORS.effects.fallTicks / 2 }), 0, 12);

    expect(fallen.joints.torso).toBeCloseTo(Math.PI / 4);
    expect(fallen.y).toBeLessThan(0);
  });
});
