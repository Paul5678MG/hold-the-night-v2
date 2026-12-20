import { SCORING, WORLD } from '../config';
import { headingToward, landingPoint } from './geometry';
import { closeIncident } from './metrics';
import type { Enemy, GameState } from './types';
import { removeFromQueue } from './windows';

/** The enemy starts to climb through the broken or empty window. It keeps the front slot. */
export function startClimb(state: GameState, enemy: Enemy): void {
  enemy.phase = 'climbing';
  enemy.timer = 0;
  state.events.push({ type: 'ClimbStart', enemyId: enemy.id, window: enemy.window });
}

/** After the climb the enemy lands inside and only then frees the front slot of its window. */
export function advanceClimb(state: GameState, enemy: Enemy): void {
  enemy.timer += 1;
  if (enemy.timer < SCORING.climbTicks) return;
  enemy.phase = 'inside';
  enemy.distance = WORLD.landZ;
  enemy.timer = 0;
  if (state.mode === 'freeMove') {
    const landing = landingPoint(enemy.window);
    enemy.x = landing.x;
    enemy.z = landing.z;
    enemy.heading = headingToward(landing, state.player);
  }
  removeFromQueue(state, enemy);
  state.events.push({ type: 'EnemyInside', enemyId: enemy.id, window: enemy.window });
  closeIncident(state, enemy.window, 'missed');
}
