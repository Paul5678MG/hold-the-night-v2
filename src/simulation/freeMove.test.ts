import { describe, expect, it } from 'vitest';
import { ENEMIES, FREE_MOVE, MODE_TIMING, SCORING, TICK_RATE, WEAPONS } from '../config';
import { createGameState } from './state';
import { addEnemy, emptyState, input, runTicks, setBoards } from './testing';
import type { Enemy, GameState } from './types';
import { buildRunSchedule } from './waves';

const STEP = FREE_MOVE.walkSpeed / TICK_RATE;

function walking(forward: number, right: number, yaw = 0) {
  return input({ move: { forward, right, yaw } });
}

function gapToPlayer(state: GameState, enemy: Enemy): number {
  return Math.hypot((enemy.x ?? 0) - state.player.x, (enemy.z ?? 0) - state.player.z);
}

describe('free move run', () => {
  it('starts with the player at the centre and two boards per window', () => {
    const state = createGameState('freeMove');
    expect(state.mode).toBe('freeMove');
    expect(state.player.x).toBe(0);
    expect(state.player.z).toBe(0);
    expect(state.windows.map((window) => window.boards)).toEqual([2, 2, 2, 2]);
  });

  it('keeps Sprint at three boards and a fixed player', () => {
    const state = createGameState();
    expect(state.mode).toBe('sprint');
    expect(state.windows.map((window) => window.boards)).toEqual([3, 3, 3, 3]);
  });

  it('lasts 170 seconds in five blocks of 34 seconds', () => {
    expect(MODE_TIMING.freeMove.runTicks).toBe(170 * TICK_RATE);
    expect(MODE_TIMING.freeMove.blockTicks).toBe(34 * TICK_RATE);
    const state = emptyState('freeMove');
    runTicks(state, MODE_TIMING.freeMove.runTicks - 1);
    expect(state.status).toBe('running');
    runTicks(state, 1);
    expect(state.status).toBe('survived');
  });

  it('starts a new block every 34 seconds', () => {
    const state = emptyState('freeMove');
    const events = runTicks(state, 34 * TICK_RATE + 1);
    const starts = events.flatMap((tick, index) =>
      tick.some((event) => event.type === 'WaveStart') ? [index] : [],
    );
    expect(starts).toEqual([0, 34 * TICK_RATE]);
  });

  it('spreads the spawns of a block over 26 seconds after the 5 s preparation', () => {
    const schedule = buildRunSchedule('freeMove');
    expect(schedule).toHaveLength(80);
    const first = schedule.filter((spawn) => spawn.wave === 1);
    expect(first[0]?.tick).toBe(300);
    const n = first.length;
    expect(first.at(-1)?.tick).toBe(300 + Math.floor(((n - 1) * 26 * 60) / n));
    const second = schedule.find((spawn) => spawn.wave === 2);
    expect(second?.tick).toBe(34 * TICK_RATE + 300);
  });

  it('leaves the Sprint schedule unchanged', () => {
    expect(buildRunSchedule()).toEqual(buildRunSchedule('sprint'));
    expect(buildRunSchedule().find((spawn) => spawn.wave === 2)?.tick).toBe(27 * TICK_RATE + 300);
  });
});

