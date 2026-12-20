import { MAX_ALIVE, MODE_TIMING, PREP_TICKS, WAVES, WAVE_COUNT } from '../config';
import { aliveCount, spawnEnemy } from './enemies';
import type { EnemyKind, GameMode, GameState, ScheduledSpawn } from './types';
import { toWindowId } from './windows';

export type WaveNumber = 1 | 2 | 3 | 4 | 5;

/** Walkers, then runners, then brutes. */
function flatKinds(wave: WaveNumber): EnemyKind[] {
  const composition = WAVES.composition[wave - 1];
  if (!composition) throw new Error(`Unknown wave ${wave}`);
  return [
    ...Array<EnemyKind>(composition.walker).fill('walker'),
    ...Array<EnemyKind>(composition.runner).fill('runner'),
    ...Array<EnemyKind>(composition.brute).fill('brute'),
  ];
}

export function buildWave(wave: WaveNumber, mode: GameMode = 'sprint'): ScheduledSpawn[] {
  const { blockTicks, spawnSpanTicks } = MODE_TIMING[mode];
  const kinds = flatKinds(wave);
  const n = kinds.length;
  const blockStart = (wave - 1) * blockTicks;
  const spawns: ScheduledSpawn[] = [];
  for (let i = 0; i < n; i += 1) {
    const kind = kinds[(i * (n - 1) + wave) % n];
    if (!kind) throw new Error('Wave kind index out of range');
    spawns.push({
      tick: blockStart + PREP_TICKS + Math.floor((i * spawnSpanTicks) / n),
      window: toWindowId(i + wave - 1 + Math.floor(i / WAVES.windowGroup) * WAVES.windowStep),
      kind,
      wave,
    });
  }
  return spawns;
}

export function buildRunSchedule(mode: GameMode = 'sprint'): ScheduledSpawn[] {
  const schedule: ScheduledSpawn[] = [];
  for (let wave = 1; wave <= WAVE_COUNT; wave += 1) {
    schedule.push(...buildWave(wave as WaveNumber, mode));
  }
  return schedule;
}

/** Moves due spawns to the waiting list, then spawns in order while fewer than 24 are alive. */
export function spawnDue(state: GameState): void {
  for (;;) {
    const next = state.schedule[state.scheduleIndex];
    if (!next || next.tick > state.tick) break;
    state.pending.push(next);
    state.scheduleIndex += 1;
  }
  while (aliveCount(state) < MAX_ALIVE) {
    const next = state.pending.shift();
    if (!next) break;
    spawnEnemy(state, next);
  }
}
