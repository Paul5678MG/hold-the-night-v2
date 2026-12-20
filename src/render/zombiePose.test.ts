import { describe, expect, it } from 'vitest';
import { ACTORS, ENEMIES, SCORING, WORLD } from '../config';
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

  it('uses the measured speed phase, hip stride, bent knees, forward arms, and elbows', () => {
    const walker = enemy('walking', { id: 3, kind: 'walker', distance: 10 });
    const tick = 17;
    const phase = tick * 0.112 * ENEMIES.walker.speed + walker.id;
    const swing = Math.sin(phase);
    const pose = zombiePose(walker, 0, tick);

    expect(pose.z).toBe(10);
    expect(pose.joints.leftLeg).toBeCloseTo(swing * 0.58);
    expect(pose.joints.rightLeg).toBeCloseTo(-swing * 0.58);
    expect(pose.joints.leftKnee).toBeCloseTo(Math.max(0, -swing) * 0.54);
    expect(pose.joints.rightKnee).toBeCloseTo(Math.max(0, swing) * 0.54);
    expect(pose.joints.leftArm).toBeCloseTo(1.08 + swing * 0.34);
    expect(pose.joints.rightArm).toBeCloseTo(1.08 - swing * 0.34);
    expect(pose.joints.leftElbow).toBeCloseTo(0.28 + swing * 0.23);
    expect(pose.joints.rightElbow).toBeCloseTo(0.28 - swing * 0.23);
  });

  it('vaults over the sill and reaches the inside landing line at 78 ticks', () => {
    const climber = enemy('climbing', { timer: 0 });
    const start = zombiePose(climber, 0, 0);
    const vault = zombiePose({ ...climber, timer: SCORING.climbTicks / 2 }, 0, 39);
    const landing = zombiePose({ ...climber, timer: SCORING.climbTicks }, 0, 78);

    expect(start.z).toBe(WORLD.waitZ);
    expect(vault.y).toBeCloseTo(
      WORLD.opening.sill - ACTORS.zombie.rig.chestY + ACTORS.zombie.gait.climbClearance,
    );
    expect(landing.z).toBe(WORLD.landZ);
    expect(landing.y).toBeCloseTo(0);
    expect(vault.joints.pelvis).toBe(1.14);
    expect(vault.joints.leftKnee).toBe(1.38);
    expect(vault.joints.rightKnee).toBe(1.38);
    expect(vault.joints.leftArm).toBe(ACTORS.zombie.gait.climbArmReach);
    expect(vault.joints.rightElbow).toBe(ACTORS.zombie.gait.climbElbowFold);
    expect(vault.joints.leftArmSpread).toBe(-ACTORS.zombie.gait.climbArmSpread);
    expect(vault.joints.rightArmSpread).toBe(ACTORS.zombie.gait.climbArmSpread);
  });

  it('rises during the first 31 percent of the climb and falls during the last 24 percent', () => {
    const climber = enemy('climbing');
    const rising = zombiePose({ ...climber, timer: 12 }, 0, 12);
    const high = zombiePose({ ...climber, timer: 39 }, 0, 39);
    const falling = zombiePose({ ...climber, timer: 70 }, 0, 70);

    expect(rising.y).toBeGreaterThan(0);
    expect(high.y).toBeCloseTo(
      WORLD.opening.sill - ACTORS.zombie.rig.chestY + ACTORS.zombie.gait.climbClearance,
    );
    expect(falling.y).toBeGreaterThan(0);
    expect(falling.y).toBeLessThan(high.y);
  });

  it('keeps an inside zombie on its simulation distance and facing the player', () => {
    const inside = zombiePose(enemy('inside', { distance: WORLD.landZ, timer: 12 }), 0, 12);

    expect(inside.z).toBe(WORLD.landZ);
    expect(inside.yaw).toBeCloseTo(0);
  });

  it('keeps eyes in front of the brows and hands near the shoulders during a vault', () => {
    const { eye, brow } = ACTORS.zombie.rig;
    expect(eye.z - eye.depth / 2).toBeLessThan(brow.z - brow.depth / 2);
    const { joints } = zombiePose(enemy('climbing', { timer: 39 }), 0, 39);
    expect(Math.abs(joints.leftArmSpread)).toBeLessThan(0.3);
    expect(joints.leftArm + joints.torso).toBeGreaterThan(1);
  });
  it('reaches both arms forward toward the boards while attacking', () => {
    const attacker = zombiePose(enemy('attacking', { timer: 20 }), 0, 20);

    expect(attacker.joints.leftArm).toBeGreaterThan(1);
    expect(attacker.joints.rightArm).toBeGreaterThan(1);
    expect(attacker.joints.torso).toBeLessThan(0);
  });

  it('targets the last intact board at the end of the strike', () => {
    const e = enemy('attacking', { timer: 89 });
    const high = zombiePose(e, 0, 89, 1),
      low = zombiePose(e, 0, 89, 3);
    expect(high.y).toBeGreaterThan(low.y);
    expect(high.joints.leftArm).toBeGreaterThan(low.joints.leftArm);
  });
  it('accelerates a dead zombie through the 25-tick side fall and sink', () => {
    const fallen = zombiePose(enemy('dead', { hp: 0, timer: 12.5 }), 0, 12.5);
    const complete = zombiePose(enemy('dead', { hp: 0, timer: 25 }), 0, 25);

    expect(fallen.joints.torsoRoll).toBeCloseTo(1.39 * 0.25);
    expect(fallen.joints.leftLeg).toBeCloseTo(1.25 * 0.25);
    expect(fallen.y).toBeCloseTo(-0.63 * 0.25);
    expect(complete.joints.torsoRoll).toBeCloseTo(1.39);
    expect(complete.y).toBeCloseTo(-0.63);
  });
});
