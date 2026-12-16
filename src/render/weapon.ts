import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { ACTORS } from '../config';
import type { GameEvent, GameState, WeaponId } from '../simulation/types';
import { weaponPose } from './weaponPose';

const WEAPON_IDS: readonly WeaponId[] = ['sentinel', 'arc', 'breaker'];
type WeaponMaterialName = 'body' | 'slide' | 'grip' | 'gold' | 'cyan';

export interface WeaponView {
  beforeStep(): void;
  sync(state: GameState, interpolation: number): void;
  handleEvents(events: readonly GameEvent[], state: GameState): void;
  reset(state: GameState): void;
  /** Hides the weapon outside a run, in the lobby and on the results. */
  setVisible(visible: boolean): void;
  dispose(): void;
}

function weaponMaterial(scene: Scene, name: string, color: string): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor = Color3.Black();
  material.maxSimultaneousLights = 6;
  return material;
}

export function createWeapon(scene: Scene, camera: UniversalCamera): WeaponView {
  const config = ACTORS.weapon;
  const materials: Record<WeaponMaterialName, StandardMaterial> = {
    body: weaponMaterial(scene, 'weapon-body-material', config.body),
    slide: weaponMaterial(scene, 'weapon-slide-material', config.slide),
    grip: weaponMaterial(scene, 'weapon-grip-material', config.grip),
    gold: weaponMaterial(scene, 'weapon-gold-material', config.gold),
    cyan: weaponMaterial(scene, 'weapon-cyan-material', config.cyan),
  };
  materials.body.emissiveColor = Color3.FromHexString(config.bodyEmissive);
  materials.slide.emissiveColor = Color3.FromHexString(config.slideEmissive);
  materials.grip.emissiveColor = Color3.FromHexString(config.gripEmissive);
  materials.gold.emissiveColor = Color3.FromHexString(config.goldEmissive);
  materials.cyan.emissiveColor = Color3.FromHexString(config.cyanEmissive);
  const roots = new Map<WeaponId, TransformNode>();

  for (const weaponId of WEAPON_IDS) {
    const root = new TransformNode(`weapon-${weaponId}-root`, scene);
    root.parent = camera;
    root.position.set(config.position.x, config.position.y, config.position.z);
    root.rotation.set(config.pitch, config.yaw, config.roll);
    root.scaling.setAll(config.scale);
    root.setEnabled(weaponId === 'sentinel');
    roots.set(weaponId, root);

    for (const part of config.models[weaponId]) {
      const [width = 1, height = 1, depth = 1] = part.size;
      const [x = 0, y = 0, z = 0] = part.position;
      const mesh = CreateBox(`weapon-${weaponId}-${part.name}`, { width, height, depth }, scene);
      mesh.parent = root;
      mesh.position.set(x, y, z);
      mesh.material = materials[part.material];
      mesh.renderingGroupId = 1;
      mesh.isPickable = false;
    }
  }

  const flashMaterial = new StandardMaterial('weapon-muzzle-flash-material', scene);
  flashMaterial.diffuseColor = Color3.Black();
  flashMaterial.emissiveColor = Color3.FromHexString(config.flash.color);
  flashMaterial.disableLighting = true;
  flashMaterial.alpha = 0.82;
  flashMaterial.alphaMode = Constants.ALPHA_ADD;
  flashMaterial.backFaceCulling = false;
  const flash = CreatePlane(
    'weapon-muzzle-flash',
    { width: config.flash.width, height: config.flash.height },
    scene,
  );
  flash.parent = camera;
  flash.material = flashMaterial;
  flash.renderingGroupId = 1;
  flash.isPickable = false;
  flash.setEnabled(false);

  let lastShotTick: number | null = null;
  let lastShotWeapon: WeaponId | null = null;
  let visible = true;

  const sync = (state: GameState, interpolation: number): void => {
    const tick = Math.max(0, state.tick - 1 + interpolation);
    const pose = weaponPose(state.player, tick, lastShotTick);
    for (const weaponId of WEAPON_IDS) {
      const root = roots.get(weaponId);
      if (!root) continue;
      root.setEnabled(visible && weaponId === state.player.weapon);
      if (weaponId === state.player.weapon) {
        root.position.set(pose.offset.x, pose.offset.y, pose.offset.z);
        root.rotation.set(config.pitch + pose.pitch, config.yaw, config.roll);
      }
    }
    const lowered = state.player.reload !== null || state.player.repair !== null;
    const reach = config.flash.forward;
    flash.position.set(
      pose.offset.x + Math.sin(config.yaw) * reach,
      pose.offset.y + 0.02,
      pose.offset.z + Math.cos(config.yaw) * reach,
    );
    flash.rotation.set(config.pitch + pose.pitch, config.yaw, 0);
    flash.setEnabled(visible && pose.flash && !lowered && state.player.weapon === lastShotWeapon);
  };

  return {
    beforeStep: () => {},
    sync,
    handleEvents: (events, state) => {
      for (const event of events) {
        if (event.type !== 'Shot') continue;
        lastShotTick = Math.max(0, state.tick - 1);
        lastShotWeapon = event.weapon;
      }
    },
    reset: (state) => {
      lastShotTick = null;
      lastShotWeapon = null;
      sync(state, 0);
    },
    setVisible: (next) => {
      visible = next;
      if (next) return;
      for (const root of roots.values()) root.setEnabled(false);
      flash.setEnabled(false);
    },
    dispose: () => {
      for (const root of roots.values()) root.dispose(false, false);
      flash.dispose(false, false);
      flashMaterial.dispose(false, false);
      for (const material of Object.values(materials)) material.dispose(false, false);
    },
  };
}
