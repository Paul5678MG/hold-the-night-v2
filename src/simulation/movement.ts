import { FREE_MOVE, TICK_RATE } from '../config';
import type { FloorPoint } from './geometry';
import type { GameState, TickInput } from './types';

const EPSILON = 1e-9;

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

/** True when the spot is too close to an enemy inside and not farther from it than before. */
function isBlocked(state: GameState, from: FloorPoint, to: FloorPoint): boolean {
  return state.enemies.some((enemy) => {
    if (enemy.phase !== 'inside' || enemy.x === undefined || enemy.z === undefined) return false;
    const gap = Math.hypot(to.x - enemy.x, to.z - enemy.z);
    const before = Math.hypot(from.x - enemy.x, from.z - enemy.z);
    return gap < FREE_MOVE.bodyGap - EPSILON && gap <= before;
  });
}

/** Slides the player around the bodies of the enemies inside. With no way around, they stay. */
function slideAroundEnemies(state: GameState, from: FloorPoint, to: FloorPoint): FloorPoint {
  let { x, z } = to;
  for (const enemy of state.enemies) {
    if (enemy.phase !== 'inside' || enemy.x === undefined || enemy.z === undefined) continue;
    const dx = x - enemy.x;
    const dz = z - enemy.z;
    const gap = Math.hypot(dx, dz);
    if (gap >= FREE_MOVE.bodyGap || gap < EPSILON) continue;
    x = clamp(enemy.x + (dx / gap) * FREE_MOVE.bodyGap, FREE_MOVE.limit);
    z = clamp(enemy.z + (dz / gap) * FREE_MOVE.bodyGap, FREE_MOVE.limit);
  }
  return isBlocked(state, from, { x, z }) ? from : { x, z };
}

/**
 * Free Move walking: relative to the view, never faster on diagonals, limited to 5.04 m from the
 * centre on each axis, and never through an enemy inside. In Sprint the player never moves.
 */
export function movePlayer(state: GameState, input: TickInput): void {
  if (state.mode !== 'freeMove' || !input.move) return;
  const { forward, right, yaw } = input.move;
  const length = Math.hypot(forward, right);
  if (length === 0) return;
  const scale = (length > 1 ? 1 / length : 1) * (FREE_MOVE.walkSpeed / TICK_RATE);
  const player = state.player;
  const wanted = {
    x: clamp(player.x + (Math.sin(yaw) * forward + Math.cos(yaw) * right) * scale, FREE_MOVE.limit),
    z: clamp(player.z + (Math.cos(yaw) * forward - Math.sin(yaw) * right) * scale, FREE_MOVE.limit),
  };
  const spot = slideAroundEnemies(state, { x: player.x, z: player.z }, wanted);
  player.x = spot.x;
  player.z = spot.z;
}
