import { describe, expect, it } from 'vitest';
import { SCORING } from '../config';
import { canRepair } from './repair';
import { addEnemy, emptyState, input, recordingResolver, runTicks, setBoards } from './testing';
import { step } from './step';
import type { TickInput } from './types';
import { getWindow } from './windows';

const hold = (window: 0 | 1 | 2 | 3): TickInput => input({ repairWindow: window });

describe('repair', () => {
  it('restores one board after 60 ticks of holding right click', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    runTicks(state, 59, hold(0));
    expect(getWindow(state, 0).boards).toBe(1);
    expect(state.player.repair).toEqual({ window: 0, progress: 59 });
    const events = runTicks(state, 1, hold(0))[0] ?? [];
    expect(getWindow(state, 0).boards).toBe(2);
    expect(events).toContainEqual({ type: 'BoardPlaced', window: 0, boards: 2 });
    expect(state.stats.repairs).toBe(1);
    expect(state.player.repair).toBeNull();
  });

  it('restores board 1 on a window with 0 boards', () => {
    const state = emptyState();
    setBoards(state, 2, 0);
    expect(canRepair(state, 2)).toBe(true);
    runTicks(state, SCORING.repairTicks, hold(2));
    expect(getWindow(state, 2).boards).toBe(1);
  });

  it('keeps repairing board after board while the button is held, up to 3', () => {
    const state = emptyState();
    setBoards(state, 1, 0);
    runTicks(state, 60 * 5, hold(1));
    expect(getWindow(state, 1).boards).toBe(3);
    expect(state.stats.repairs).toBe(3);
    expect(state.player.repair).toBeNull();
  });

  it('loses the partial progress when the button is released', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    runTicks(state, 59, hold(0));
    runTicks(state, 1);
    expect(state.player.repair).toBeNull();
    runTicks(state, 59, hold(0));
    expect(getWindow(state, 0).boards).toBe(1);
    runTicks(state, 1, hold(0));
    expect(getWindow(state, 0).boards).toBe(2);
  });

  it('loses the partial progress when looking at another window', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    setBoards(state, 1, 1);
    runTicks(state, 59, hold(0));
    runTicks(state, 59, hold(1));
    expect(getWindow(state, 0).boards).toBe(1);
    expect(getWindow(state, 1).boards).toBe(1);
    expect(state.player.repair).toEqual({ window: 1, progress: 59 });
  });

  it('loses the partial progress when a reload starts', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    runTicks(state, 30, hold(0));
    state.player.reload = 20;
    runTicks(state, 10, hold(0));
    expect(state.player.repair).toBeNull();
  });
});

describe('repair and reloading', () => {
  it('makes no progress during a reload and starts from 0 when the reload ends', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    state.player.reload = 3;
    runTicks(state, 2, hold(0));
    expect(state.player.reload).toBe(1);
    expect(state.player.repair).toBeNull();
    runTicks(state, 1, hold(0));
    expect(state.player.reload).toBeNull();
    expect(state.player.repair).toEqual({ window: 0, progress: 1 });
    runTicks(state, 58, hold(0));
    expect(getWindow(state, 0).boards).toBe(1);
    runTicks(state, 1, hold(0));
    expect(getWindow(state, 0).boards).toBe(2);
  });

  it('cannot start while reloading', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    state.player.reload = 10;
    expect(canRepair(state, 0)).toBe(false);
  });
});

describe('repair on a full window', () => {
  it('is ignored: no progress and firing stays allowed', () => {
    const state = emptyState();
    expect(canRepair(state, 0)).toBe(false);
    const { resolver, requests } = recordingResolver();
    step(state, input({ repairWindow: 0, fireEdge: true }), resolver);
    expect(state.player.repair).toBeNull();
    expect(requests).toHaveLength(1);
    runTicks(state, 100, hold(0));
    expect(state.player.repair).toBeNull();
    expect(getWindow(state, 0).boards).toBe(3);
  });
});

describe('firing while repairing', () => {
  it('is blocked while repair progress is active', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    const { resolver, requests } = recordingResolver();
    for (let i = 0; i < 30; i += 1) {
      step(state, input({ repairWindow: 0, fireEdge: true, fire: true }), resolver);
    }
    expect(requests).toHaveLength(0);
    expect(state.player.ammo).toBe(8);
    step(state, input({ fireEdge: true }), resolver);
    expect(requests).toHaveLength(1);
  });
});

describe('repair against a board break on the same tick', () => {
  it('resolves the repair first, so the last board is not lost', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', timer: 89 });
    state.player.repair = { window: 0, progress: 59 };
    runTicks(state, 1, hold(0));
    expect(getWindow(state, 0).boards).toBe(1);
    expect(enemy.phase).toBe('attacking');
  });

  it('breaks the last board and climbs when there is no repair on that tick', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', timer: 89 });
    runTicks(state, 1);
    expect(getWindow(state, 0).boards).toBe(0);
    expect(enemy.phase).toBe('climbing');
  });
});
