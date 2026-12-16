import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { createGameState } from '../simulation/state';
import { createWeapon } from './weapon';

describe('createWeapon', () => {
  it('switches among the prebuilt models and reuses its muzzle flash', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const camera = new UniversalCamera('test-camera', Vector3.Zero(), scene);
    const weapon = createWeapon(scene, camera);
    const state = createGameState();
    const sentinel = scene.transformNodes.find((node) => node.name === 'weapon-sentinel-root');
    const arc = scene.transformNodes.find((node) => node.name === 'weapon-arc-root');
    const breaker = scene.transformNodes.find((node) => node.name === 'weapon-breaker-root');
    const flash = scene.meshes.find((mesh) => mesh.name === 'weapon-breaker-muzzle-flash');
    const glove = scene.meshes.find((mesh) => mesh.name === 'weapon-sentinel-glove-palm');
    const meshCount = scene.meshes.length;

    expect(sentinel?.isEnabled()).toBe(true);
    expect(arc?.isEnabled()).toBe(false);
    expect(breaker?.isEnabled()).toBe(false);
    expect(flash?.isEnabled()).toBe(false);
    expect(glove).toBeDefined();
    for (const weaponId of ['sentinel', 'arc', 'breaker']) {
      expect(
        scene.meshes.filter((mesh) => mesh.name.startsWith(`weapon-muzzle-flash-ray-${weaponId}-`)),
      ).toHaveLength(4);
    }

    state.player.weapon = 'arc';
    weapon.sync(state, 0);
    expect(sentinel?.isEnabled()).toBe(false);
    expect(arc?.isEnabled()).toBe(true);

    state.player.weapon = 'breaker';
    state.tick = 1;
    weapon.handleEvents([{ type: 'Shot', weapon: 'breaker' }], state);
    weapon.sync(state, 0);
    expect(breaker?.isEnabled()).toBe(true);
    expect(flash?.isEnabled()).toBe(true);

    state.tick = 5;
    weapon.sync(state, 0);
    expect(flash?.isEnabled()).toBe(false);
    expect(scene.meshes).toHaveLength(meshCount);

    weapon.dispose();
    scene.dispose();
    engine.dispose();
  });
});