describe('walking', () => {
  it('moves 3.55 m/s along the view direction', () => {
    const state = emptyState('freeMove');
    runTicks(state, TICK_RATE, walking(1, 0));
    expect(state.player.z).toBeCloseTo(FREE_MOVE.walkSpeed, 6);
    expect(state.player.x).toBeCloseTo(0, 9);
  });

  it('moves relative to the view: forward while looking right goes along +x', () => {
    const state = emptyState('freeMove');
    runTicks(state, 10, walking(1, 0, Math.PI / 2));
    expect(state.player.x).toBeCloseTo(10 * STEP, 6);
    expect(state.player.z).toBeCloseTo(0, 6);
  });

  it('strafes right of the view', () => {
    const state = emptyState('freeMove');
    runTicks(state, 10, walking(0, 1));
    expect(state.player.x).toBeCloseTo(10 * STEP, 6);
    runTicks(state, 10, walking(0, -1));
    expect(state.player.x).toBeCloseTo(0, 6);
  });

  it('is not faster on diagonals', () => {
    const state = emptyState('freeMove');
    runTicks(state, 30, walking(1, 1));
    expect(Math.hypot(state.player.x, state.player.z)).toBeCloseTo(30 * STEP, 6);
  });

  it('stays within 5.04 m of the centre on each axis', () => {
    const state = emptyState('freeMove');
    runTicks(state, 600, walking(1, 1));
    expect(state.player.x).toBeCloseTo(FREE_MOVE.limit, 9);
    expect(state.player.z).toBeCloseTo(FREE_MOVE.limit, 9);
    runTicks(state, 1200, walking(-1, -1));
    expect(state.player.x).toBeCloseTo(-FREE_MOVE.limit, 9);
    expect(state.player.z).toBeCloseTo(-FREE_MOVE.limit, 9);
  });

  it('does not move without input, and never moves in Sprint', () => {
    const free = emptyState('freeMove');
    runTicks(free, 30);
    expect([free.player.x, free.player.z]).toEqual([0, 0]);

    const sprint = emptyState();
    runTicks(sprint, 30, walking(1, 1));
    expect([sprint.player.x, sprint.player.z]).toEqual([0, 0]);
  });
});

describe('building', () => {
  function atRange(distanceToWindowA: number) {
    const state = emptyState('freeMove');
    state.player.z = 7 - distanceToWindowA;
    return state;
  }

  it('places a board after 60 ticks of E within 3.5 m of the window centre', () => {
    const state = atRange(3.4);
    runTicks(state, SCORING.repairTicks, input({ repairWindow: 0 }));
    expect(state.windows[0]?.boards).toBe(3);
    expect(state.stats.repairs).toBe(1);
  });

  it('does nothing out of range', () => {
    const state = atRange(3.6);
    runTicks(state, SCORING.repairTicks * 2, input({ repairWindow: 0 }));
    expect(state.windows[0]?.boards).toBe(2);
    expect(state.player.repair).toBeNull();
  });

  it('measures the range on the floor from the window centre, not the wall', () => {
    const state = emptyState('freeMove');
    state.player.x = 3;
    state.player.z = 7 - 1.9;
    // sqrt(3^2 + 1.9^2) is about 3.55, so this is out of range
    runTicks(state, SCORING.repairTicks, input({ repairWindow: 0 }));
    expect(state.windows[0]?.boards).toBe(2);
  });

  it('works for every window', () => {
    const state = emptyState('freeMove');
    state.player.x = 5;
    state.player.z = 0;
    runTicks(state, SCORING.repairTicks, input({ repairWindow: 1 }));
    expect(state.windows[1]?.boards).toBe(3);
  });

  it('loses the partial progress when leaving the range', () => {
    const state = atRange(3.4);
    runTicks(state, 30, input({ repairWindow: 0 }));
    expect(state.player.repair?.progress).toBe(30);
    state.player.z = 0;
    runTicks(state, 1, input({ repairWindow: 0 }));
    expect(state.player.repair).toBeNull();
    state.player.z = 3.6;
    runTicks(state, 59, input({ repairWindow: 0 }));
    expect(state.windows[0]?.boards).toBe(2);
  });

  it('allows walking while building', () => {
    const state = atRange(3.4);
    runTicks(
      state,
      SCORING.repairTicks,
      input({ repairWindow: 0, move: { forward: 1, right: 0, yaw: 0 } }),
    );
    expect(state.windows[0]?.boards).toBe(3);
    expect(state.player.z).toBeGreaterThan(3.6);
  });

  it('does not block firing when out of range', () => {
    const state = emptyState('freeMove');
    runTicks(state, 1, input({ fire: true, fireEdge: true, repairWindow: 0 }));
    expect(state.player.ammo).toBe(WEAPONS.sentinel.magazine - 1);
  });
});

