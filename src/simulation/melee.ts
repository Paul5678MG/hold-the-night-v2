import { ENEMIES, FREE_MOVE, TICK_RATE, WORLD } from '../config';
import { headingToward, landingPoint } from './geometry';
import { endRun, resetCombo } from './score';
import type { Enemy, GameState } from './types';

const EPSILON = 1e-9;

/** Hits the player. Once the run has ended nothing else happens: no event, no damage. */
export function damagePlayer(state: GameState, enemy: Enemy): void {
  if (state.status !== 'running') return;
  const player = state.player;
  const lost = Math.min(player.hp, ENEMIES[enemy.kind].damage);
  player.hp -= lost;
  state.stats.damageTaken += lost;
  state.events.push({ type: 'PlayerHit', enemyId: enemy.id, damage: lost, hp: player.hp });
  resetCombo(state);
  if (player.hp <= 0) endRun(state, 'overrun');
}

/**
 * Free Move: walks straight at the player wherever they are and stops at 1.36 m. The attack
 * recharges while it chases, except for the windup, which only counts within reach. Moving next to
 * an enemy is therefore not safe, but leaving its reach in time dodges the hit.
 */
function chasePlayer(state: GameState, enemy: Enemy): void {
  const config = ENEMIES[enemy.kind];
  const player = state.player;
  const landing = landingPoint(enemy.window);
  const x = enemy.x ?? landing.x;
  const z = enemy.z ?? landing.z;
  const dx = player.x - x;
  const dz = player.z - z;
  const gap = Math.hypot(dx, dz);
  enemy.x = x;
  enemy.z = z;
  if (gap > EPSILON) enemy.heading = headingToward({ x, z }, player);
  enemy.distance = gap;
  if (gap - FREE_MOVE.chaseStop > EPSILON) {
    const travel = Math.min(config.speed / TICK_RATE, gap - FREE_MOVE.chaseStop);
    enemy.x = x + (dx / gap) * travel;
    enemy.z = z + (dz / gap) * travel;
    enemy.distance = gap - travel;
  }
  if (enemy.distance - FREE_MOVE.attackReach > EPSILON) {
    enemy.timer = Math.min(enemy.timer + 1, config.attackTicks - FREE_MOVE.windupTicks);
    return;
  }
  enemy.timer += 1;
  if (enemy.timer >= config.attackTicks) {
    enemy.timer = 0;
    damagePlayer(state, enemy);
  }
}

/** An enemy inside walks to 1.55 m from the player and then hits every attack interval. */
export function updateInside(state: GameState, enemy: Enemy): void {
  if (state.mode === 'freeMove') {
    chasePlayer(state, enemy);
    return;
  }
  const config = ENEMIES[enemy.kind];
  if (enemy.distance - WORLD.insideDistance > EPSILON) {
    enemy.distance = Math.max(WORLD.insideDistance, enemy.distance - config.speed / TICK_RATE);
    if (enemy.distance - WORLD.insideDistance <= EPSILON) {
      enemy.distance = WORLD.insideDistance;
      enemy.timer = 0;
    }
    return;
  }
  enemy.timer += 1;
  if (enemy.timer >= config.attackTicks) {
    enemy.timer = 0;
    damagePlayer(state, enemy);
  }
}
