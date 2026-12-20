import { describe, expect, it } from 'vitest';
import { ACTORS } from '../config';
import type { PlayerState } from '../simulation/types';
import { weaponPose } from './weaponPose';

function player(changes: Partial<PlayerState> = {}): PlayerState {
  return {
    hp: 100,
    weapon: 'sentinel',
    ammo: 8,
    x: 0,
    z: 0,
    nextShotTick: 0,
    reload: null,
    repair: null,
    ...changes,
  };
}

describe('weaponPose', () => {
  it('decays recoil after a shot', () => {
    const justFired = weaponPose(player(), 10, 10);
    const settling = weaponPose(player(), 16, 10);

    expect(justFired.offset.y).toBeGreaterThan(settling.offset.y);
    expect(justFired.pitch).toBeLessThan(settling.pitch);
  });

  it('uses the measured camera offset and finishes recoil after ten ticks', () => {
    const config = ACTORS.weapon;
    const fired = weaponPose(player(), 10, 10);
    const midway = weaponPose(player(), 15, 10);
    const settled = weaponPose(player(), 20, 10);

    expect(fired.offset.x).toBe(config.position.x);
    expect(fired.offset.y).toBeCloseTo(config.position.y + config.recoil.lift);
    expect(fired.offset.z).toBeCloseTo(config.position.z - config.recoil.kick);
    expect(fired.pitch).toBeCloseTo(-config.recoil.pitch);
    expect(midway.offset.y).toBeCloseTo(config.position.y + config.recoil.lift * 0.25);
    expect(settled.offset.x).toBe(config.position.x);
    expect(settled.offset.y).toBe(config.position.y);
    expect(settled.offset.z).toBe(config.position.z);
    expect(settled.pitch).toBe(0);
  });

  it('lowers the weapon during reload and repair', () => {
    const normal = weaponPose(player(), 10, null);
    const reloading = weaponPose(player({ reload: 36 }), 10, null);
    const repairing = weaponPose(player({ repair: { window: 0, progress: 10 } }), 10, null);

    expect(reloading.offset.y).toBeLessThan(normal.offset.y);
    expect(repairing.offset.y).toBeLessThan(normal.offset.y);
    expect(reloading.offset.y).toBeCloseTo(ACTORS.weapon.position.y - 0.16);
    expect(reloading.pitch).toBeCloseTo(0.48);
    expect(reloading.roll).toBeCloseTo(-0.5);
  });

  it('eases in and out of a single reload dip', () => {
    const height = (reload: number) => weaponPose(player({ reload }), 0, null).offset.y;
    expect(height(71)).toBeGreaterThan(height(54));
    expect(height(54)).toBeGreaterThan(height(36));
    expect(height(1)).toBeCloseTo(height(71));
  });
  it('keeps the muzzle flash inside its configured tick window', () => {
    expect(weaponPose(player(), 10, 10).flash).toBe(true);
    expect(weaponPose(player(), 13, 10).flash).toBe(true);
    expect(weaponPose(player(), 14, 10).flash).toBe(false);
    expect(weaponPose(player(), 10, 0).flash).toBe(false);
    expect(weaponPose(player(), 100, null).flash).toBe(false);
  });
});
