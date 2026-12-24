import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { ACTORS, WORLD } from '../config';
import { createGameState } from '../simulation/state';
import { createWindowEffects } from './windowEffects';

describe('createWindowEffects', () => {
  it('reuses board, shard, preview, and gold-box meshes across state changes', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const boardMaterial = new StandardMaterial('test-board', scene);
    const roots = Array.from(
      { length: 4 },
      (_, index) => new TransformNode(`window-${index}`, scene),
    );
    const boards = roots.map((root, windowIndex) =>
      WORLD.boards.heights.map((height, boardIndex) => {
        const board = CreateBox(
          `window-${windowIndex}-board-${boardIndex}`,
          WORLD.boards.size,
          scene,
        );
        board.parent = root;
        board.position.set(0, height, WORLD.boards.z);
        board.material = boardMaterial;
        return board;
      }),
    );
    const glass = roots.map((root, index) => {
      const pane = CreatePlane(`window-${index}-glass`, { width: 2, height: 2 }, scene);
      pane.parent = root;
      return pane;
    });
    const glassStreaks = CreatePlane('window-A-glass-streaks', { width: 1, height: 1 }, scene);
    glassStreaks.parent = roots[0] ?? null;
    const effects = createWindowEffects(scene, roots, boards, glass);
    const state = createGameState();
    const windowA = state.windows[0];
    const windowB = state.windows[1];
    if (!windowA || !windowB) throw new Error('Expected the first two window states');
    const meshCount = scene.meshes.length;
    const materialCount = scene.materials.length;

    windowA.boards = 2;
    boards[0]?.[2]?.setEnabled(false);
    state.tick = 1;
    effects.handleEvents([{ type: 'BoardBroken', window: 0, boards: 2, enemyId: 1 }], state);
    effects.sync(state, 0);
    const flyingBoard = scene.meshes.find((mesh) => mesh.name === 'window-effect-board-0');
    expect(flyingBoard?.isEnabled()).toBe(true);
    const brokenBoard = boards[0]?.[2];
    const boardOriginY = brokenBoard?.position.y ?? 0;
    const boardOriginZ = brokenBoard?.position.z ?? 0;
    state.tick = 33;
    effects.sync(state, 0);
    expect(flyingBoard?.position.y).toBeCloseTo(
      boardOriginY - ACTORS.effects.boardFly.gravity * 32 ** 2,
    );
    expect(flyingBoard?.position.z).toBeCloseTo(
      boardOriginZ + ACTORS.effects.boardFly.drift.z * 32,
    );

    windowA.boards = 0;
    state.tick = 2;
    effects.handleEvents([{ type: 'BoardBroken', window: 0, boards: 0, enemyId: 1 }], state);
    effects.sync(state, 0);
    expect(glass[0]?.isEnabled()).toBe(false);
    expect(glassStreaks.isEnabled()).toBe(false);
    expect(
      scene.meshes.filter((mesh) => mesh.name.startsWith('window-shard-0-') && mesh.isEnabled()),
    ).toHaveLength(ACTORS.effects.shards.count);

    windowB.boards = 2;
    state.player.repair = { window: 1, progress: 30 };
    effects.sync(state, 0);
    const preview = scene.meshes.find((mesh) => mesh.name === 'repair-board-preview');
    expect(preview?.isEnabled()).toBe(true);
    expect((preview?.material as StandardMaterial | null)?.alpha).toBeGreaterThan(0);
    expect(preview?.position.y).toBeLessThan(boards[1]?.[2]?.position.y ?? 0);

    state.goldBox = { window: 2, expiresTick: 100, rewardIndex: 0 };
    effects.sync(state, 0);
    const goldBox = scene.meshes.find((mesh) => mesh.name === 'active-gold-box');
    expect(goldBox?.isEnabled()).toBe(true);
    expect(goldBox?.metadata).toEqual({ goldBox: true });
    // Inside the cabin, in front of the boards, so it is never hidden by them.
    expect(ACTORS.effects.goldBox.z).toBeLessThan(WORLD.boards.z - WORLD.boards.size.depth);
    const boxRoot = goldBox?.parent as TransformNode | null;
    expect(boxRoot?.position.x).toBeCloseTo(ACTORS.effects.goldBox.x);
    expect(boxRoot?.position.z).toBeCloseTo(ACTORS.effects.goldBox.z);
    expect(
      scene.meshes.filter((mesh) => mesh.name.startsWith('active-gold-box-strap-')),
    ).toHaveLength(2);

    const newRun = createGameState();
    effects.reset(newRun);
    effects.sync(newRun, 0);
    expect(scene.meshes).toHaveLength(meshCount);
    expect(scene.materials).toHaveLength(materialCount);
    expect(flyingBoard?.isEnabled()).toBe(false);
    expect(preview?.isEnabled()).toBe(false);
    expect(goldBox?.isEnabled()).toBe(false);
    expect(glass[0]?.isEnabled()).toBe(true);
    expect(glassStreaks.isEnabled()).toBe(true);
    expect(glass[1]?.isEnabled()).toBe(true);
    expect(ACTORS.effects.shards.count).toBeGreaterThan(0);

    effects.dispose();
    scene.dispose();
    engine.dispose();
  });
});
