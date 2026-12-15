import { describe, expect, expectTypeOf, it } from 'vitest';
import { WEAPONS } from '../config';
import { tryFire } from './player';
import { createGameState } from './state';
import { step } from './step';
import { IDLE, addEnemy, hitAll, input, missAll, recordingResolver } from './testing';
import type { TickInput } from './types';

describe('firing API', () => {
  it('has no `shots` field in TickInput', () => {
    expectTypeOf<TickInput>().not.toHaveProperty('shots');
    expect(Object.keys(IDLE).sort()).toEqual(['fire', 'fireEdge', 'repairWindow']);
  });

  it('returns a FireRequest on a click with a loaded weapon', () => {
    const state = createGameState();
    expect(tryFire(state, input({ fire: true, fireEdge: true }))).toEqual({
      weapon: 'sentinel',
      pellets: 1,
      spread: 0,
    });
  });

  it('returns null without a click', () => {
    const state = createGameState();
    expect(tryFire(state, IDLE)).toBeNull();
  });

  it('returns null while the weapon is on cooldown', () => {
    const state = createGameState();
    expect(tryFire(state, input({ fireEdge: true }))).not.toBeNull();
    state.tick = 19;
    expect(tryFire(state, input({ fireEdge: true }))).toBeNull();
    state.tick = 20;
    expect(tryFire(state, input({ fireEdge: true }))).not.toBeNull();
  });

  it('returns null with an empty magazine', () => {
    const state = createGameState();
    state.player.ammo = 0;
    expect(tryFire(state, input({ fireEdge: true }))).toBeNull();
  });

  it('returns null while reloading', () => {
    const state = createGameState();
    state.player.reload = 10;
    expect(tryFire(state, input({ fireEdge: true }))).toBeNull();
  });

  it('returns null while repairing', () => {
    const state = createGameState();
    const window = state.windows[2];
    if (!window) throw new Error('missing window');
    window.boards = 1;
    expect(tryFire(state, input({ fireEdge: true, repairWindow: 2 }))).toBeNull();
  });

  it('still fires while holding right click on a window with 3 boards', () => {
    const state = createGameState();
    expect(tryFire(state, input({ fireEdge: true, repairWindow: 2 }))).not.toBeNull();
  });

  it('does not fire the Sentinel or the Breaker when the button is only held', () => {
    for (const weapon of ['sentinel', 'breaker'] as const) {
      const state = createGameState();
      state.player.weapon = weapon;
      state.player.ammo = WEAPONS[weapon].magazine;
      expect(tryFire(state, input({ fire: true }))).toBeNull();
    }
  });

  it('fires the Arc Rifle while the button is held', () => {
    const state = createGameState();
    state.player.weapon = 'arc';
    state.player.ammo = WEAPONS.arc.magazine;
    expect(tryFire(state, input({ fire: true }))).toEqual({
      weapon: 'arc',
      pellets: 1,
      spread: 0,
    });
  });
});

describe('step with the firing API', () => {
  it('applies the damage in the same tick as the shot', () => {
    const state = createGameState();
    const enemy = addEnemy(state, { window: 0, phase: 'attacking' });
    step(state, input({ fire: true, fireEdge: true }), hitAll(enemy.id));
    expect(enemy.hp).toBe(80 - 40);
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(1);
    expect(state.tick).toBe(1);
  });

  it('does not call the resolver when no shot happens', () => {
    const state = createGameState();
    const { resolver, requests } = recordingResolver();
    for (let i = 0; i < 10; i += 1) step(state, IDLE, resolver);
    state.player.reload = 30;
    step(state, input({ fire: true, fireEdge: true }), resolver);
    expect(requests).toHaveLength(0);
  });

  it('calls the resolver twice for two shots at the correct cooldown ticks', () => {
    const state = createGameState();
    const ticks: number[] = [];
    const resolver = (request: Parameters<typeof missAll>[0]) => {
      ticks.push(state.tick);
      return missAll(request);
    };
    for (let i = 0; i < 25; i += 1) step(state, input({ fire: true, fireEdge: true }), resolver);
    expect(ticks).toEqual([0, 20]);
  });

  it('fires the Arc Rifle every 7.5 ticks on average, in whole ticks', () => {
    const state = createGameState();
    state.player.weapon = 'arc';
    state.player.ammo = WEAPONS.arc.magazine;
    const ticks: number[] = [];
    const resolver = (request: Parameters<typeof missAll>[0]) => {
      ticks.push(state.tick);
      return missAll(request);
    };
    for (let i = 0; i < 150; i += 1) step(state, input({ fire: true }), resolver);
    expect(ticks.slice(0, 5)).toEqual([0, 8, 15, 23, 30]);
    expect(ticks).toHaveLength(20);
    expect(ticks[19]).toBe(143);
    expect((ticks[19] ?? 0) - (ticks[0] ?? 0)).toBe(143);
  });

  it('keeps the whole 7.5 cadence after a long pause', () => {
    const state = createGameState();
    state.player.weapon = 'arc';
    state.player.ammo = WEAPONS.arc.magazine;
    for (let i = 0; i < 100; i += 1) step(state, IDLE, missAll);
    const ticks: number[] = [];
    const resolver = (request: Parameters<typeof missAll>[0]) => {
      ticks.push(state.tick);
      return missAll(request);
    };
    for (let i = 0; i < 16; i += 1) step(state, input({ fire: true }), resolver);
    expect(ticks).toEqual([100, 108, 115]);
  });

  it('reloads for 72 ticks after the 8th Sentinel shot and then fires again', () => {
    const state = createGameState();
    for (let i = 0; i <= 140; i += 1) step(state, input({ fireEdge: true }), missAll);
    expect(state.player.ammo).toBe(0);
    expect(state.player.reload).toBe(72);
    for (let i = 0; i < 71; i += 1) step(state, IDLE, missAll);
    expect(state.player.reload).toBe(1);
    expect(state.player.ammo).toBe(0);
    step(state, IDLE, missAll);
    expect(state.player.reload).toBeNull();
    expect(state.player.ammo).toBe(8);
    expect(state.events).toContainEqual({ type: 'ReloadEnd', weapon: 'sentinel' });
  });

  it('does not fire during the reload', () => {
    const state = createGameState();
    state.player.ammo = 1;
    const { resolver, requests } = recordingResolver();
    step(state, input({ fireEdge: true }), resolver);
    for (let i = 0; i < 40; i += 1) step(state, input({ fireEdge: true }), resolver);
    expect(requests).toHaveLength(1);
  });

  it('is deterministic: the same inputs give the same state', () => {
    const run = () => {
      const state = createGameState();
      const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
      for (let i = 0; i < 300; i += 1) {
        step(
          state,
          input({ fire: i % 7 === 0, fireEdge: i % 7 === 0 }),
          hitAll(enemy.id, i % 2 === 0),
        );
      }
      return state;
    };
    expect(run()).toEqual(run());
  });
});
