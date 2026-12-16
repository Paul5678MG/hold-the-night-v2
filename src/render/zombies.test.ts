import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { zombiePose } from './zombiePose';
import { MAX_ALIVE } from '../config/waves';
import { addEnemy, emptyState } from '../simulation/testing';
import { createZombies } from './zombies';

function hasTarget(mesh: { metadata: unknown }, enemyId: number, head: boolean): boolean {
  if (typeof mesh.metadata !== 'object' || mesh.metadata === null) return false;
  const metadata = mesh.metadata as Record<string, unknown>;
  return metadata.enemyId === enemyId && metadata.head === head;
}

describe('createZombies', () => {
  it('builds the measured jointed rig and all costume details as pooled parts', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const zombies = createZombies(scene);
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'inside' });
    const parts = [
      'jaw-mesh',
      'nose',
      'left-ear',
      'right-ear',
      'left-brow',
      'right-brow',
      'belt',
      'strap',
      'buckle',
      'left-pocket',
      'right-pocket',
      'left-thigh',
      'left-shin',
      'left-knee-patch',
      'left-boot',
      'left-boot-strap',
      'right-thigh',
      'right-shin',
      'right-knee-patch',
      'right-boot',
      'right-boot-strap',
      'contact-shadow',
    ];

    zombies.sync(state, 0);

    for (const part of parts) {
      expect(scene.meshes.some((mesh) => mesh.name === `zombie-0-${part}`)).toBe(true);
    }
    expect(scene.meshes.some((mesh) => mesh.name === 'zombie-0-tooth-0')).toBe(true);
    expect(scene.meshes.some((mesh) => mesh.name === 'zombie-0-tooth-1')).toBe(true);
    expect(scene.meshes.some((mesh) => mesh.name === 'zombie-0-tooth-2')).toBe(false);
    expect(scene.meshes.find((mesh) => mesh.name === 'zombie-0-contact-shadow')?.isEnabled()).toBe(
      true,
    );
    expect(scene.meshes.find((mesh) => mesh.name === 'zombie-0-contact-shadow')?.isVisible).toBe(
      true,
    );
    expect(scene.transformNodes.some((node) => node.name === 'zombie-0-left-knee')).toBe(true);
    expect(scene.transformNodes.some((node) => node.name === 'zombie-0-right-knee')).toBe(true);
    expect(scene.transformNodes.some((node) => node.name === 'zombie-0-left-elbow')).toBe(true);
    expect(scene.transformNodes.some((node) => node.name === 'zombie-0-right-elbow')).toBe(true);
    expect(enemy.phase).toBe('inside');

    zombies.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('creates a fixed pooled rig set with pickable head/body metadata and reuses it', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const zombies = createZombies(scene);
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'queued' });
    const root = scene.transformNodes.find((node) => node.name === 'zombie-rig-0');

    expect(zombies.rigCount).toBe(MAX_ALIVE);
    zombies.sync(state, 0);
    expect(root?.isEnabled()).toBe(true);
    expect(scene.meshes.some((mesh) => mesh.isPickable && hasTarget(mesh, enemy.id, true))).toBe(
      true,
    );
    expect(scene.meshes.some((mesh) => mesh.isPickable && hasTarget(mesh, enemy.id, false))).toBe(
      true,
    );

    const meshCount = scene.meshes.length;
    const materialCount = scene.materials.length;
    zombies.reset(state);
    zombies.sync(emptyState(), 0);
    zombies.sync(state, 0.5);

    expect(scene.meshes).toHaveLength(meshCount);
    expect(scene.materials).toHaveLength(materialCount);
    zombies.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('keeps a killed enemy rig visible for its fall window, then reuses it', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const zombies = createZombies(scene);
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'queued' });
    const root = scene.transformNodes.find((node) => node.name === 'zombie-rig-0');

    zombies.sync(state, 0);
    state.tick = 1;
    enemy.phase = 'dead';
    enemy.hp = 0;
    zombies.handleEvents(
      [{ type: 'Kill', enemyId: enemy.id, window: 0, points: 100, head: false }],
      state,
    );
    zombies.sync(state, 0);
    expect(root?.isEnabled()).toBe(true);

    state.enemies = [];
    state.tick = 2;
    zombies.sync(state, 0);
    expect(root?.isEnabled()).toBe(true);

    state.tick = 26;
    zombies.sync(state, 0);
    expect(root?.isEnabled()).toBe(true);

    state.tick = 27;
    zombies.sync(state, 0);
    expect(root?.isEnabled()).toBe(false);

    zombies.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('flinches the assigned rig when its simulation HP drops', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const zombies = createZombies(scene);
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'queued' });
    const torso = scene.transformNodes.find((node) => node.name === 'zombie-0-torso');

    zombies.sync(state, 0);
    state.tick = 1;
    zombies.beforeStep(state);
    enemy.hp -= 10;
    zombies.sync(state, 0);
    state.tick = 2;
    zombies.sync(state, 0);

    expect(torso?.rotation.x).toBeCloseTo(
      zombiePose(enemy, 0, 1).joints.torso + 0.28 * (12 / 13) ** 2,
    );
    state.tick = 14;
    zombies.sync(state, 0);
    expect(torso?.rotation.x).toBeCloseTo(zombiePose(enemy, 0, 13).joints.torso);
    zombies.dispose();
    scene.dispose();
    engine.dispose();
  });
});
