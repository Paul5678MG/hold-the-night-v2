import { BOARDS_PER_WINDOW, SCORING } from '../config';
import { closeIncident } from './metrics';
import type { GameState, TickInput, WindowId } from './types';
import { getWindow } from './windows';

/** Repair cannot start while reloading or on a window that already has all its boards. */
export function canRepair(state: GameState, window: WindowId): boolean {
  return state.player.reload === null && getWindow(state, window).boards < BOARDS_PER_WINDOW;
}

/**
 * 60 ticks of holding right click on one window restore one board. Releasing, looking at another
 * window, reloading or a full window loses the partial progress.
 */
export function updateRepair(state: GameState, input: TickInput): void {
  const player = state.player;
  const target = input.repairWindow;
  if (target === null || !canRepair(state, target)) {
    player.repair = null;
    return;
  }
  if (!player.repair || player.repair.window !== target) {
    player.repair = { window: target, progress: 0 };
  }
  player.repair.progress += 1;
  if (player.repair.progress < SCORING.repairTicks) return;

  const window = getWindow(state, target);
  window.boards += 1;
  state.stats.repairs += 1;
  player.repair = null;
  state.events.push({ type: 'BoardPlaced', window: target, boards: window.boards });
  closeIncident(state, target, 'answered');
}
