import type { WeaponId } from './weapons';
import { TICK_RATE } from './world';

export const SCORING = {
  headshotBonus: 25,
  comboStep: 10,
  comboBonusCap: 40,
  comboTimeoutTicks: 5 * TICK_RATE,
  blockClearBonus: 200,
  survivalBonus: 500,
  repairTicks: 60,
  climbTicks: 78,
} as const;

export type GoldBoxReward =
  | { readonly kind: 'weapon'; readonly weapon: WeaponId }
  | { readonly kind: 'health'; readonly amount: number };

export const GOLD_BOX = {
  lifetimeTicks: 12 * TICK_RATE,
  rewards: [
    { kind: 'weapon', weapon: 'arc' },
    { kind: 'weapon', weapon: 'breaker' },
    { kind: 'health', amount: 25 },
    { kind: 'weapon', weapon: 'breaker' },
  ] as readonly GoldBoxReward[],
} as const;
