import { describe, expect, it } from 'vitest';
import { WORLD } from '../config';
import { addEnemy, emptyState, runTicks, setBoards } from './testing';
import { getWindow } from './windows';

describe('boards', () => {
  it.each([
    ['walker', 90],
    ['runner', 72],
    ['brute', 60],
  ] as const)('a %s removes one board every %i ticks', (kind, interval) => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'attacking', kind });
    runTicks(state, interval - 1);
    expect(getWindow(state, 0).boards).toBe(3);
    const events = runTicks(state, 1)[0] ?? [];
    expect(getWindow(state, 0).boards).toBe(2);
    expect(events).toContainEqual({ type: 'BoardBroken', window: 0, boards: 2, enemyId: 1 });
    runTicks(state, interval);
    expect(getWindow(state, 0).boards).toBe(1);
  });

  it('starts the interval when the enemy arrives at the contact line', () => {
    const state = emptyState();
    const enemy = addEnemy(state, {
      window: 1,
      phase: 'walking',
      distance: WORLD.waitZ + 0.01,
    });
    runTicks(state, 1);
    expect(enemy.phase).toBe('attacking');
    runTicks(state, 89);
    expect(getWindow(state, 1).boards).toBe(3);
    runTicks(state, 1);
    expect(getWindow(state, 1).boards).toBe(2);
  });

  it('breaks the glass with the last board and starts the climb on the same tick', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    const enemy = addEnemy(state, { window: 0, phase: 'attacking' });
    runTicks(state, 89);
    expect(enemy.phase).toBe('attacking');
    const events = runTicks(state, 1)[0] ?? [];
    expect(getWindow(state, 0).boards).toBe(0);
    expect(enemy.phase).toBe('climbing');
    expect(events).toContainEqual({ type: 'BoardBroken', window: 0, boards: 0, enemyId: enemy.id });
    expect(events).toContainEqual({ type: 'ClimbStart', enemyId: enemy.id, window: 0 });
  });

  it('keeps a board that is placed while the enemy is still attacking', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', timer: 50 });
    setBoards(state, 0, 2);
    runTicks(state, 40);
    expect(getWindow(state, 0).boards).toBe(1);
    expect(enemy.phase).toBe('attacking');
  });
});
