import { describe, expect, it } from 'vitest';
import { WORLD } from '../config';
import { killEnemy } from './enemies';
import { addEnemy, emptyState, runTicks } from './testing';
import type { EnemyKind, GameState } from './types';

/** Kills a fresh enemy at the contact line and returns the points it gave. */
function kill(state: GameState, kind: EnemyKind = 'walker', head = false): number {
  const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind });
  const before = state.score;
  killEnemy(state, enemy, head);
  return state.score - before;
}

describe('kill points', () => {
  it.each([
    ['walker', 100],
    ['runner', 150],
    ['brute', 250],
  ] as const)('a first %s kill gives %i points and no combo bonus', (kind, points) => {
    const state = emptyState();
    expect(kill(state, kind)).toBe(points);
    expect(state.combo).toBe(1);
  });

  it('adds 25 for a headshot', () => {
    const state = emptyState();
    expect(kill(state, 'walker', true)).toBe(125);
    expect(state.stats.headshots).toBe(1);
    expect(state.stats.kills).toBe(1);
  });

  it('does not count a body kill as a headshot', () => {
    const state = emptyState();
    kill(state, 'walker', false);
    expect(state.stats.headshots).toBe(0);
  });

  it('emits a Kill event with the points', () => {
    const state = emptyState();
    kill(state, 'runner', true);
    expect(state.events).toContainEqual({
      type: 'Kill',
      enemyId: 1,
      window: 0,
      points: 175,
      head: true,
    });
  });
});

describe('combo', () => {
  it('adds 10 per extra kill and caps the bonus at 40', () => {
    const state = emptyState();
    const gained = Array.from({ length: 7 }, () => kill(state));
    expect(gained).toEqual([100, 110, 120, 130, 140, 140, 140]);
    expect(state.combo).toBe(7);
  });

  it('keeps the combo for exactly 5 seconds', () => {
    const state = emptyState();
    kill(state);
    state.tick = 300;
    expect(kill(state)).toBe(110);
  });

  it('restarts the combo after more than 5 seconds without a kill', () => {
    const state = emptyState();
    kill(state);
    state.tick = 301;
    expect(kill(state)).toBe(100);
    expect(state.combo).toBe(1);
  });

  it('resets the combo in the step after more than 5 seconds', () => {
    const state = emptyState();
    kill(state);
    runTicks(state, 301);
    expect(state.combo).toBe(1);
    runTicks(state, 1);
    expect(state.combo).toBe(0);
  });

  it('resets the combo when the player is hit', () => {
    const state = emptyState();
    kill(state);
    kill(state);
    expect(state.combo).toBe(2);
    addEnemy(state, { window: 1, phase: 'inside', distance: WORLD.insideDistance, timer: 89 });
    runTicks(state, 1);
    expect(state.player.hp).toBe(90);
    expect(state.combo).toBe(0);
    expect(kill(state)).toBe(100);
  });
});

describe('best combo', () => {
  it('starts at 0', () => {
    expect(emptyState().stats.bestCombo).toBe(0);
  });

  it('follows the combo while it grows', () => {
    const state = emptyState();
    kill(state);
    kill(state);
    kill(state);
    expect(state.combo).toBe(3);
    expect(state.stats.bestCombo).toBe(3);
  });

  it('keeps the best value after the combo resets on a player hit', () => {
    const state = emptyState();
    for (let i = 0; i < 4; i += 1) kill(state);
    addEnemy(state, { window: 1, phase: 'inside', distance: WORLD.insideDistance, timer: 89 });
    runTicks(state, 1);
    expect(state.combo).toBe(0);
    expect(state.stats.bestCombo).toBe(4);
    kill(state);
    expect(state.combo).toBe(1);
    expect(state.stats.bestCombo).toBe(4);
  });

  it('keeps the best value after the combo times out, and a longer one replaces it', () => {
    const state = emptyState();
    kill(state);
    kill(state);
    state.tick = 400;
    kill(state);
    expect(state.combo).toBe(1);
    expect(state.stats.bestCombo).toBe(2);
    kill(state);
    kill(state);
    expect(state.stats.bestCombo).toBe(3);
  });
});

describe('block bonus', () => {
  it('gives +200 when none of the enemies of the block remain', () => {
    const state = emptyState();
    state.tick = 1619;
    runTicks(state, 1);
    expect(state.tick).toBe(1620);
    expect(state.score).toBe(200);
    expect(state.stats.cleared).toBe(1);
    expect(state.events).toContainEqual({ type: 'BlockEnd', wave: 1, cleared: true });
  });

  it('gives nothing when an enemy of the block is still alive', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'queued', wave: 1 });
    state.tick = 1619;
    runTicks(state, 1);
    expect(state.score).toBe(0);
    expect(state.stats.cleared).toBe(0);
    expect(state.events).toContainEqual({ type: 'BlockEnd', wave: 1, cleared: false });
  });

  it('gives nothing when an enemy of the block is still waiting for the 24 cap', () => {
    const state = emptyState();
    state.pending.push({ tick: 1000, window: 0, kind: 'walker', wave: 1 });
    state.tick = 1619;
    runTicks(state, 1);
    expect(state.stats.cleared).toBe(0);
  });

  it('only looks at the enemies of its own block, and survivors stay', () => {
    const state = emptyState();
    const survivor = addEnemy(state, { window: 0, phase: 'queued', wave: 1 });
    state.tick = 1619;
    runTicks(state, 1);
    expect(state.stats.cleared).toBe(0);
    expect(survivor.phase).not.toBe('dead');
    expect(state.enemies).toContain(survivor);
    state.tick = 3239;
    addEnemy(state, { window: 1, phase: 'queued', wave: 3 });
    runTicks(state, 1);
    expect(state.stats.cleared).toBe(1);
    expect(state.score).toBe(200);
  });

  it('ignores dead enemies of the block', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'dead', wave: 1 });
    state.tick = 1619;
    runTicks(state, 1);
    expect(state.stats.cleared).toBe(1);
  });
});

describe('end of the run', () => {
  it('is survived at tick 8100 with +500 on top of the last block bonus', () => {
    const state = emptyState();
    state.tick = 8098;
    runTicks(state, 1);
    expect(state.status).toBe('running');
    runTicks(state, 1);
    expect(state.tick).toBe(8100);
    expect(state.status).toBe('survived');
    expect(state.score).toBe(700);
    expect(state.events).toContainEqual({ type: 'RunEnd', status: 'survived' });
  });

  it('stops after the run ended', () => {
    const state = emptyState();
    state.tick = 8099;
    runTicks(state, 1);
    runTicks(state, 5);
    expect(state.tick).toBe(8100);
    expect(state.score).toBe(700);
  });

  it('is overrun when HP reaches 0 on the last tick, with no survival bonus', () => {
    const state = emptyState();
    state.tick = 8099;
    state.player.hp = 10;
    addEnemy(state, { window: 0, phase: 'inside', distance: WORLD.insideDistance, timer: 89 });
    runTicks(state, 1);
    expect(state.status).toBe('overrun');
    expect(state.score).toBe(0);
  });

  it('is overrun when idle: the enemies get in and the player dies before tick 8100', () => {
    const state = emptyState();
    state.schedule = [];
    for (let i = 0; i < 10; i += 1) {
      addEnemy(state, { window: 0, phase: 'inside', distance: WORLD.insideDistance });
    }
    runTicks(state, 8100);
    expect(state.status).toBe('overrun');
    expect(state.tick).toBeLessThan(8100);
    expect(state.player.hp).toBe(0);
  });
});
