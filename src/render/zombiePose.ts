import { ACTORS, ENEMIES, SCORING, WORLD } from '../config';
import type { Enemy } from '../simulation/types';
import { windowYaw } from './look';

export type ZombieJoint =
  | 'pelvis'
  | 'torso'
  | 'torsoTwist'
  | 'torsoRoll'
  | 'head'
  | 'headYaw'
  | 'headRoll'
  | 'jaw'
  | 'leftArm'
  | 'rightArm'
  | 'leftArmSpread'
  | 'rightArmSpread'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftLeg'
  | 'rightLeg'
  | 'leftKnee'
  | 'rightKnee';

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

export function zombiePose(enemy: Enemy, laneIndex: number, tick: number, boards = 2): ZombiePose {
  const kind = enemy.kind;
  const gait = ACTORS.zombie.gait;
  const phase = tick * gait.walkPhasePerTick * ENEMIES[kind].speed + enemy.id;
  const swing = Math.sin(phase);
  const slowSwing = Math.sin(phase * gait.halfCycleScale);
  const joints: Record<ZombieJoint, number> = {
    pelvis: 0,
    torso: 0,
    torsoTwist: 0,
    torsoRoll: 0,
    head: 0,
    headYaw: 0,
    headRoll: 0,
    jaw: 0,
    leftArm: 0,
    rightArm: 0,
    leftArmSpread: 0,
    rightArmSpread: 0,
    leftElbow: 0,
    rightElbow: 0,
    leftLeg: 0,
    rightLeg: 0,
    leftKnee: 0,
    rightKnee: 0,
  };

  const localX = laneOffset(laneIndex);
  let localZ = enemy.distance;
  let y = 0;

  switch (enemy.phase) {
    case 'walking':
    case 'inside': {
      const legSwing = swing * gait.hipSwing * gait.hipScale[kind];
      const armSwing = swing * gait.armSwing[kind];
      joints.leftLeg = legSwing;
      joints.rightLeg = -legSwing;
      joints.leftKnee = Math.max(0, -swing) * gait.kneeBend;
      joints.rightKnee = Math.max(0, swing) * gait.kneeBend;
      joints.leftArm = gait.armForward + armSwing;
      joints.rightArm = gait.armForward - armSwing;
      joints.leftElbow = gait.elbowBend + swing * gait.elbowSwing;
      joints.rightElbow = gait.elbowBend - swing * gait.elbowSwing;
      joints.pelvis = slowSwing * gait.idleSway;
      joints.torso = -gait.chestLean[kind];
      joints.torsoTwist = swing * gait.chestTwist;
      joints.torsoRoll = slowSwing * gait.chestSway[kind];
      joints.head = -joints.torso * gait.headChestCounter;
      joints.headYaw = -joints.torsoTwist;
      joints.headRoll = -slowSwing * gait.headWobble[kind];
      joints.jaw = Math.max(0, slowSwing) * gait.jawOpen;
      y = Math.abs(swing) * gait.bodyBob;
      break;
    }
    case 'queued': {
      const idle = Math.sin(((tick + enemy.id) / gait.idlePeriod) * Math.PI * 2);
      joints.pelvis = idle * gait.idleSway * gait.idlePelvisScale;
      joints.torso = idle * gait.idleSway;
      joints.head = -joints.torso * gait.headChestCounter;
      joints.leftArm = gait.idleArm + idle * gait.idleArm;
      joints.rightArm = gait.idleArm - idle * gait.idleArm;
      joints.leftElbow = gait.idleElbow;
      joints.rightElbow = gait.idleElbow;
      joints.headYaw = -idle * gait.chestTwist;
      joints.headRoll = idle * gait.headWobble[kind];
      y = Math.max(0, idle) * gait.bodyBob;
      break;
    }
    case 'attacking': {
      const boardProgress = (enemy.timer % ENEMIES[kind].boardTicks) / ENEMIES[kind].boardTicks;
      const reachProgress = clamp(
        (boardProgress - gait.boardReachStart) / (1 - gait.boardReachStart),
        0,
        1,
      );
      const strikeProgress = clamp(
        (boardProgress - gait.boardStrikeStart) / (1 - gait.boardStrikeStart),
        0,
        1,
      );
      joints.torso = -gait.boardChestLean;
      joints.head = gait.boardHeadTilt;
      // Raise both hands, then bring them down toward the next intact plank.
      const height = WORLD.boards.heights[boards - 1] ?? WORLD.boards.heights[1];
      const target = height - WORLD.boards.heights[1];
      const arc = Math.sin(Math.PI * strikeProgress);
      joints.torsoTwist = gait.boardTwist * reachProgress;
      joints.leftArm =
        gait.armForward +
        reachProgress * (gait.boardReach + target * gait.boardTargetPitch) +
        arc * gait.boardStrike;
      localZ -= gait.boardLunge * reachProgress;
      joints.rightArm = joints.leftArm;
      joints.leftElbow = gait.elbowBend + reachProgress * gait.elbowSwing;
      joints.rightElbow = joints.leftElbow;
      y = reachProgress * (gait.boardRise + target * gait.halfCycleScale);
      break;
    }
    case 'climbing': {
      const progress = clamp(enemy.timer / SCORING.climbTicks, 0, 1);
      const climbPose =
        progress < gait.climbRiseEnd
          ? progress / gait.climbRiseEnd
          : progress < gait.climbFallStart
            ? 1
            : 1 - (progress - gait.climbFallStart) / (1 - gait.climbFallStart);
      localZ = WORLD.waitZ + (WORLD.landZ - WORLD.waitZ) * progress;
      y = (WORLD.opening.sill - ACTORS.zombie.rig.chestY + gait.climbClearance) * climbPose;
      joints.pelvis = gait.climbHipTuck * climbPose;
      joints.torso = -gait.climbChestFold * climbPose;
      joints.head = gait.climbHeadCounter * climbPose;
      joints.leftArm = gait.climbArmReach * climbPose;
      joints.rightArm = (gait.climbArmReach - gait.climbTrailingArm) * climbPose;
      joints.leftArmSpread = -gait.climbArmSpread * climbPose;
      joints.rightArmSpread = gait.climbArmSpread * climbPose;
      joints.leftElbow = gait.climbElbowFold * climbPose;
      joints.rightElbow = gait.climbElbowFold * climbPose;
      joints.leftLeg = -climbPose * gait.halfCycleScale;
      joints.rightLeg = climbPose * gait.halfCycleScale;
      joints.leftKnee = gait.climbKneeBend * climbPose;
      joints.rightKnee = gait.climbKneeBend * climbPose;
      break;
    }
    case 'dead': {
      const fall = clamp(enemy.timer / ACTORS.effects.fallTicks, 0, 1);
      const easedFall = fall * fall;
      joints.torsoRoll = gait.deathChestRoll * easedFall;
      joints.leftLeg = gait.deathLegSplit * easedFall;
      joints.rightLeg = -gait.deathLegSplit * easedFall;
      y = -gait.deathSink * easedFall;
      break;
    }
  }

  if (enemy.x !== undefined && enemy.z !== undefined) {
    // Free Move, inside: the figure stands where the simulation put it and faces the player.
    return {
      x: enemy.x,
      y,
      z: enemy.z,
      yaw: enemy.heading ?? windowYaw(enemy.window),
      joints,
    };
  }
  const angle = windowYaw(enemy.window);
  const x = localX * Math.cos(angle) + localZ * Math.sin(angle);
  const z = -localX * Math.sin(angle) + localZ * Math.cos(angle);
  return { x, y, z, yaw: angle, joints };
}
