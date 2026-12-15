import { describe, expect, it } from 'vitest';
import { RUN_TICKS } from '../config';
import { getMetrics } from './metrics';
import { createGameState } from './state';
import { step } from './step';
import { IDLE, input, missAll } from './testing';
import type { GameState, PelletResult, ShotResolver, TickInput } from './types';

/** Shoots the nearest enemy that is not inside, in the head, on every pellet. */
function botResolver(state: GameState): ShotResolver {
  return (request) => {
    let target: { id: number; distance: number } | null = null;
    for (const enemy of state.enemies) {
      if (enemy.phase === 'dead' || enemy.phase === 'inside') continue;
      if (target === null || enemy.distance < target.distance) {
        target = { id: enemy.id, distance: enemy.distance };
      }
    }
    const result: PelletResult =
      target === null ? { target: 'miss' } : { target: 'enemy', enemyId: target.id, head: true };
    return Array.from({ length: request.pellets }, () => result);
  };
}

const clickEveryTick: TickInput = input({ fire: true, fireEdge: true });

function playIdle(): GameState {
  const state = createGameState();
  for (let i = 0; i < RUN_TICKS; i += 1) step(state, IDLE, missAll);
  return state;
}

function playBot(): GameState {
  const state = createGameState();
  const resolver = botResolver(state);
  for (let i = 0; i < RUN_TICKS; i += 1) step(state, clickEveryTick, resolver);
  return state;
}

describe('full run with the real wave schedule', () => {
  it('ends overrun when the player does nothing', () => {
    const state = playIdle();
    expect(state.status).toBe('overrun');
    expect(state.tick).toBeLessThan(RUN_TICKS);
    expect(state.player.hp).toBe(0);
    expect(state.stats.kills).toBe(0);
    expect(state.stats.damageTaken).toBe(100);
    expect(getMetrics(state).awareness).toBe(0);
    expect(getMetrics(state).aim).toBe('N/A');
  });

  it('is deterministic: two idle runs end in the same state', () => {
    expect(playIdle()).toEqual(playIdle());
  });

  it('is deterministic: two scripted runs end in the same state', () => {
    expect(playBot()).toEqual(playBot());
  });

  it('lets a scripted shooter survive the 135 seconds and keep the books straight', () => {
    const state = playBot();
    expect(state.status).toBe('survived');
    expect(state.tick).toBe(RUN_TICKS);
    expect(state.stats.kills).toBe(80);
    expect(state.stats.headshots).toBe(80);
    expect(state.stats.hits).toBeLessThanOrEqual(state.stats.shots);
    expect(state.stats.damageTaken).toBe(0);
    expect(state.stats.cleared).toBe(5);
    // 45 walkers, 25 runners and 10 brutes (10750), 80 headshots (2000), 5 blocks (1000),
    // survival (500), plus whatever the combo added.
    expect(state.score).toBeGreaterThanOrEqual(14250);
  });
});
