import { ACTORS, SCORING, WORLD } from '../config';
import type { Enemy } from '../simulation/types';
import { windowYaw } from './look';

export type ZombieJoint =
  'pelvis' | 'torso' | 'head' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';

export interface ZombiePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  joints: Record<ZombieJoint, number>;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function laneOffset(laneIndex: number): number {
  const offsets = ACTORS.zombie.laneOffsets;
  const index = ((laneIndex % offsets.length) + offsets.length) % offsets.length;
  return offsets[index] ?? 0;
}

export function zombiePose(enemy: Enemy, laneIndex: number, tick: number): ZombiePose {
  const kind = enemy.kind;
  const gait = ACTORS.zombie.gait;
  const period = gait.walkPeriod[kind];
  const cycle = (tick / period) * Math.PI * 2;
  const swing = Math.sin(cycle);
  const joints: Record<ZombieJoint, number> = {
    pelvis: 0,
    torso: 0,
    head: 0,
    leftArm: 0,
    rightArm: 0,
    leftLeg: 0,
    rightLeg: 0,
  };

  const localX = laneOffset(laneIndex);
  let localZ = enemy.distance;
  let y = 0;

  switch (enemy.phase) {
    case 'walking':
    case 'inside': {
      const legSwing = swing * gait.walkLeg[kind];
      const armSwing = swing * gait.walkArm[kind];
      joints.leftLeg = legSwing;
      joints.rightLeg = -legSwing;
      joints.leftArm = -armSwing;
      joints.rightArm = armSwing;
      joints.pelvis = Math.sin(cycle * 0.5) * 0.035;
      joints.torso = -Math.abs(swing) * 0.045;
      joints.head = -joints.torso * 0.25;
      y = Math.abs(swing) * 0.035;
      if (enemy.phase === 'inside') {
        const swingPhase = (enemy.timer / gait.idlePeriod) * Math.PI * 2;
        joints.leftArm += 0.5 + Math.max(0, Math.sin(swingPhase)) * 0.65;
        joints.rightArm += 0.5 + Math.max(0, Math.sin(swingPhase + Math.PI)) * 0.65;
      }
      break;
    }
    case 'queued': {
      const idle = Math.sin((tick / gait.idlePeriod) * Math.PI * 2);
      joints.pelvis = idle * gait.idleSway * 0.35;
      joints.torso = idle * gait.idleSway;
      joints.head = -joints.torso * 0.35;
      joints.leftArm = -0.12 + idle * 0.04;
      joints.rightArm = 0.12 - idle * 0.04;
      y = Math.max(0, idle) * 0.018;
      break;
    }
    case 'attacking': {
      const clawPhase = (enemy.timer / gait.idlePeriod) * Math.PI * 2;
      joints.torso = -0.14;
      joints.head = 0.1;
      joints.leftArm = 1.3 + Math.sin(clawPhase) * 0.22;
      joints.rightArm = 1.3 + Math.sin(clawPhase + Math.PI) * 0.22;
      joints.leftLeg = -0.08;
      joints.rightLeg = 0.08;
      break;
    }
    case 'climbing': {
      const progress = clamp(enemy.timer / SCORING.climbTicks, 0, 1);
      localZ = WORLD.waitZ + (WORLD.landZ - WORLD.waitZ) * progress;
      y = Math.sin(progress * Math.PI) * gait.climbHeight;
      joints.pelvis = Math.sin(progress * Math.PI) * 0.12;
      joints.torso = -0.18;
      joints.head = 0.12;
      joints.leftArm = 1.05;
      joints.rightArm = 1.18;
      joints.leftLeg = progress * 0.35 - 0.18;
      joints.rightLeg = 0.18 - progress * 0.35;
      break;
    }
    case 'dead': {
      const fall = clamp(enemy.timer / ACTORS.effects.fallTicks, 0, 1);
      joints.torso = (Math.PI / 2) * fall;
      joints.head = -0.3 * fall;
      joints.leftArm = 1.1 * fall;
      joints.rightArm = -1.1 * fall;
      joints.leftLeg = 0.55 * fall;
      joints.rightLeg = -0.45 * fall;
      y = -0.18 * fall;
      break;
    }
  }

  const angle = windowYaw(enemy.window);
  const x = localX * Math.cos(angle) + localZ * Math.sin(angle);
  const z = -localX * Math.sin(angle) + localZ * Math.cos(angle);
  return { x, y, z, yaw: angle, joints };
}
