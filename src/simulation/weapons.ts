import { HEADSHOT_MULTIPLIER, WEAPONS } from '../config';
import type { FireRequest, TickInput, WeaponId } from './types';

/** Automatic weapons fire while the button is held, the others once per click. */
export function triggerPulled(weapon: WeaponId, input: TickInput): boolean {
  return WEAPONS[weapon].automatic ? input.fire : input.fireEdge;
}

/**
 * First tick of the next shot. A shot that came less than one tick late keeps the fraction, so an
 * interval of 7.5 ticks averages exactly 7.5. After a pause the interval starts from now.
 */
export function nextShotAfter(previous: number, tick: number, interval: number): number {
  const base = tick - previous < 1 ? previous : tick;
  return base + interval;
}

export function buildFireRequest(weapon: WeaponId): FireRequest {
  const config = WEAPONS[weapon];
  return { weapon, pellets: config.pellets, spread: config.spread };
}

export function pelletDamage(weapon: WeaponId, head: boolean): number {
  const damage = WEAPONS[weapon].damage;
  return head ? damage * HEADSHOT_MULTIPLIER : damage;
}
