import { ENEMIES, TICK_RATE, WORLD } from '../config';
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

/** An enemy inside walks to 1.55 m from the player and then hits every attack interval. */
export function updateInside(state: GameState, enemy: Enemy): void {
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
