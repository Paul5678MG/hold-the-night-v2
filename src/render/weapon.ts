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
type WeaponMaterialName =
  | 'body'
  | 'slide'
  | 'slideTop'
  | 'grip'
  | 'gold'
  | 'cyan'
  | 'glove'
  | 'orange'
  | 'knuckle'
  | 'strap'
  | 'arcFront'
  | 'breakerFront';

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
  const tint = Color3.FromHexString(color);
  const luminous = color === ACTORS.weapon.cyan || color === ACTORS.weapon.orange;
  material.diffuseColor = luminous ? Color3.Black() : tint;
  material.emissiveColor = luminous ? tint : tint.scale(ACTORS.weapon.ambient);
  material.specularColor = Color3.Black();
  material.disableLighting = luminous;
  material.maxSimultaneousLights = 6;
  return material;
}

export function createWeapon(scene: Scene, camera: UniversalCamera): WeaponView {
  const config = ACTORS.weapon;
  const materials: Record<WeaponMaterialName, StandardMaterial> = {
    body: weaponMaterial(scene, 'weapon-body-material', config.body),
    slide: weaponMaterial(scene, 'weapon-slide-material', config.slide),
    slideTop: weaponMaterial(scene, 'weapon-slide-top-material', config.slideTop),
    grip: weaponMaterial(scene, 'weapon-grip-material', config.grip),
    gold: weaponMaterial(scene, 'weapon-gold-material', config.gold),
    cyan: weaponMaterial(scene, 'weapon-cyan-material', config.cyan),
    glove: weaponMaterial(scene, 'weapon-glove-material', config.glove),
    orange: weaponMaterial(scene, 'weapon-orange-material', config.orange),
    knuckle: weaponMaterial(scene, 'weapon-knuckle-material', config.knuckle),
    strap: weaponMaterial(scene, 'weapon-hand-strap-material', config.strap),
    arcFront: weaponMaterial(scene, 'weapon-arc-front-material', config.arcFront),
    breakerFront: weaponMaterial(scene, 'weapon-breaker-front-material', config.breakerFront),
  };
  const roots = new Map<WeaponId, TransformNode>();
  const flashRoots = new Map<WeaponId, TransformNode>();
  const flashMaterials = new Map<WeaponId, StandardMaterial>();

  for (const weaponId of WEAPON_IDS) {
    const root = new TransformNode(`weapon-${weaponId}-root`, scene);
    root.parent = camera;
    root.position.set(config.position.x, config.position.y, config.position.z);
    root.rotation.set(config.pitch, config.yaw, config.roll);
    root.setEnabled(weaponId === 'sentinel');
    roots.set(weaponId, root);

    for (const part of config.models[weaponId]) {
      const [width = 1, height = 1, depth = 1] = part.size;
      const [x = 0, y = 0, z = 0] = part.position;
      const mesh = CreateBox(
        'weapon-' + weaponId + '-' + part.name,
        { width, height, depth },
        scene,
      );
      mesh.parent = root;
      mesh.position.set(x, y, z);
      mesh.rotation.set(...part.rotation);
      mesh.material = materials[part.material];
      mesh.renderingGroupId = 1;
      mesh.isPickable = false;
    }

    const flashRoot = new TransformNode(`weapon-${weaponId}-flash-root`, scene);
    flashRoot.parent = root;
    const muzzle = config.muzzles[weaponId];
    flashRoot.position.set(muzzle.x, muzzle.y, muzzle.z);
    flashRoot.setEnabled(false);
    flashRoots.set(weaponId, flashRoot);

    const flashMaterial = weaponMaterial(
      scene,
      `weapon-${weaponId}-muzzle-flash-material`,
      config.flash.colors[weaponId],
    );
    flashMaterial.diffuseColor = Color3.Black();
    flashMaterial.emissiveColor = Color3.FromHexString(config.flash.colors[weaponId]);
    flashMaterial.disableLighting = true;
    flashMaterial.alpha = config.flash.alpha;
    flashMaterial.alphaMode = Constants.ALPHA_ADD;
    flashMaterial.backFaceCulling = false;
    flashMaterials.set(weaponId, flashMaterial);

    const core = CreatePlane(
      weaponId === 'sentinel' ? 'weapon-muzzle-flash' : `weapon-${weaponId}-muzzle-flash`,
      config.flash.core,
      scene,
    );
    core.parent = flashRoot;
    core.material = flashMaterial;
    core.renderingGroupId = 1;
    core.isPickable = false;
    for (const [rayIndex, ray] of config.flash.rays.entries()) {
      const mesh = CreatePlane(
        `weapon-muzzle-flash-ray-${weaponId}-${rayIndex}`,
        { width: ray.width, height: ray.height },
        scene,
      );
      mesh.parent = flashRoot;
      mesh.rotation.z = ray.rotation;
      mesh.material = flashMaterial;
      mesh.renderingGroupId = 1;
      mesh.isPickable = false;
    }
  }

  let lastShotTick: number | null = null;
  let lastShotWeapon: WeaponId | null = null;
  let visible = true;

  const sync = (state: GameState, interpolation: number): void => {
    const tick = Math.max(0, state.tick - 1 + interpolation);
    const pose = weaponPose(state.player, tick, lastShotTick);
    const lowered = state.player.reload !== null || state.player.repair !== null;
    for (const weaponId of WEAPON_IDS) {
      const root = roots.get(weaponId);
      const flashRoot = flashRoots.get(weaponId);
      const flashMaterial = flashMaterials.get(weaponId);
      if (!root) continue;
      root.setEnabled(visible && weaponId === state.player.weapon);
      flashRoot?.setEnabled(
        visible &&
          !lowered &&
          pose.flash &&
          weaponId === state.player.weapon &&
          weaponId === lastShotWeapon,
      );
      if (flashRoot && pose.flash)
        flashRoot.scaling.setAll(1 + config.flashExpansion * (1 - pose.flashStrength));
      if (flashMaterial) flashMaterial.alpha = config.flash.alpha * pose.flashStrength;
      if (weaponId === state.player.weapon) {
        root.position.set(pose.offset.x, pose.offset.y, pose.offset.z);
        root.rotation.set(config.pitch + pose.pitch, config.yaw, config.roll + pose.roll);
      }
    }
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
      for (const flashRoot of flashRoots.values()) flashRoot.setEnabled(false);
    },
    dispose: () => {
      for (const root of roots.values()) root.dispose(false, false);
      for (const material of Object.values(materials)) material.dispose(false, false);
      for (const flashMaterial of flashMaterials.values()) flashMaterial.dispose(false, false);
    },
  };
}
