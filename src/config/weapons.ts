export type WeaponId = 'sentinel' | 'arc' | 'breaker';

export interface WeaponConfig {
  readonly damage: number;
  readonly magazine: number;
  readonly shotInterval: number;
  readonly reloadTicks: number;
  readonly pellets: number;
  readonly spread: number;
  readonly automatic: boolean;
}

export const START_WEAPON: WeaponId = 'sentinel';
export const HEADSHOT_MULTIPLIER = 2;

export const WEAPONS: Readonly<Record<WeaponId, WeaponConfig>> = {
  sentinel: {
    damage: 40,
    magazine: 8,
    shotInterval: 20,
    reloadTicks: 72,
    pellets: 1,
    spread: 0,
    automatic: false,
  },
  arc: {
    damage: 24,
    magazine: 25,
    shotInterval: 7.5,
    reloadTicks: 96,
    pellets: 1,
    spread: 0,
    automatic: true,
  },
  breaker: {
    damage: 18,
    magazine: 5,
    shotInterval: 50,
    reloadTicks: 108,
    pellets: 6,
    spread: 0.026,
    automatic: false,
  },
};
