import { describe, expect, it } from 'vitest';
import { QUEUE_SPACING, SCORING, WORLD } from '../config';
import { addEnemy, emptyState, hitAll, runTicks, setBoards } from './testing';
import type { GameEvent } from './types';
import { getWindow } from './windows';

const arrivesNextTick = WORLD.waitZ + 0.01;

function hasEvent(events: readonly GameEvent[], type: GameEvent['type']): boolean {
  return events.some((event) => event.type === type);
}

describe('arrival with no boards', () => {
  it('starts climbing on the same tick when the window has 0 boards', () => {
    const state = emptyState();
    setBoards(state, 0, 0);
    const enemy = addEnemy(state, { window: 0, phase: 'walking', distance: arrivesNextTick });
    const events = runTicks(state, 1)[0] ?? [];
    expect(enemy.phase).toBe('climbing');
    expect(events).toContainEqual({ type: 'ClimbStart', enemyId: enemy.id, window: 0 });
    expect(hasEvent(events, 'BoardBroken')).toBe(false);
  });

  it('does not wait a board interval for a Walker (90 ticks)', () => {
    const state = emptyState();
    setBoards(state, 2, 0);
    const enemy = addEnemy(state, { window: 2, phase: 'walking', distance: arrivesNextTick });
    runTicks(state, 2);
    expect(enemy.phase).toBe('climbing');
    expect(enemy.timer).toBe(1);
  });

  it('still uses the board interval with 1 board', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    const enemy = addEnemy(state, { window: 0, phase: 'walking', distance: arrivesNextTick });
    const events = runTicks(state, 90);
    expect(enemy.phase).toBe('attacking');
    expect(events.some((tick) => hasEvent(tick, 'ClimbStart'))).toBe(false);
    const last = runTicks(state, 1)[0] ?? [];
    expect(hasEvent(last, 'ClimbStart')).toBe(true);
    expect(enemy.phase).toBe('climbing');
  });

  it('climbs at once for a new arrival at a window with 0 boards and an empty queue', () => {
    const state = emptyState();
    setBoards(state, 3, 0);
    runTicks(state, 5);
    const enemy = addEnemy(state, { window: 3, phase: 'walking', distance: arrivesNextTick });
    runTicks(state, 1);
    expect(enemy.phase).toBe('climbing');
  });
});

describe('climbing', () => {
  it('lasts 78 ticks and then the enemy is inside at the landing line', () => {
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'climbing' });
    runTicks(state, SCORING.climbTicks - 1);
    expect(enemy.phase).toBe('climbing');
    const events = runTicks(state, 1)[0] ?? [];
    expect(enemy.phase).toBe('inside');
    expect(enemy.distance).toBe(WORLD.landZ);
    expect(events).toContainEqual({ type: 'EnemyInside', enemyId: enemy.id, window: 0 });
    expect(getWindow(state, 0).queue).toEqual([]);
  });

  it('keeps its lane even if boards are placed while it climbs', () => {
    const state = emptyState();
    setBoards(state, 1, 0);
    const enemy = addEnemy(state, { window: 1, phase: 'climbing' });
    runTicks(state, 10);
    setBoards(state, 1, 3);
    runTicks(state, SCORING.climbTicks - 10);
    expect(enemy.phase).toBe('inside');
    expect(enemy.window).toBe(1);
  });

  it('keeps climbing after a repair finishes on its window', () => {
    const state = emptyState();
    setBoards(state, 1, 0);
    const enemy = addEnemy(state, { window: 1, phase: 'climbing' });
    runTicks(state, 60, { fire: false, fireEdge: false, repairWindow: 1 });
    expect(getWindow(state, 1).boards).toBe(1);
    expect(enemy.phase).toBe('climbing');
    runTicks(state, 18);
    expect(enemy.phase).toBe('inside');
  });
});

describe('one climber per window', () => {
  it('keeps the front slot until the climber is inside, the next enemy waits 1.18 m behind', () => {
    const state = emptyState();
    setBoards(state, 0, 0);
    const climber = addEnemy(state, { window: 0, phase: 'climbing' });
    const next = addEnemy(state, { window: 0, phase: 'queued' });
    for (let i = 0; i < SCORING.climbTicks - 1; i += 1) {
      runTicks(state, 1);
      expect(climber.phase).toBe('climbing');
      expect(climber.distance).toBe(WORLD.waitZ);
      expect(getWindow(state, 0).queue[0]).toBe(climber.id);
      expect(next.phase).toBe('queued');
      expect(next.distance).toBeCloseTo(WORLD.waitZ + QUEUE_SPACING, 10);
    }
  });

  it('moves the next enemy to the front only after the climber is inside, then it climbs at once', () => {
    const state = emptyState();
    setBoards(state, 0, 0);
    const climber = addEnemy(state, { window: 0, phase: 'climbing' });
    const next = addEnemy(state, { window: 0, phase: 'queued' });
    let insideTick = -1;
    let nextClimbTick = -1;
    for (let i = 0; i < 260; i += 1) {
      const events = runTicks(state, 1)[0] ?? [];
      const climbing = state.enemies.filter((e) => e.phase === 'climbing' && e.window === 0);
      expect(climbing.length).toBeLessThanOrEqual(1);
      if (insideTick < 0 && climber.phase === 'inside') insideTick = i;
      if (
        nextClimbTick < 0 &&
        events.some((e) => e.type === 'ClimbStart' && e.enemyId === next.id)
      ) {
        nextClimbTick = i;
      }
    }
    expect(insideTick).toBe(SCORING.climbTicks - 1);
    expect(nextClimbTick).toBeGreaterThan(insideTick);
    expect(nextClimbTick - insideTick).toBeGreaterThanOrEqual(40);
    expect(nextClimbTick - insideTick).toBeLessThanOrEqual(50);
    expect(next.phase).toBe('inside');
  });

  it('frees the front slot at once when the climber is shot dead', () => {
    const state = emptyState();
    setBoards(state, 0, 0);
    const climber = addEnemy(state, { window: 0, phase: 'climbing' });
    const next = addEnemy(state, { window: 0, phase: 'queued' });
    runTicks(
      state,
      10,
      { fire: false, fireEdge: true, repairWindow: null },
      hitAll(climber.id, true),
    );
    expect(climber.phase).toBe('dead');
    expect(getWindow(state, 0).queue[0]).toBe(next.id);
    runTicks(state, 50);
    expect(next.phase).not.toBe('queued');
  });

  it('lets two different windows have one climber each at the same time', () => {
    const state = emptyState();
    setBoards(state, 0, 0);
    setBoards(state, 1, 0);
    const a = addEnemy(state, { window: 0, phase: 'walking', distance: arrivesNextTick });
    const b = addEnemy(state, { window: 1, phase: 'walking', distance: arrivesNextTick });
    runTicks(state, 1);
    expect([a.phase, b.phase]).toEqual(['climbing', 'climbing']);
  });
});
