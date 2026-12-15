import { describe, expect, it } from 'vitest';
import { MAX_ALIVE, SPAWN_Z, WAVES } from '../config';
import { aliveCount } from './enemies';
import { createGameState } from './state';
import { addEnemy } from './testing';
import type { EnemyKind } from './types';
import { buildRunSchedule, buildWave, spawnDue } from './waves';

function countKinds(wave: 1 | 2 | 3 | 4 | 5): Record<EnemyKind, number> {
  const counts: Record<EnemyKind, number> = { walker: 0, runner: 0, brute: 0 };
  for (const spawn of buildWave(wave)) counts[spawn.kind] += 1;
  return counts;
}

describe('buildWave', () => {
  it('has 8, 12, 16, 20 and 24 enemies and 80 in total', () => {
    const lengths = ([1, 2, 3, 4, 5] as const).map((wave) => buildWave(wave).length);
    expect(lengths).toEqual([8, 12, 16, 20, 24]);
    expect(lengths.reduce((a, b) => a + b, 0)).toBe(80);
  });

  it('has the kinds of the spec in every block', () => {
    ([1, 2, 3, 4, 5] as const).forEach((wave, index) => {
      expect(countKinds(wave)).toEqual(WAVES.composition[index]);
    });
  });

  it('spawns wave 1 at the hand-computed ticks and windows', () => {
    const wave = buildWave(1);
    expect(wave.map((s) => s.tick)).toEqual([300, 442, 585, 727, 870, 1012, 1155, 1297]);
    expect(wave.map((s) => s.window)).toEqual([0, 1, 2, 3, 2, 3, 0, 1]);
    expect(wave.every((s) => s.kind === 'walker')).toBe(true);
  });

  it('spawns wave 2 kinds in the order given by the spec formula', () => {
    const kinds = buildWave(2).map((s) => s.kind);
    expect(kinds).toEqual([
      'walker',
      'walker',
      'walker',
      'runner',
      'runner',
      'runner',
      'runner',
      'walker',
      'walker',
      'walker',
      'walker',
      'walker',
    ]);
    const wave = buildWave(2);
    expect(wave[0]?.tick).toBe(1920);
    expect(wave[11]?.tick).toBe(1920 + 1045);
    expect(wave.slice(0, 6).map((s) => s.window)).toEqual([1, 2, 3, 0, 3, 0]);
  });

  it('spawns wave 3 enemy 5 at a hand-computed tick, window and kind', () => {
    const spawn = buildWave(3)[5];
    expect(spawn).toEqual({ tick: 3240 + 300 + 356, window: 1, kind: 'brute', wave: 3 });
    expect(buildWave(3)[6]?.kind).toBe('runner');
  });

  it('keeps every spawn inside its own block', () => {
    ([1, 2, 3, 4, 5] as const).forEach((wave) => {
      for (const spawn of buildWave(wave)) {
        expect(spawn.tick).toBeGreaterThanOrEqual((wave - 1) * 1620 + 300);
        expect(spawn.tick).toBeLessThan(wave * 1620);
      }
    });
  });

  it('joins the five waves in time order for the whole run', () => {
    const schedule = buildRunSchedule();
    expect(schedule).toHaveLength(80);
    for (let i = 1; i < schedule.length; i += 1) {
      expect(schedule[i]?.tick).toBeGreaterThanOrEqual(schedule[i - 1]?.tick ?? 0);
    }
  });
});

describe('spawnDue', () => {
  it('does nothing before the first spawn tick', () => {
    const state = createGameState();
    state.tick = 299;
    spawnDue(state);
    expect(state.enemies).toHaveLength(0);
    expect(state.pending).toHaveLength(0);
  });

  it('spawns the first enemy at tick 300 at the spawn line and in its window queue', () => {
    const state = createGameState();
    state.tick = 300;
    spawnDue(state);
    expect(state.enemies).toHaveLength(1);
    const enemy = state.enemies[0];
    expect(enemy).toMatchObject({ kind: 'walker', window: 0, wave: 1, phase: 'walking', hp: 80 });
    expect(enemy?.distance).toBeCloseTo(SPAWN_Z, 10);
    expect(state.windows[0]?.queue).toEqual([enemy?.id]);
    expect(state.events).toContainEqual({ type: 'Spawn', enemyId: enemy?.id, window: 0 });
  });

  it('never has more than 24 alive and keeps the extra spawns in order', () => {
    const state = createGameState();
    for (let i = 0; i < MAX_ALIVE; i += 1) addEnemy(state, { window: 3, phase: 'queued' });
    state.tick = 300;
    spawnDue(state);
    state.tick = 442;
    spawnDue(state);
    expect(aliveCount(state)).toBe(MAX_ALIVE);
    expect(state.pending.map((s) => s.tick)).toEqual([300, 442]);

    const victim = state.enemies[0];
    if (!victim) throw new Error('missing enemy');
    victim.phase = 'dead';
    spawnDue(state);
    expect(aliveCount(state)).toBe(MAX_ALIVE);
    expect(state.pending.map((s) => s.tick)).toEqual([442]);
    expect(state.enemies.at(-1)).toMatchObject({ window: 0, wave: 1 });
  });

  it('does not count dead enemies as alive', () => {
    const state = createGameState();
    addEnemy(state, { window: 0, phase: 'dead' });
    addEnemy(state, { window: 0, phase: 'walking' });
    expect(aliveCount(state)).toBe(1);
  });

  it('spawns each scheduled enemy exactly once', () => {
    const state = createGameState();
    for (let tick = 0; tick < 1620; tick += 1) {
      state.tick = tick;
      spawnDue(state);
    }
    expect(state.enemies).toHaveLength(8);
    expect(state.pending).toHaveLength(0);
  });
});
