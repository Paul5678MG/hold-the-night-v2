import { ENEMIES } from '../config';
import { startClimb } from './climbing';
import { openIncident } from './metrics';
import type { Enemy, GameState } from './types';
import { getWindow } from './windows';

/** The first enemy of a queue removes one board per board interval. The last one breaks the glass. */
export function attackBoards(state: GameState, enemy: Enemy): void {
  const window = getWindow(state, enemy.window);
  if (window.boards <= 0) {
    startClimb(state, enemy);
    return;
  }
  enemy.timer += 1;
  if (enemy.timer < ENEMIES[enemy.kind].boardTicks) return;
  enemy.timer = 0;
  window.boards -= 1;
  state.events.push({
    type: 'BoardBroken',
    window: enemy.window,
    boards: window.boards,
    enemyId: enemy.id,
  });
  openIncident(state, enemy.window);
  if (window.boards === 0) startClimb(state, enemy);
}
