import { ACTORS, WEAPONS } from '../config';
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
  const dip =
    player.reload === null
      ? Number(player.repair !== null)
      : Math.sin((Math.PI * player.reload) / WEAPONS[player.weapon].reloadTicks) ** 2;
  const flash = age >= 0 && age < config.flashTicks;

  return {
    offset: {
      x: config.position.x,
      y: config.position.y - dip * config.lowered.dropY + recoil * config.recoil.lift,
      z: config.position.z - recoil * config.recoil.kick,
    },
    pitch: dip * config.lowered.pitch - recoil * config.recoil.pitch,
    roll: dip * config.lowered.roll,
    flash,
    flashStrength: flash ? 1 - age / config.flashTicks : 0,
  };
}
