import { describe, expect, it } from 'vitest';
import type { PlayerState } from '../simulation/types';
import { weaponPose } from './weaponPose';

function player(changes: Partial<PlayerState> = {}): PlayerState {
  return {
    hp: 100,
    weapon: 'sentinel',
    ammo: 8,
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

  it('lowers the weapon during reload and repair', () => {
    const normal = weaponPose(player(), 10, null);
    const reloading = weaponPose(player({ reload: 30 }), 10, null);
    const repairing = weaponPose(player({ repair: { window: 0, progress: 10 } }), 10, null);

    expect(reloading.offset.y).toBeLessThan(normal.offset.y);
    expect(repairing.offset.y).toBeLessThan(normal.offset.y);
    expect(reloading.pitch).toBeGreaterThan(normal.pitch);
  });

  it('keeps the muzzle flash inside its configured tick window', () => {
    expect(weaponPose(player(), 10, 10).flash).toBe(true);
    expect(weaponPose(player(), 10, 0).flash).toBe(false);
    expect(weaponPose(player(), 100, null).flash).toBe(false);
  });
});
