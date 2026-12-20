import { MODE_TIMING, WAVE_COUNT } from '../config';
import { updateEnemies } from './enemies';
import { expireGoldBox, spawnGoldBox } from './goldBox';
import { movePlayer } from './movement';
import { advanceReload, resolveShots, tryFire, tryReload } from './player';
import { updateRepair } from './repair';
import { endRun, expireCombo, scoreBlockEnd } from './score';
import type { GameState, ShotResolver, TickInput } from './types';
import { spawnDue } from './waves';

/** End of a block: clear bonus, gold box, and the end of the run after the last block. */
function endBlock(state: GameState, wave: number): void {
  if (state.status !== 'running') return;
  scoreBlockEnd(state, wave);
  spawnGoldBox(state, wave);
  if (wave === WAVE_COUNT) endRun(state, 'survived');
}

/**
 * One fixed 60 Hz tick. The only per-tick entry point. Order: spawns, walking, weapon (reload,
 * R, then `tryFire`, the resolver and `resolveShots`), repair, enemies, block end.
 */
export function step(state: GameState, input: TickInput, resolve: ShotResolver): void {
  if (state.status !== 'running') return;

  const blockTicks = MODE_TIMING[state.mode].blockTicks;
  state.events.length = 0;
  state.enemies = state.enemies.filter((enemy) => enemy.phase !== 'dead');
  expireGoldBox(state);
  expireCombo(state);
  if (state.tick % blockTicks === 0) {
    state.events.push({ type: 'WaveStart', wave: state.tick / blockTicks + 1 });
  }

  spawnDue(state);
  movePlayer(state, input);

  advanceReload(state);
  tryReload(state, input);
  const request = tryFire(state, input);
  if (request) resolveShots(state, request, resolve(request));

  updateRepair(state, input);
  updateEnemies(state);

  state.tick += 1;
  if (state.tick % blockTicks === 0) endBlock(state, state.tick / blockTicks);
}
