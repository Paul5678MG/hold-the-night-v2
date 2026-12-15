import { describe, expect, it } from 'vitest';
import {
  BLOCK_TICKS,
  ENEMIES,
  ENEMY_KINDS,
  GOLD_BOX,
  QUEUE_SPACING,
  RUN_TICKS,
  SCORING,
  SPAWN_Z,
  TICK_RATE,
  WAVES,
  WAVE_COUNT,
  WEAPONS,
  WORLD,
} from './index';

describe('config totals', () => {
  it('has a run of 135 seconds at 60 ticks per second', () => {
    expect(TICK_RATE).toBe(60);
    expect(RUN_TICKS).toBe(8100);
    expect(BLOCK_TICKS * WAVE_COUNT).toBe(RUN_TICKS);
    expect(BLOCK_TICKS).toBe(1620);
  });

  it('has 80 enemies in total', () => {
    const total = WAVES.composition.reduce(
      (sum, wave) => sum + wave.walker + wave.runner + wave.brute,
      0,
    );
    expect(total).toBe(80);
  });

  it('has the per-wave counts of the spec', () => {
    expect(WAVES.composition.map((w) => [w.walker, w.runner, w.brute])).toEqual([
      [8, 0, 0],
      [8, 4, 0],
      [9, 5, 2],
      [10, 7, 3],
      [10, 9, 5],
    ]);
  });

  it('puts the spawn line 6.65 m beyond the contact line', () => {
    expect(WORLD.waitZ).toBe(7.48);
    expect(SPAWN_Z).toBeCloseTo(14.13, 10);
    expect(QUEUE_SPACING).toBe(1.18);
  });
});

describe('config tables', () => {
  it('has the weapon table of the spec', () => {
    expect(WEAPONS.sentinel).toMatchObject({
      damage: 40,
      magazine: 8,
      shotInterval: 20,
      reloadTicks: 72,
      pellets: 1,
      automatic: false,
    });
    expect(WEAPONS.arc).toMatchObject({
      damage: 24,
      magazine: 25,
      shotInterval: 7.5,
      reloadTicks: 96,
      pellets: 1,
      automatic: true,
    });
    expect(WEAPONS.breaker).toMatchObject({
      damage: 18,
      magazine: 5,
      shotInterval: 50,
      reloadTicks: 108,
      pellets: 6,
      spread: 0.026,
      automatic: false,
    });
  });

  it('has the enemy table of the spec', () => {
    expect(ENEMY_KINDS).toEqual(['walker', 'runner', 'brute']);
    expect(ENEMIES.walker).toMatchObject({
      hp: 80,
      speed: 1.6,
      damage: 10,
      attackTicks: 90,
      boardTicks: 90,
      points: 100,
    });
    expect(ENEMIES.runner).toMatchObject({
      hp: 60,
      speed: 3.2,
      damage: 15,
      attackTicks: 72,
      boardTicks: 72,
      points: 150,
    });
    expect(ENEMIES.brute).toMatchObject({
      hp: 180,
      speed: 1.0,
      damage: 25,
      attackTicks: 120,
      boardTicks: 60,
      points: 250,
    });
  });

  it('has the scoring, repair, climb and gold box numbers of the spec', () => {
    expect(SCORING).toMatchObject({
      headshotBonus: 25,
      comboStep: 10,
      comboBonusCap: 40,
      comboTimeoutTicks: 300,
      blockClearBonus: 200,
      survivalBonus: 500,
      repairTicks: 60,
      climbTicks: 78,
    });
    expect(GOLD_BOX.lifetimeTicks).toBe(720);
    expect(GOLD_BOX.rewards).toEqual([
      { kind: 'weapon', weapon: 'arc' },
      { kind: 'weapon', weapon: 'breaker' },
      { kind: 'health', amount: 25 },
      { kind: 'weapon', weapon: 'breaker' },
    ]);
  });
});
