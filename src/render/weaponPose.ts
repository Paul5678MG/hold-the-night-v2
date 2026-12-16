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
  roll: number;
  flash: boolean;
  flashStrength: number;
}

export function weaponPose(
  player: PlayerState,
  tick: number,
  lastShotTick: number | null,
): WeaponPose {
  const config = ACTORS.weapon;
  const age = lastShotTick === null ? Number.POSITIVE_INFINITY : tick - lastShotTick;
  const recoil =
    age >= 0 && age < config.recoil.durationTicks
      ? (1 - age / config.recoil.durationTicks) ** 2
      : 0;
  const lowered = player.reload !== null || player.repair !== null;
  const flash = age >= 0 && age < config.flashTicks;

  return {
    offset: {
      x: config.position.x,
      y: config.position.y - (lowered ? config.lowered.dropY : 0) + recoil * config.recoil.lift,
      z: config.position.z - recoil * config.recoil.kick,
    },
    pitch: (lowered ? config.lowered.pitch : 0) - recoil * config.recoil.pitch,
    roll: lowered ? config.lowered.roll : 0,
    flash,
    flashStrength: flash ? 1 - age / config.flashTicks : 0,
  };
}
