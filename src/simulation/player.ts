import { WEAPONS } from '../config';
import { findEnemy, killEnemy } from './enemies';
import { collectGoldBox } from './goldBox';
import { canRepair } from './repair';
import type { FireRequest, GameState, PelletResult, TickInput } from './types';
import { buildFireRequest, nextShotAfter, pelletDamage, triggerPulled } from './weapons';

/** Counts the reload down. The weapon is full again on the tick it reaches zero. */
export function advanceReload(state: GameState): void {
  const player = state.player;
  if (player.reload === null) return;
  player.reload -= 1;
  if (player.reload <= 0) {
    player.reload = null;
    player.ammo = WEAPONS[player.weapon].magazine;
    state.events.push({ type: 'ReloadEnd', weapon: player.weapon });
  }
}

/** The player places wood this tick: right click on a window that can be repaired. */
export function isRepairing(state: GameState, input: TickInput): boolean {
  return input.repairWindow !== null && canRepair(state, input.repairWindow);
}

/**
 * Free Move: R starts a normal reload when the magazine is not full and the player is neither
 * reloading nor building.
 */
export function tryReload(state: GameState, input: TickInput): void {
  const player = state.player;
  if (state.mode !== 'freeMove' || !input.reload) return;
  const config = WEAPONS[player.weapon];
  if (player.reload !== null || player.ammo >= config.magazine) return;
  if (isRepairing(state, input)) return;
  player.reload = config.reloadTicks;
  state.events.push({ type: 'ReloadStart', weapon: player.weapon });
}

/**
 * The only place that decides whether a shot happens. When it does, it spends one round, sets the
 * cooldown, may start the automatic reload and returns what the caller must resolve.
 */
export function tryFire(state: GameState, input: TickInput): FireRequest | null {
  const player = state.player;
  if (state.status !== 'running') return null;
  if (player.reload !== null || player.ammo <= 0) return null;
  if (isRepairing(state, input)) return null;
  if (!triggerPulled(player.weapon, input)) return null;
  if (state.tick < player.nextShotTick) return null;

  const config = WEAPONS[player.weapon];
  player.ammo -= 1;
  player.nextShotTick = nextShotAfter(player.nextShotTick, state.tick, config.shotInterval);
  state.events.push({ type: 'Shot', weapon: player.weapon });
  if (player.ammo === 0) {
    player.reload = config.reloadTicks;
    state.events.push({ type: 'ReloadStart', weapon: player.weapon });
  }
  return buildFireRequest(player.weapon);
}

/**
 * Applies the pellets of one shot in the same tick. A gold box pellet collects the box and the
 * shot is not counted. Otherwise it is one shot, and one hit if any pellet connects with an enemy.
 */
export function resolveShots(
  state: GameState,
  request: FireRequest,
  pellets: readonly PelletResult[],
): void {
  const boxHit = state.goldBox !== null && pellets.some((pellet) => pellet.target === 'goldBox');
  if (boxHit) collectGoldBox(state);

  let enemyHit = false;
  for (const pellet of pellets) {
    if (pellet.target !== 'enemy') continue;
    const enemy = findEnemy(state, pellet.enemyId);
    if (!enemy) continue;
    enemyHit = true;
    if (enemy.phase === 'dead') continue;
    enemy.hp -= pelletDamage(request.weapon, pellet.head);
    if (enemy.hp <= 0) killEnemy(state, enemy, pellet.head);
  }

  if (!boxHit) {
    state.stats.shots += 1;
    if (enemyHit) state.stats.hits += 1;
  }
}
