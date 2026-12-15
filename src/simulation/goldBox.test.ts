import { describe, expect, it } from 'vitest';
import { GOLD_BOX, WEAPONS } from '../config';
import { applyReward, collectGoldBox, expireGoldBox, spawnGoldBox } from './goldBox';
import { resolveShots } from './player';
import { createGameState } from './state';
import { step } from './step';
import { IDLE, addEnemy, input, missAll, pellets } from './testing';
import type { GameState, PelletResult } from './types';

const health = { kind: 'health', amount: 25 } as const;
const breakerReward = { kind: 'weapon', weapon: 'breaker' } as const;

function withBox(rewardIndex: number): GameState {
  const state = createGameState();
  state.goldBox = { window: 2, expiresTick: 9999, rewardIndex };
  return state;
}

describe('gold box rewards', () => {
  it('adds 25 HP and caps it at 100: 90 + 25 gives 100', () => {
    const state = createGameState();
    state.player.hp = 90;
    applyReward(state, health);
    expect(state.player.hp).toBe(100);
  });

  it('adds 25 HP below the cap: 70 + 25 gives 95', () => {
    const state = createGameState();
    state.player.hp = 70;
    applyReward(state, health);
    expect(state.player.hp).toBe(95);
  });

  it('keeps 100 HP at 100', () => {
    const state = createGameState();
    applyReward(state, health);
    expect(state.player.hp).toBe(100);
  });

  it('gives a new weapon with a full magazine and cancels a reload in progress', () => {
    const state = createGameState();
    state.player.ammo = 0;
    state.player.reload = 50;
    state.player.nextShotTick = 500;
    applyReward(state, { kind: 'weapon', weapon: 'arc' });
    expect(state.player.weapon).toBe('arc');
    expect(state.player.ammo).toBe(WEAPONS.arc.magazine);
    expect(state.player.reload).toBeNull();
    expect(state.player.nextShotTick).toBe(0);
  });

  it('refills a Breaker that the player already holds: 2 rounds go to 5', () => {
    const state = createGameState();
    state.player.weapon = 'breaker';
    state.player.ammo = 2;
    state.player.reload = null;
    state.player.nextShotTick = 40;
    applyReward(state, breakerReward);
    expect(state.player.weapon).toBe('breaker');
    expect(state.player.ammo).toBe(5);
    expect(state.player.nextShotTick).toBe(0);
  });

  it('cancels the reload of a Breaker that the player already holds', () => {
    const state = createGameState();
    state.player.weapon = 'breaker';
    state.player.ammo = 0;
    state.player.reload = 90;
    applyReward(state, breakerReward);
    expect(state.player.reload).toBeNull();
    expect(state.player.ammo).toBe(5);
  });

  it('never gives the Sentinel back', () => {
    const weapons = GOLD_BOX.rewards.flatMap((r) => (r.kind === 'weapon' ? [r.weapon] : []));
    expect(weapons).not.toContain('sentinel');
  });
});

describe('gold box life cycle', () => {
  it.each([
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 3],
  ] as const)('appears at the end of block %i in window %i for 12 seconds', (wave, window) => {
    const state = createGameState();
    state.tick = wave * 1620;
    spawnGoldBox(state, wave);
    expect(state.goldBox).toEqual({
      window,
      expiresTick: wave * 1620 + 720,
      rewardIndex: wave - 1,
    });
    expect(state.events).toContainEqual({ type: 'GoldBoxAppeared', window });
  });

  it('appears from step at the end of blocks 1 to 4 and not after block 5', () => {
    for (const wave of [1, 2, 3, 4, 5]) {
      const state = createGameState();
      state.tick = wave * 1620 - 1;
      step(state, IDLE, missAll);
      expect(state.tick).toBe(wave * 1620);
      if (wave < 5) expect(state.goldBox?.rewardIndex).toBe(wave - 1);
      else expect(state.goldBox).toBeNull();
    }
  });

  it('is still there one tick before it expires and gone on the expiry tick', () => {
    const state = createGameState();
    state.tick = 1620;
    spawnGoldBox(state, 1);
    state.tick = 1620 + 719;
    expireGoldBox(state);
    expect(state.goldBox).not.toBeNull();
    state.tick = 1620 + 720;
    expireGoldBox(state);
    expect(state.goldBox).toBeNull();
    expect(state.events).toContainEqual({ type: 'GoldBoxExpired' });
  });

  it('can be shot until its last tick through step', () => {
    const state = createGameState();
    state.tick = 1619;
    step(state, IDLE, missAll);
    state.tick = 1620 + 719;
    step(state, input({ fireEdge: true }), (request) => pellets(request, { target: 'goldBox' }));
    expect(state.player.weapon).toBe('arc');
    expect(state.goldBox).toBeNull();
  });

  it('cannot be shot after it expired', () => {
    const state = createGameState();
    state.tick = 1619;
    step(state, IDLE, missAll);
    state.tick = 1620 + 720;
    step(state, input({ fireEdge: true }), (request) => pellets(request, { target: 'goldBox' }));
    expect(state.player.weapon).toBe('sentinel');
  });
});

describe('shooting the gold box', () => {
  const sentinel = { weapon: 'sentinel', pellets: 1, spread: 0 } as const;
  const breaker = { weapon: 'breaker', pellets: 6, spread: 0.026 } as const;

  it('gives the reward and does not count the shot for accuracy', () => {
    const state = withBox(0);
    resolveShots(state, sentinel, [{ target: 'goldBox' }]);
    expect(state.player.weapon).toBe('arc');
    expect(state.goldBox).toBeNull();
    expect(state.stats.shots).toBe(0);
    expect(state.stats.hits).toBe(0);
    expect(state.events).toContainEqual({
      type: 'GoldBoxCollected',
      reward: { kind: 'weapon', weapon: 'arc' },
    });
  });

  it('collects the box once even if several pellets hit it', () => {
    const state = withBox(2);
    state.player.weapon = 'breaker';
    state.player.hp = 50;
    resolveShots(state, breaker, pellets(breaker, { target: 'goldBox' }));
    expect(state.player.hp).toBe(75);
    expect(state.stats.shots).toBe(0);
  });

  it('still damages enemies hit by other pellets of the same shot, uncounted for accuracy', () => {
    const state = withBox(1);
    state.player.weapon = 'breaker';
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
    const hit: PelletResult = { target: 'enemy', enemyId: enemy.id, head: false };
    const box: PelletResult = { target: 'goldBox' };
    resolveShots(state, breaker, [box, box, box, hit, hit, hit]);
    expect(enemy.hp).toBe(180 - 54);
    expect(state.stats.shots).toBe(0);
    expect(state.stats.hits).toBe(0);
  });

  it('treats a gold box pellet as a miss when there is no box', () => {
    const state = createGameState();
    resolveShots(state, sentinel, [{ target: 'goldBox' }]);
    expect(state.player.weapon).toBe('sentinel');
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(0);
  });

  it('does nothing when collecting without a box', () => {
    const state = createGameState();
    collectGoldBox(state);
    expect(state.events).toHaveLength(0);
  });
});
