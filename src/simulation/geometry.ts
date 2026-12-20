import { ACTORS, FREE_MOVE, WORLD } from '../config';
import type { GameState, WindowId } from './types';

export interface FloorPoint {
  readonly x: number;
  readonly z: number;
}

/** A point of a window lane on the floor: `lateral` along the wall, `depth` from the centre. */
export function toWorld(window: WindowId, lateral: number, depth: number): FloorPoint {
  const angle = (window * Math.PI) / 2;
  return {
    x: lateral * Math.cos(angle) + depth * Math.sin(angle),
    z: -lateral * Math.sin(angle) + depth * Math.cos(angle),
  };
}

/** The floor point in the middle of a window. A is ahead (+z), B right (+x), C behind, D left. */
export function windowCenter(window: WindowId): FloorPoint {
  return toWorld(window, 0, WORLD.wallPlane);
}

/** Where an enemy lands inside in Free Move: its front lane at the landing line. */
export function landingPoint(window: WindowId): FloorPoint {
  return toWorld(window, ACTORS.zombie.laneOffsets[0] ?? 0, WORLD.landZ);
}

/** Model yaw for a figure that looks from `from` toward `to` (its front is local -z). */
export function headingToward(from: FloorPoint, to: FloorPoint): number {
  return Math.atan2(from.x - to.x, from.z - to.z);
}

export function distanceToWindow(state: GameState, window: WindowId): number {
  const centre = windowCenter(window);
  return Math.hypot(state.player.x - centre.x, state.player.z - centre.z);
}

/** Free Move only: boards can be placed within 3.5 m of the window centre, on the floor. */
export function inBuildRange(state: GameState, window: WindowId): boolean {
  if (state.mode !== 'freeMove') return true;
  return distanceToWindow(state, window) <= FREE_MOVE.buildRange + 1e-9;
}
