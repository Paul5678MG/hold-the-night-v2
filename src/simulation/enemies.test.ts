import { describe, expect, it } from 'vitest';
import { ENEMIES, QUEUE_SPACING, SPAWN_Z, WORLD } from '../config';
import { spawnEnemy } from './enemies';
import { addEnemy, emptyState, runTicks, setBoards } from './testing';
import type { EnemyKind, GameState, WindowId } from './types';
import { getWindow } from './windows';

function spawnNow(state: GameState, window: WindowId, kind: EnemyKind = 'walker') {
  return spawnEnemy(state, { tick: 0, window, kind, wave: 1 });
}

describe('walking to the window', () => {
  it.each([
    ['walker', 250],
    ['runner', 125],
    ['brute', 399],
  ] as const)('a %s from the spawn line reaches the contact line after %i ticks', (kind, ticks) => {
    const state = emptyState();
    const enemy = spawnNow(state, 0, kind);
    runTicks(state, ticks - 1);
    expect(enemy.phase).toBe('walking');
    expect(enemy.distance).toBeGreaterThan(WORLD.waitZ);
    runTicks(state, 1);
    expect(enemy.phase).toBe('attacking');
    expect(enemy.distance).toBe(WORLD.waitZ);
  });

  it('walks at the speed of its kind, per tick', () => {
    const state = emptyState();
    const enemy = spawnNow(state, 2, 'runner');
    runTicks(state, 60);
    expect(enemy.distance).toBeCloseTo(SPAWN_Z - ENEMIES.runner.speed, 9);
  });

  it('spawns a second enemy of the same tick 1.18 m behind the first', () => {
    const state = emptyState();
    const first = spawnNow(state, 1);
    const second = spawnNow(state, 1);
    expect(second.distance).toBeCloseTo(first.distance + QUEUE_SPACING, 10);
    expect(getWindow(state, 1).queue).toEqual([first.id, second.id]);
  });
});

describe('queue', () => {
  it('keeps enemies 1.18 m apart behind the first one', () => {
    const state = emptyState();
    const first = addEnemy(state, { window: 0, phase: 'walking', distance: 9 });
    const second = addEnemy(state, { window: 0, phase: 'walking', distance: 12 });
    const third = addEnemy(state, { window: 0, phase: 'walking', distance: 14 });
    runTicks(state, 200);
    expect(first.distance).toBe(WORLD.waitZ);
    expect(second.distance).toBeCloseTo(WORLD.waitZ + QUEUE_SPACING, 9);
    expect(third.distance).toBeCloseTo(WORLD.waitZ + 2 * QUEUE_SPACING, 9);
    expect([first.phase, second.phase, third.phase]).toEqual(['attacking', 'queued', 'queued']);
  });

  it('never lets a fast runner run through the slow brute in front of it', () => {
    const state = emptyState();
    const brute = addEnemy(state, { window: 3, phase: 'walking', kind: 'brute', distance: 13 });
    const runner = addEnemy(state, { window: 3, phase: 'walking', kind: 'runner', distance: 14.2 });
    for (let i = 0; i < 300; i += 1) {
      runTicks(state, 1);
      expect(runner.distance).toBeGreaterThanOrEqual(brute.distance + QUEUE_SPACING - 1e-9);
    }
  });

  it('lets only the first enemy attack the boards', () => {
    const state = emptyState();
    const first = addEnemy(state, { window: 0, phase: 'attacking' });
    const second = addEnemy(state, { window: 0, phase: 'queued' });
    runTicks(state, 90);
    expect(getWindow(state, 0).boards).toBe(2);
    expect(first.phase).toBe('attacking');
    expect(second.phase).toBe('queued');
    expect(second.distance).toBeCloseTo(WORLD.waitZ + QUEUE_SPACING, 10);
  });

  it('moves the next enemy to the front slot when the first one dies', () => {
    const state = emptyState();
    const first = addEnemy(state, { window: 0, phase: 'attacking' });
    const second = addEnemy(state, { window: 0, phase: 'queued' });
    first.phase = 'dead';
    getWindow(state, 0).queue.shift();
    runTicks(state, 50);
    expect(second.distance).toBe(WORLD.waitZ);
    expect(second.phase).toBe('attacking');
  });

  it('removes dead enemies from the list on the next tick', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'dead' });
    runTicks(state, 1);
    expect(state.enemies).toHaveLength(0);
  });
});

