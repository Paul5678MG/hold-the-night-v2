import { ACTORS } from '../config';
import type { PlayerState } from '../simulation/types';

export interface WeaponOffset {
  x: number;
  y: number;
  z: number;
}

export interface WeaponPose {
  offset: WeaponOffset;
  pitch: number;
  flash: boolean;
}

export function weaponPose(
  player: PlayerState,
  tick: number,
  lastShotTick: number | null,
): WeaponPose {
  const config = ACTORS.weapon;
  const age = lastShotTick === null ? Number.POSITIVE_INFINITY : tick - lastShotTick;
  const recoil = age >= 0 ? Math.exp(-age / config.recoil.decayTicks) : 0;
  const lowered = player.reload !== null || player.repair !== null;

  return {
    offset: {
      x: config.position.x + (lowered ? config.lowered.x : 0),
      y: config.position.y + (lowered ? config.lowered.y : 0) + recoil * config.recoil.lift,
      z: config.position.z + (lowered ? config.lowered.z : 0) - recoil * config.recoil.kick,
    },
    pitch: (lowered ? config.lowered.pitch : 0) - recoil * config.recoil.pitch,
    flash: age >= 0 && age < config.flashTicks,
  };
}
