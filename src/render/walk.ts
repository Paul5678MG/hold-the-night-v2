import { FREE_MOVE } from '../config';

/**
 * Light vertical head bob for a given walked distance: zero at each footfall, highest mid-step.
 * Reduced motion turns it off.
 */
export function headBobOffset(walked: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const { amplitude, stepLength } = FREE_MOVE.bob;
  return amplitude * Math.abs(Math.sin((Math.PI * walked) / stepLength));
}

/** How many footsteps fall between two walked distances. */
export function footstepsBetween(previous: number, next: number, reducedMotion = false): number {
  if (reducedMotion || next <= previous) return 0;
  const { stepLength } = FREE_MOVE.bob;
  return Math.floor(next / stepLength) - Math.floor(previous / stepLength);
}
