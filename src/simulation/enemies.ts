import { ENEMIES, QUEUE_SPACING, SPAWN_Z, TICK_RATE, WORLD } from '../config';
import { attackBoards } from './boards';
import { advanceClimb, startClimb } from './climbing';
import { updateInside } from './melee';
import { closeIncident } from './metrics';
import { registerKill } from './score';
import type { Enemy, EnemyKind, GameState, ScheduledSpawn, WindowId, WindowState } from './types';
import { getWindow, removeFromQueue } from './windows';

const EPSILON = 1e-9;

export function aliveCount(state: GameState): number {
  return state.enemies.filter((enemy) => enemy.phase !== 'dead').length;
}

export function findEnemy(state: GameState, id: number): Enemy | undefined {
  return state.enemies.find((enemy) => enemy.id === id);
}

export function makeEnemy(
  state: GameState,
  window: WindowId,
  kind: EnemyKind,
  wave: number,
): Enemy {
  const enemy: Enemy = {
    id: state.nextEnemyId,
    kind,
    window,
    wave,
    phase: 'walking',
    hp: ENEMIES[kind].hp,
    distance: SPAWN_Z,
    timer: 0,
  };
  state.nextEnemyId += 1;
  return enemy;
}

/** Puts a due spawn into the world: spawn line, or 1.18 m behind the last enemy of its queue. */
export function spawnEnemy(state: GameState, spawn: ScheduledSpawn): Enemy {
  const enemy = makeEnemy(state, spawn.window, spawn.kind, spawn.wave);
  const queue = getWindow(state, enemy.window).queue;
  const lastId = queue.at(-1);
  const last = lastId === undefined ? undefined : findEnemy(state, lastId);
  if (last) enemy.distance = Math.max(SPAWN_Z, last.distance + QUEUE_SPACING);
  state.enemies.push(enemy);
  queue.push(enemy.id);
  state.events.push({ type: 'Spawn', enemyId: enemy.id, window: enemy.window });
  return enemy;
}

/**
 * Kills the enemy, frees its slot and scores it. Only a kill at the contact line (attacking) or
 * while climbing answers the incident of its window. Approaching or inside enemies do not.
 */
export function killEnemy(state: GameState, enemy: Enemy, head: boolean): void {
  const answers = enemy.phase === 'attacking' || enemy.phase === 'climbing';
  enemy.phase = 'dead';
  enemy.hp = 0;
  removeFromQueue(state, enemy);
  state.stats.kills += 1;
  if (head) state.stats.headshots += 1;
  registerKill(state, enemy, head);
  if (answers) closeIncident(state, enemy.window, 'answered');
}

/** Walks one enemy of a queue. `ahead` is the enemy in front of it, `index` its place in the queue. */
function advanceQueued(
  state: GameState,
  enemy: Enemy,
  index: number,
  ahead: Enemy | undefined,
): void {
  if (enemy.phase === 'climbing') {
    advanceClimb(state, enemy);
    return;
  }
  if (enemy.phase === 'attacking') {
    attackBoards(state, enemy);
    return;
  }

  const target =
    ahead === undefined
      ? WORLD.waitZ
      : Math.max(WORLD.waitZ + index * QUEUE_SPACING, ahead.distance + QUEUE_SPACING);
  if (enemy.distance - target > EPSILON) {
    enemy.distance = Math.max(target, enemy.distance - ENEMIES[enemy.kind].speed / TICK_RATE);
  }
  if (enemy.distance - target > EPSILON) {
    enemy.phase = 'walking';
    return;
  }

  if (index > 0) {
    enemy.phase = 'queued';
    return;
  }
  enemy.distance = WORLD.waitZ;
  if (getWindow(state, enemy.window).boards === 0) {
    startClimb(state, enemy);
  } else {
    enemy.phase = 'attacking';
    enemy.timer = 0;
  }
}

function updateQueue(state: GameState, window: WindowState): void {
  let ahead: Enemy | undefined;
  window.queue.slice().forEach((id, index) => {
    const enemy = findEnemy(state, id);
    if (!enemy) return;
    advanceQueued(state, enemy, index, ahead);
    ahead = enemy;
  });
}

/**
 * Walk, queue, attack boards, climb, walk inside and hit the player. Enemies already inside move
 * first, so one that lands this tick starts walking on the next one.
 */
export function updateEnemies(state: GameState): void {
  for (const enemy of state.enemies) {
    if (state.status !== 'running') return;
    if (enemy.phase === 'inside') updateInside(state, enemy);
  }
  if (state.status !== 'running') return;
  for (const window of state.windows) updateQueue(state, window);
}
