import { FREE_MOVE, TICK_RATE } from '../config';
import type { GameState, TickInput } from './types';

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

/**
 * Free Move walking: relative to the view, never faster on diagonals, and limited to 5.04 m from
 * the centre on each axis. In Sprint the player never moves.
 */
export function movePlayer(state: GameState, input: TickInput): void {
  if (state.mode !== 'freeMove' || !input.move) return;
  const { forward, right, yaw } = input.move;
  const length = Math.hypot(forward, right);
  if (length === 0) return;
  const scale = (length > 1 ? 1 / length : 1) * (FREE_MOVE.walkSpeed / TICK_RATE);
  const player = state.player;
  player.x = clamp(
    player.x + (Math.sin(yaw) * forward + Math.cos(yaw) * right) * scale,
    FREE_MOVE.limit,
  );
  player.z = clamp(
    player.z + (Math.cos(yaw) * forward - Math.sin(yaw) * right) * scale,
    FREE_MOVE.limit,
  );
}