describe('inside the cabin', () => {
  it('walks from the landing line to 1.55 m from the player', () => {
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'inside' });
    expect(enemy.distance).toBe(WORLD.landZ);
    runTicks(state, 162);
    expect(enemy.distance).toBeGreaterThan(WORLD.insideDistance);
    runTicks(state, 1);
    expect(enemy.distance).toBe(WORLD.insideDistance);
  });

  it('hits the player every attack interval with its damage', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'inside', distance: WORLD.insideDistance });
    const events = runTicks(state, 180);
    const hitTicks = events.flatMap((tickEvents, index) =>
      tickEvents.some((e) => e.type === 'PlayerHit') ? [index] : [],
    );
    expect(hitTicks).toEqual([89, 179]);
    expect(state.player.hp).toBe(80);
    expect(state.stats.damageTaken).toBe(20);
  });

  it.each([
    ['walker', 10, 90],
    ['runner', 15, 72],
    ['brute', 25, 120],
  ] as const)('a %s deals %i damage every %i ticks', (kind, damage, interval) => {
    const state = emptyState();
    addEnemy(state, { window: 2, phase: 'inside', kind, distance: WORLD.insideDistance });
    runTicks(state, interval - 1);
    expect(state.player.hp).toBe(100);
    runTicks(state, 1);
    expect(state.player.hp).toBe(100 - damage);
  });

  it('ends the run as overrun when HP reaches 0, and HP never goes below 0', () => {
    const state = emptyState();
    state.player.hp = 5;
    addEnemy(state, { window: 0, phase: 'inside', kind: 'brute', distance: WORLD.insideDistance });
    runTicks(state, 120);
    expect(state.player.hp).toBe(0);
    expect(state.stats.damageTaken).toBe(5);
    expect(state.status).toBe('overrun');
    expect(state.events).toContainEqual({ type: 'RunEnd', status: 'overrun' });
  });

  it('emits one PlayerHit and one RunEnd when two enemies hit on the same tick and the first kills', () => {
    const state = emptyState();
    state.player.hp = 10;
    for (const window of [0, 1] as const) {
      addEnemy(state, {
        window,
        phase: 'inside',
        distance: WORLD.insideDistance,
        timer: 89,
      });
    }
    runTicks(state, 1);
    const hits = state.events.filter((e) => e.type === 'PlayerHit');
    const ends = state.events.filter((e) => e.type === 'RunEnd');
    expect(ends).toEqual([{ type: 'RunEnd', status: 'overrun' }]);
    expect(hits).toHaveLength(1);
    expect(hits.every((e) => e.type === 'PlayerHit' && e.damage > 0)).toBe(true);
    expect(state.player.hp).toBe(0);
    expect(state.stats.damageTaken).toBe(10);
  });

  it('does nothing else after the run ended on that tick', () => {
    const state = emptyState();
    state.player.hp = 10;
    addEnemy(state, { window: 0, phase: 'inside', distance: WORLD.insideDistance, timer: 89 });
    const walker = addEnemy(state, { window: 1, phase: 'walking', distance: 9 });
    runTicks(state, 1);
    expect(state.status).toBe('overrun');
    expect(walker.distance).toBe(9);
  });

  it('stops the simulation after the run ended', () => {
    const state = emptyState();
    state.status = 'overrun';
    const tick = state.tick;
    runTicks(state, 10);
    expect(state.tick).toBe(tick);
  });

  it('keeps attacking enemies that are not first in other windows independent', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'attacking' });
    addEnemy(state, { window: 1, phase: 'attacking' });
    runTicks(state, 90);
    expect(getWindow(state, 0).boards).toBe(2);
    expect(getWindow(state, 1).boards).toBe(2);
    setBoards(state, 2, 3);
    expect(getWindow(state, 2).boards).toBe(3);
  });
});
