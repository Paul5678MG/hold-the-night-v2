import { WINDOW_COUNT } from '../config';
import type { Enemy, GameState, WindowId, WindowState } from './types';

export const WINDOW_IDS: readonly WindowId[] = [0, 1, 2, 3];

/** Wraps any integer into a window id. */
export function toWindowId(value: number): WindowId {
  const wrapped = ((value % WINDOW_COUNT) + WINDOW_COUNT) % WINDOW_COUNT;
  return wrapped as WindowId;
}

export function getWindow(state: GameState, id: WindowId): WindowState {
  const window = state.windows[id];
  if (!window) throw new Error(`Unknown window ${id}`);
  return window;
}

export function removeFromQueue(state: GameState, enemy: Enemy): void {
  const queue = getWindow(state, enemy.window).queue;
  const index = queue.indexOf(enemy.id);
  if (index >= 0) queue.splice(index, 1);
}
