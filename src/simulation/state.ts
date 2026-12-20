import { MODE_TIMING, PLAYER, START_WEAPON, WEAPONS, WINDOW_COUNT } from '../config';
import { buildRunSchedule } from './waves';
import type { GameMode, GameState, WindowState } from './types';

function createWindow(boards: number): WindowState {
  return { boards, queue: [], incident: null };
}

/** Sprint is the default, so everything written for it keeps working unchanged. */
export function createGameState(mode: GameMode = 'sprint'): GameState {
  const boards = MODE_TIMING[mode].startBoards;
  return {
    mode,
    tick: 0,
    status: 'running',
    player: {
      hp: PLAYER.maxHp,
      x: 0,
      z: 0,
      weapon: START_WEAPON,
      ammo: WEAPONS[START_WEAPON].magazine,
      nextShotTick: 0,
      reload: null,
      repair: null,
    },
    windows: Array.from({ length: WINDOW_COUNT }, () => createWindow(boards)),
    enemies: [],
    nextEnemyId: 1,
    schedule: buildRunSchedule(mode),
    scheduleIndex: 0,
    pending: [],
    score: 0,
    combo: 0,
    lastKillTick: null,
    goldBox: null,
    stats: {
      kills: 0,
      headshots: 0,
      shots: 0,
      hits: 0,
      damageTaken: 0,
      repairs: 0,
      cleared: 0,
      bestCombo: 0,
    },
    incidents: [],
    events: [],
  };
}
