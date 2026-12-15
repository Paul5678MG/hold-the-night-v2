import { BOARDS_PER_WINDOW, PLAYER, START_WEAPON, WEAPONS } from '../config';
import { buildRunSchedule } from './waves';
import type { GameState, WindowState } from './types';

function createWindow(): WindowState {
  return { boards: BOARDS_PER_WINDOW, queue: [], incident: null };
}

export function createGameState(): GameState {
  return {
    tick: 0,
    status: 'running',
    player: {
      hp: PLAYER.maxHp,
      weapon: START_WEAPON,
      ammo: WEAPONS[START_WEAPON].magazine,
      nextShotTick: 0,
      reload: null,
      repair: null,
    },
    windows: [createWindow(), createWindow(), createWindow(), createWindow()],
    enemies: [],
    nextEnemyId: 1,
    schedule: buildRunSchedule(),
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