describe('reload with R', () => {
  it('starts a normal reload when the magazine is not full', () => {
    const state = emptyState('freeMove');
    state.player.ammo = 3;
    const events = runTicks(state, 1, input({ reload: true }));
    expect(state.player.reload).toBe(WEAPONS.sentinel.reloadTicks);
    expect(events[0]).toContainEqual({ type: 'ReloadStart', weapon: 'sentinel' });
    runTicks(state, WEAPONS.sentinel.reloadTicks);
    expect(state.player.ammo).toBe(WEAPONS.sentinel.magazine);
    expect(state.player.reload).toBeNull();
  });

  it('does nothing with a full magazine', () => {
    const state = emptyState('freeMove');
    runTicks(state, 1, input({ reload: true }));
    expect(state.player.reload).toBeNull();
  });

  it('does not restart a reload in progress', () => {
    const state = emptyState('freeMove');
    state.player.ammo = 3;
    runTicks(state, 1, input({ reload: true }));
    const left = state.player.reload;
    runTicks(state, 10, input({ reload: true }));
    expect(state.player.reload).toBe((left ?? 0) - 10);
  });

  it('is blocked while building', () => {
    const state = emptyState('freeMove');
    state.player.z = 4;
    state.player.ammo = 3;
    runTicks(state, 1, input({ reload: true, repairWindow: 0 }));
    expect(state.player.reload).toBeNull();
  });

  it('is only for Free Move', () => {
    const state = emptyState();
    state.player.ammo = 3;
    runTicks(state, 1, input({ reload: true }));
    expect(state.player.reload).toBeNull();
  });
});

describe('enemies inside chase the player', () => {
  it('lands at the window and walks toward the player', () => {
    const state = emptyState('freeMove');
    setBoards(state, 0, 0);
    state.player.x = -3;
    state.player.z = -2;
    const enemy = addEnemy(state, { window: 0, phase: 'climbing', timer: SCORING.climbTicks - 1 });
    runTicks(state, 1);
    expect(enemy.phase).toBe('inside');
    expect(enemy.z).toBeCloseTo(5.88, 6);
    const before = gapToPlayer(state, enemy);
    runTicks(state, 60);
    const after = gapToPlayer(state, enemy);
    expect(after).toBeCloseTo(before - ENEMIES.walker.speed, 3);
  });

  it('follows the player as they move', () => {
    const state = emptyState('freeMove');
    const enemy = addEnemy(state, { window: 0, phase: 'inside' });
    enemy.x = 0;
    enemy.z = 5.88;
    state.player.x = 4;
    state.player.z = 0;
    runTicks(state, 30);
    expect(enemy.x).toBeGreaterThan(0);
    state.player.x = -4;
    runTicks(state, 120);
    expect(enemy.x).toBeLessThan(1);
  });

  it('stops at 1.36 m and attacks every attack interval', () => {
    const state = emptyState('freeMove');
    const enemy = addEnemy(state, { window: 0, phase: 'inside' });
    enemy.x = 0;
    enemy.z = 2;
    runTicks(state, 120);
    expect(gapToPlayer(state, enemy)).toBeCloseTo(FREE_MOVE.chaseStop, 6);
    expect(state.player.hp).toBeLessThan(100);
    const hp = state.player.hp;
    runTicks(state, ENEMIES.walker.attackTicks);
    expect(state.player.hp).toBe(hp - ENEMIES.walker.damage);
  });

  it('keeps Sprint enemies at 1.55 m on their window axis', () => {
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'inside' });
    runTicks(state, 300);
    expect(enemy.distance).toBeCloseTo(1.55, 6);
    expect(enemy.x).toBeUndefined();
  });
});
