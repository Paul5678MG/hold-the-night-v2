import { ENEMIES, SCORING } from '../config';
import type { Enemy, GameState, RunStatus } from './types';

/**
 * Kill points: enemy points, +25 for a headshot, + min(40, 10 * (combo - 1)). The combo counts the
 * current kill and starts again after more than 5 seconds without a kill.
 */
export function registerKill(state: GameState, enemy: Enemy, head: boolean): void {
  if (state.lastKillTick !== null && state.tick - state.lastKillTick > SCORING.comboTimeoutTicks) {
    state.combo = 0;
  }
  state.combo += 1;
  state.stats.bestCombo = Math.max(state.stats.bestCombo, state.combo);
  const comboBonus = Math.min(SCORING.comboBonusCap, SCORING.comboStep * (state.combo - 1));
  const points = ENEMIES[enemy.kind].points + (head ? SCORING.headshotBonus : 0) + comboBonus;
  state.score += points;
  state.lastKillTick = state.tick;
  state.events.push({ type: 'Kill', enemyId: enemy.id, window: enemy.window, points, head });
}

export function resetCombo(state: GameState): void {
  state.combo = 0;
}

/** The combo is lost after more than 5 seconds without a kill. */
export function expireCombo(state: GameState): void {
  if (
    state.combo > 0 &&
    state.lastKillTick !== null &&
    state.tick - state.lastKillTick > SCORING.comboTimeoutTicks
  ) {
    resetCombo(state);
  }
}

/** +200 if none of the enemies of the block remain, waiting for the 24 cap included. */
export function scoreBlockEnd(state: GameState, wave: number): boolean {
  const remaining =
    state.enemies.some((enemy) => enemy.wave === wave && enemy.phase !== 'dead') ||
    state.pending.some((spawn) => spawn.wave === wave);
  const cleared = !remaining;
  if (cleared) {
    state.score += SCORING.blockClearBonus;
    state.stats.cleared += 1;
  }
  state.events.push({ type: 'BlockEnd', wave, cleared });
  return cleared;
}

/** Ends the run. Surviving to the end gives +500. */
export function endRun(state: GameState, status: Exclude<RunStatus, 'running'>): void {
  state.status = status;
  if (status === 'survived') state.score += SCORING.survivalBonus;
  state.events.push({ type: 'RunEnd', status });
}
