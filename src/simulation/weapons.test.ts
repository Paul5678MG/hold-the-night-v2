import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../config';
import { resolveShots, tryFire } from './player';
import { createGameState } from './state';
import { addEnemy, input } from './testing';
import type { GameState, PelletResult, WeaponId } from './types';

function stateWith(weapon: WeaponId): GameState {
  const state = createGameState();
  state.player.weapon = weapon;
  state.player.ammo = WEAPONS[weapon].magazine;
  return state;
}

describe('weapon stats', () => {
  it.each(['sentinel', 'arc', 'breaker'] as const)(
    '%s fires a request with its pellets and spread',
    (id) => {
      const state = stateWith(id);
      const request = tryFire(state, input({ fire: true, fireEdge: true }));
      expect(request).toEqual({
        weapon: id,
        pellets: WEAPONS[id].pellets,
        spread: WEAPONS[id].spread,
      });
    },
  );

  it('has a Breaker with 6 pellets of 18 damage and spread 0.026', () => {
    expect(WEAPONS.breaker.pellets).toBe(6);
    expect(WEAPONS.breaker.damage).toBe(18);
    expect(WEAPONS.breaker.spread).toBe(0.026);
  });

  it.each(['sentinel', 'arc', 'breaker'] as const)('%s spends one round per trigger shot', (id) => {
    const state = stateWith(id);
    tryFire(state, input({ fire: true, fireEdge: true }));
    expect(state.player.ammo).toBe(WEAPONS[id].magazine - 1);
  });

  it('starts an automatic reload with the weapon reload ticks when the magazine is empty', () => {
    for (const id of ['sentinel', 'arc', 'breaker'] as const) {
      const state = stateWith(id);
      state.player.ammo = 1;
      tryFire(state, input({ fire: true, fireEdge: true }));
      expect(state.player.ammo).toBe(0);
      expect(state.player.reload).toBe(WEAPONS[id].reloadTicks);
      expect(state.events).toContainEqual({ type: 'ReloadStart', weapon: id });
    }
  });

  it('does not start a reload while rounds are left', () => {
    const state = stateWith('sentinel');
    tryFire(state, input({ fireEdge: true }));
    expect(state.player.reload).toBeNull();
  });

  it('deals damage per pellet and doubles it on a head hit', () => {
    const state = stateWith('breaker');
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
    const request = { weapon: 'breaker', pellets: 6, spread: 0.026 } as const;
    const body: PelletResult = { target: 'enemy', enemyId: enemy.id, head: false };
    const head: PelletResult = { target: 'enemy', enemyId: enemy.id, head: true };
    resolveShots(state, request, [body, body, head]);
    expect(enemy.hp).toBe(180 - 18 - 18 - 36);
  });

  it('kills a walker with one Sentinel head shot', () => {
    const state = stateWith('sentinel');
    const enemy = addEnemy(state, { window: 1, phase: 'attacking' });
    resolveShots(state, { weapon: 'sentinel', pellets: 1, spread: 0 }, [
      { target: 'enemy', enemyId: enemy.id, head: true },
    ]);
    expect(enemy.phase).toBe('dead');
    expect(state.stats.kills).toBe(1);
  });

  it('does not deal more damage to an enemy that already died in the same shot', () => {
    const state = stateWith('breaker');
    const enemy = addEnemy(state, { window: 1, phase: 'attacking', kind: 'runner' });
    const hit: PelletResult = { target: 'enemy', enemyId: enemy.id, head: true };
    resolveShots(state, { weapon: 'breaker', pellets: 6, spread: 0.026 }, [hit, hit, hit, hit]);
    expect(enemy.phase).toBe('dead');
    expect(state.stats.kills).toBe(1);
  });
});

describe('accuracy: one trigger shot is one shot', () => {
  const breaker = { weapon: 'breaker', pellets: 6, spread: 0.026 } as const;

  it('counts one shot and one hit when all 6 pellets hit one enemy', () => {
    const state = stateWith('breaker');
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
    const hit: PelletResult = { target: 'enemy', enemyId: enemy.id, head: false };
    resolveShots(state, breaker, [hit, hit, hit, hit, hit, hit]);
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(1);
  });

  it('counts one shot and no hit when all pellets miss', () => {
    const state = stateWith('breaker');
    const miss: PelletResult = { target: 'miss' };
    resolveShots(state, breaker, [miss, miss, miss, miss, miss, miss]);
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(0);
  });

  it('counts one hit when 2 of 6 pellets connect', () => {
    const state = stateWith('breaker');
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
    const hit: PelletResult = { target: 'enemy', enemyId: enemy.id, head: false };
    const miss: PelletResult = { target: 'miss' };
    resolveShots(state, breaker, [hit, miss, miss, hit, miss, miss]);
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(1);
  });

  it('counts one hit when pellets hit two different enemies', () => {
    const state = stateWith('breaker');
    const a = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
    const b = addEnemy(state, { window: 1, phase: 'attacking', kind: 'brute' });
    resolveShots(state, breaker, [
      { target: 'enemy', enemyId: a.id, head: false },
      { target: 'enemy', enemyId: b.id, head: false },
      { target: 'miss' },
      { target: 'miss' },
      { target: 'miss' },
      { target: 'miss' },
    ]);
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(1);
  });

  it('gives an aim of 1/2 after one hit and one miss', () => {
    const state = stateWith('sentinel');
    const enemy = addEnemy(state, { window: 0, phase: 'attacking' });
    const sentinel = { weapon: 'sentinel', pellets: 1, spread: 0 } as const;
    resolveShots(state, sentinel, [{ target: 'enemy', enemyId: enemy.id, head: false }]);
    resolveShots(state, sentinel, [{ target: 'miss' }]);
    expect(state.stats.hits / state.stats.shots).toBe(0.5);
  });

  it('ignores a pellet that points to an unknown enemy', () => {
    const state = stateWith('sentinel');
    resolveShots(state, { weapon: 'sentinel', pellets: 1, spread: 0 }, [
      { target: 'enemy', enemyId: 999, head: false },
    ]);
    expect(state.stats.shots).toBe(1);
    expect(state.stats.hits).toBe(0);
  });
});
