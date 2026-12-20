import { describe, expect, it } from 'vitest';
import {
  BLOCK_TICKS,
  ACTORS,
  CABIN,
  ENEMIES,
  ENEMY_KINDS,
  GOLD_BOX,
  QUEUE_SPACING,
  RUN_TICKS,
  SCORING,
  SCENE,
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
  it('uses the measured weapon camera, silhouette, recoil, and flash values', () => {
    expect(ACTORS.weapon.position).toEqual({ x: 0.153, y: -0.128, z: 0.367 });
    expect(ACTORS.weapon.yaw).toBe(-0.19);
    for (const parts of Object.values(ACTORS.weapon.models)) {
      expect(parts.find((p) => String(p.name) === 'screen')).toMatchObject({
        position: [0, 0.009, -0.054],
        size: [0.047, 0.019, 0.005],
        material: 'cyan',
      });
      expect(parts.filter((p) => p.name.includes('vent-'))).toHaveLength(8);
    }
    expect(ACTORS.weapon.recoil).toEqual({
      durationTicks: 10,
      lift: 0.013,
      kick: 0.032,
      pitch: 0.13,
    });
    expect(ACTORS.weapon.flashTicks).toBe(4);
    expect(ACTORS.weapon.flash.rays).toHaveLength(4);
  });

  it('uses the exact cabin lighting and fog measurements from LOOK.md', () => {
    expect(SCENE.fill).toEqual({
      direction: { x: 0.2, y: 1, z: 0.4 },
      intensity: 1.32,
      diffuse: '#7db8ff',
      ground: '#475263',
    });
    expect(SCENE.fog).toEqual({ color: '#173d5c', start: 8, end: 24 });
    expect(SCENE.lantern).toMatchObject({
      color: '#ff852e',
      intensity: 1.45,
      range: 5,
      lightOffset: 1.14,
    });
    expect(WORLD.lantern).toEqual({ x: 2.36, y: 2.34 });
    expect(WORLD.wallPlane - WORLD.structure.wallThickness / 2 - SCENE.lantern.lightOffset).toBe(
      5.75,
    );
  });

  it('uses the cabin sizes, colours and wood light formula of LOOK.md', () => {
    expect(CABIN.light).toMatchObject({
      base: [0.42, 0.47, 0.62],
      lantern: [1.65, 0.84, 0.29],
      moon: [0.22, 0.53, 0.87],
      warm: [0.25, 0.092, 0.008],
      lanternPoint: { x: 2.36, y: 2.34, z: 6.12 },
      moonPoint: { x: 0, y: 2.3, z: 6.6 },
      falloff: { constant: 0.42, quadratic: 0.45 },
      flicker: 0.03,
    });
    expect(CABIN.wallPlanks).toMatchObject({ rows: 16, height: 0.35, gap: 0.01 });
    expect(CABIN.wallPlanks.colors).toEqual([
      '#855137',
      '#986343',
      '#764831',
      '#945c40',
      '#82553f',
    ]);
    expect(CABIN.floor.plankWidth).toBe(0.35);
    expect(CABIN.floor.colors).toEqual(['#71513e', '#523f39', '#664b39', '#564239']);
    expect(CABIN.posts).toMatchObject({
      width: 0.28,
      height: 5.4,
      depth: 0.34,
      x: [1.6, 3.1, 5.8, 6.74],
      color: '#49302a',
      edgeColor: '#88634d',
      bandColor: '#343236',
      bandY: [0.32, 4.47],
    });
    expect(CABIN.beams).toMatchObject({ y: [0.15, 3.86, 4.95], height: 0.3, color: '#56382c' });
    expect(CABIN.braces.color).toBe('#684536');
    expect(CABIN.windowTrim).toMatchObject({
      width: 3.6,
      height: 0.18,
      depth: 0.68,
      color: '#9b6544',
      stripWidth: 3.63,
      stripHeight: 0.04,
      stripColor: '#c99667',
    });
    expect(CABIN.sign).toMatchObject({
      width: 0.72,
      height: 0.83,
      y: 3.65,
      color: '#242326',
      frame: '#c68c4a',
      letter: '#ffce82',
    });
    expect(CABIN.crates).toMatchObject({
      size: 0.98,
      frame: 0.1,
      z: 6,
      color: '#604432',
      frameColor: '#986843',
    });
    expect(CABIN.crates.stacks).toEqual([
      { x: 4.05, y: 0.51 },
      { x: 5.07, y: 0.51 },
      { x: 4.05, y: 1.51 },
    ]);
    expect(CABIN.door).toMatchObject({
      x: -4.45,
      width: 2.52,
      height: 3.2,
      planks: ['#896048', '#774934'],
      iron: '#282a2e',
      boards: '#9c663d',
    });
    expect(CABIN.map).toMatchObject({
      x: -2.25,
      y: 2.14,
      width: 1.11,
      height: 1.34,
      frame: '#392622',
      parchment: '#b69d6d',
      trail: '#8b3023',
    });
    expect(CABIN.lantern).toMatchObject({
      x: 2.36,
      y: 2.34,
      z: 6.2,
      width: 0.28,
      height: 0.54,
      body: '#ffb940',
      frame: '#332422',
    });
    expect(CABIN.flags).toEqual(['#b24522', '#487578']);
    expect(CABIN.sky).toMatchObject({ horizon: '#3d87ba', zenith: '#091836' });
    expect(CABIN.sky.moon).toMatchObject({ x: -1.35, y: 4.28, radius: 0.64 });
  });

  it('uses the specified window motion, repair, glass, and reward measurements', () => {
    expect(ACTORS.effects.boardFly.durationTicks).toBe(32);
    expect(ACTORS.effects.boardFly.drift.z * ACTORS.effects.boardFly.durationTicks).toBeCloseTo(
      -1.2,
    );
    expect(
      ACTORS.effects.boardFly.drift.y * ACTORS.effects.boardFly.durationTicks -
        ACTORS.effects.boardFly.gravity * ACTORS.effects.boardFly.durationTicks ** 2,
    ).toBeCloseTo(-2.95);
    expect(ACTORS.effects.shards.count).toBe(14);
    expect(ACTORS.effects.shards.durationTicks).toBe(36);
    expect(ACTORS.effects.previewAlpha).toBe(0.5);
    expect(ACTORS.effects.previewColor).toBe('#ffe2a3');
    expect(ACTORS.effects.previewOffsetY).toBe(-0.6);
    expect(ACTORS.effects.goldBox.size).toEqual({ width: 0.62, height: 0.62, depth: 0.62 });
    expect(ACTORS.effects.goldBox.bob).toBe(0.09);
    expect(ACTORS.effects.goldBox.turnSpeed).toBe(0.02);
    expect(WORLD.windowFrame.glassAlpha).toBe(0.065);
  });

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
