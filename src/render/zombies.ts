import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { ACTORS, ENEMIES, MAX_ALIVE, PLAYER, WORLD } from '../config';
import type { Enemy, EnemyKind, GameEvent, GameState, WindowId } from '../simulation/types';
import type { DebugAimPart } from './runLoop';
import { windowYaw } from './look';
import { zombiePose, type ZombiePose } from './zombiePose';

interface RigNodes {
  root: TransformNode;
  pelvis: TransformNode;
  torso: TransformNode;
  head: TransformNode;
  leftArm: TransformNode;
  rightArm: TransformNode;
  leftLeg: TransformNode;
  rightLeg: TransformNode;
}

interface ZombieRig extends RigNodes {
  allParts: InstancedMesh[];
  headParts: InstancedMesh[];
  bodyParts: InstancedMesh[];
  cloth: InstancedMesh[];
  enemyId: number | null;
  kind: EnemyKind | null;
  lastEnemy: Enemy | null;
  lastHp: number | null;
  laneIndex: number;
  flinchUntilTick: number;
  fallStartTick: number | null;
  fallUntilTick: number | null;
}

export interface ZombieViews {
  readonly rigCount: number;
  beforeStep(state: GameState): void;
  sync(state: GameState, interpolation: number): void;
  handleEvents(events: readonly GameEvent[], state: GameState): void;
  reset(state: GameState): void;
  aimAt(
    state: GameState,
    window: WindowId,
    part: DebugAimPart,
  ): { yaw: number; pitch: number } | null;
  dispose(): void;
}

interface ZombieSources {
  skin: Mesh;
  cloth: Mesh;
  hair: Mesh;
  eyes: Mesh;
  teeth: Mesh;
  materials: StandardMaterial[];
}

function makeMaterial(scene: Scene, name: string, color: string): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor = Color3.Black();
  material.maxSimultaneousLights = 6;
  material.fogEnabled = false;
  return material;
}

function addRimLight(material: StandardMaterial): void {
  const rim = ACTORS.zombie.rim;
  const fresnel = new FresnelParameters();
  fresnel.leftColor = Color3.FromHexString(rim.color);
  fresnel.rightColor = Color3.Black();
  fresnel.power = rim.power;
  fresnel.bias = rim.bias;
  material.emissiveFresnelParameters = fresnel;
}

function makeSource(scene: Scene, name: string, material: StandardMaterial): Mesh {
  const source = CreateBox(name, { size: 1 }, scene);
  source.material = material;
  source.isPickable = false;
  source.isVisible = false;
  return source;
}

function createSources(scene: Scene): ZombieSources {
  const skinMaterial = makeMaterial(scene, 'zombie-skin-material', ACTORS.zombie.skin);
  skinMaterial.emissiveColor = Color3.FromHexString(ACTORS.zombie.skinEmissive);
  addRimLight(skinMaterial);
  const clothMaterial = makeMaterial(scene, 'zombie-cloth-material', '#ffffff');
  clothMaterial.diffuseColor = new Color3(1, 1, 1).scale(ACTORS.zombie.clothBoost);
  clothMaterial.emissiveColor = Color3.FromHexString(ACTORS.zombie.clothEmissive);
  addRimLight(clothMaterial);
  const hairMaterial = makeMaterial(scene, 'zombie-hair-material', ACTORS.zombie.hair);
  const teethMaterial = makeMaterial(scene, 'zombie-teeth-material', ACTORS.zombie.teeth);
  const eyeMaterial = makeMaterial(scene, 'zombie-eye-material', ACTORS.zombie.eyes);
  eyeMaterial.emissiveColor = Color3.FromHexString(ACTORS.zombie.eyes);
  eyeMaterial.disableLighting = true;

  const skin = makeSource(scene, 'zombie-skin-source', skinMaterial);
  const cloth = makeSource(scene, 'zombie-cloth-source', clothMaterial);
  cloth.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  cloth.instancedBuffers ??= {};
  cloth.instancedBuffers[VertexBuffer.ColorKind] = new Color4(1, 1, 1, 1);
  const hair = makeSource(scene, 'zombie-hair-source', hairMaterial);
  const eyes = makeSource(scene, 'zombie-eyes-source', eyeMaterial);
  const teeth = makeSource(scene, 'zombie-teeth-source', teethMaterial);

  return {
    skin,
    cloth,
    hair,
    eyes,
    teeth,
    materials: [skinMaterial, clothMaterial, hairMaterial, eyeMaterial, teethMaterial],
  };
}

function makePart(
  source: Mesh,
  parent: TransformNode,
  name: string,
  size: { width: number; height: number; depth: number },
  position: { x?: number; y?: number; z?: number } = {},
): InstancedMesh {
  const instance = source.createInstance(name);
  instance.parent = parent;
  instance.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
  instance.scaling.set(size.width, size.height, size.depth);
  instance.isPickable = false;
  return instance;
}

function createRig(scene: Scene, sources: ZombieSources, index: number): ZombieRig {
  const spec = ACTORS.zombie.rig;
  const root = new TransformNode(`zombie-rig-${index}`, scene);
  const pelvis = new TransformNode(`zombie-${index}-pelvis`, scene);
  pelvis.parent = root;
  pelvis.position.y = spec.pelvis.y;
  const torso = new TransformNode(`zombie-${index}-torso`, scene);
  torso.parent = pelvis;
  torso.position.y = spec.torso.y;
  const head = new TransformNode(`zombie-${index}-head`, scene);
  head.parent = torso;
  head.position.y = spec.head.y;
  const leftArm = new TransformNode(`zombie-${index}-left-arm`, scene);
  leftArm.parent = torso;
  leftArm.position.set(-spec.arm.offsetX, spec.arm.offsetY, 0);
  const rightArm = new TransformNode(`zombie-${index}-right-arm`, scene);
  rightArm.parent = torso;
  rightArm.position.set(spec.arm.offsetX, spec.arm.offsetY, 0);
  const leftLeg = new TransformNode(`zombie-${index}-left-leg`, scene);
  leftLeg.parent = pelvis;
  leftLeg.position.set(-spec.leg.offsetX, spec.leg.offsetY, 0);
  const rightLeg = new TransformNode(`zombie-${index}-right-leg`, scene);
  rightLeg.parent = pelvis;
  rightLeg.position.set(spec.leg.offsetX, spec.leg.offsetY, 0);

  const pelvisCloth = makePart(sources.cloth, pelvis, `zombie-${index}-pelvis-cloth`, spec.pelvis);
  const torsoCloth = makePart(sources.cloth, torso, `zombie-${index}-torso-mesh`, spec.torso);
  const bodyParts: InstancedMesh[] = [
    pelvisCloth,
    torsoCloth,
    makePart(sources.skin, leftArm, `zombie-${index}-left-arm-mesh`, spec.arm, {
      y: -spec.arm.height / 2,
    }),
    makePart(sources.skin, rightArm, `zombie-${index}-right-arm-mesh`, spec.arm, {
      y: -spec.arm.height / 2,
    }),
    makePart(sources.skin, leftLeg, `zombie-${index}-left-leg-mesh`, spec.leg, {
      y: -spec.leg.height / 2,
    }),
    makePart(sources.skin, rightLeg, `zombie-${index}-right-leg-mesh`, spec.leg, {
      y: -spec.leg.height / 2,
    }),
  ];
  const headMesh = makePart(sources.skin, head, `zombie-${index}-head-mesh`, {
    width: spec.head.width,
    height: spec.head.height,
    depth: spec.head.depth,
  });
  const hairMesh = makePart(
    sources.hair,
    head,
    `zombie-${index}-hair-mesh`,
    {
      width: spec.hair.width,
      height: spec.hair.height,
      depth: spec.hair.depth,
    },
    { y: spec.hair.y },
  );
  const leftEye = makePart(sources.eyes, head, `zombie-${index}-left-eye`, spec.eye, {
    x: -spec.eye.offsetX,
    y: spec.eye.y,
    z: spec.eye.z,
  });
  const rightEye = makePart(sources.eyes, head, `zombie-${index}-right-eye`, spec.eye, {
    x: spec.eye.offsetX,
    y: spec.eye.y,
    z: spec.eye.z,
  });

  const headDetails: InstancedMesh[] = [
    makePart(sources.skin, head, `zombie-${index}-brow`, spec.brow, {
      y: spec.brow.y,
      z: spec.brow.z,
    }),
    makePart(sources.hair, head, `zombie-${index}-mouth`, spec.mouth, {
      y: spec.mouth.y,
      z: spec.mouth.z,
    }),
  ];
  for (const [toothIndex, x] of spec.tooth.offsets.entries()) {
    headDetails.push(
      makePart(sources.teeth, head, `zombie-${index}-tooth-${toothIndex}`, spec.tooth, {
        x,
        y: spec.mouth.y + spec.mouth.height / 2 - spec.tooth.height / 2,
        z: spec.mouth.z - 0.012,
      }),
    );
  }
  for (const [spikeIndex, spike] of spec.hairSpikes.entries()) {
    const part = makePart(
      sources.hair,
      head,
      `zombie-${index}-hair-spike-${spikeIndex}`,
      { width: 0.1, height: spike.height, depth: 0.12 },
      { x: spike.x, y: spec.hair.y + spike.height / 2, z: spike.z },
    );
    part.rotation.z = spike.roll;
    headDetails.push(part);
  }

  const bodyDetails: InstancedMesh[] = [];
  const sleeves: InstancedMesh[] = [];
  for (const [side, arm] of [
    ['left', leftArm],
    ['right', rightArm],
  ] as const) {
    const sleeve = makePart(sources.cloth, arm, `zombie-${index}-${side}-sleeve`, spec.sleeve, {
      y: -spec.sleeve.height / 2 + 0.02,
    });
    sleeves.push(sleeve);
    bodyDetails.push(sleeve);
    for (const [fingerIndex, x] of spec.finger.offsets.entries()) {
      bodyDetails.push(
        makePart(sources.skin, arm, `zombie-${index}-${side}-finger-${fingerIndex}`, spec.finger, {
          x,
          y: -spec.arm.height - spec.finger.height / 2 + 0.03,
        }),
      );
    }
  }
  const rags: InstancedMesh[] = spec.rags.map((rag, ragIndex) =>
    makePart(
      sources.cloth,
      torso,
      `zombie-${index}-rag-${ragIndex}`,
      { width: rag.width, height: rag.height, depth: spec.torso.depth + 0.01 },
      { x: rag.x, y: -spec.torso.height / 2 - rag.height / 2 + 0.02 },
    ),
  );
  bodyParts.push(...bodyDetails, ...rags);
  root.setEnabled(false);

  return {
    root,
    pelvis,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    allParts: [...bodyParts, headMesh, hairMesh, leftEye, rightEye, ...headDetails],
    headParts: [headMesh, hairMesh, leftEye, rightEye, ...headDetails],
    bodyParts,
    cloth: [pelvisCloth, torsoCloth, ...sleeves, ...rags],
    enemyId: null,
    kind: null,
    lastEnemy: null,
    lastHp: null,
    laneIndex: 0,
    flinchUntilTick: -1,
    fallStartTick: null,
    fallUntilTick: null,
  };
}

function copyEnemy(enemy: Enemy): Enemy {
  return { ...enemy };
}

function worldLook(x: number, y: number, z: number): { yaw: number; pitch: number } {
  const horizontal = Math.hypot(x, z);
  return {
    yaw: Math.atan2(x, z),
    pitch: -Math.atan2(y - PLAYER.eyeHeight, horizontal),
  };
}

function interpolateEnemy(previous: Enemy | undefined, current: Enemy, amount: number): Enemy {
  if (!previous || previous.phase !== current.phase) return copyEnemy(current);
  return {
    ...current,
    distance: previous.distance + (current.distance - previous.distance) * amount,
    timer: previous.timer + (current.timer - previous.timer) * amount,
  };
}

export function createZombies(scene: Scene): ZombieViews {
  const sources = createSources(scene);
  const rigs = Array.from({ length: MAX_ALIVE }, (_, index) => createRig(scene, sources, index));
  const rigByEnemyId = new Map<number, ZombieRig>();
  let previousEnemies = new Map<number, Enemy>();

  const releaseRig = (rig: ZombieRig): void => {
    if (rig.enemyId !== null) rigByEnemyId.delete(rig.enemyId);
    rig.root.setEnabled(false);
    for (const part of rig.allParts) {
      part.isPickable = false;
      part.metadata = null;
    }
    rig.enemyId = null;
    rig.kind = null;
    rig.lastEnemy = null;
    rig.lastHp = null;
    rig.flinchUntilTick = -1;
    rig.fallStartTick = null;
    rig.fallUntilTick = null;
  };

  const acquireRig = (enemy: Enemy): ZombieRig => {
    const assigned = rigByEnemyId.get(enemy.id);
    if (assigned) return assigned;

    const free = rigs.find((rig) => rig.enemyId === null);
    const recyclable = rigs
      .filter((rig) => rig.fallUntilTick !== null)
      .sort((a, b) => (a.fallUntilTick ?? 0) - (b.fallUntilTick ?? 0))[0];
    const rig = free ?? recyclable ?? rigs[0];
    if (!rig) throw new Error('Zombie rig pool is empty');
    releaseRig(rig);
    rig.enemyId = enemy.id;
    rig.kind = enemy.kind;
    rig.lastEnemy = copyEnemy(enemy);
    rig.lastHp = enemy.hp;
    rigByEnemyId.set(enemy.id, rig);

    const scale = ACTORS.zombie.scale[enemy.kind];
    rig.root.scaling.set(scale.x, scale.y, scale.z);
    const clothColor = Color3.FromHexString(ENEMIES[enemy.kind].cloth);
    for (const cloth of rig.cloth) {
      cloth.instancedBuffers[VertexBuffer.ColorKind] = new Color4(
        clothColor.r,
        clothColor.g,
        clothColor.b,
        1,
      );
    }
    return rig;
  };

  const setTargets = (rig: ZombieRig, enemyId: number): void => {
    for (const part of rig.headParts) {
      part.metadata = { enemyId, head: true };
      part.isPickable = true;
    }
    for (const part of rig.bodyParts) {
      part.metadata = { enemyId, head: false };
      part.isPickable = true;
    }
  };

  const applyPose = (
    rig: ZombieRig,
    enemy: Enemy,
    lane: number,
    tick: number,
    stateTick: number,
  ): void => {
    const pose: ZombiePose = zombiePose(enemy, lane, tick);
    const age = Math.max(0, stateTick - (rig.fallStartTick ?? stateTick));
    const fallProgress = enemy.phase === 'dead' ? Math.min(1, age / ACTORS.effects.fallTicks) : 0;
    if (enemy.phase === 'dead') {
      const progressTimer = Math.min(ACTORS.effects.fallTicks, age);
      Object.assign(pose.joints, zombiePose({ ...enemy, timer: progressTimer }, lane, tick).joints);
    } else {
      const flinchLeft = rig.flinchUntilTick - stateTick;
      if (flinchLeft > 0) {
        const progress = 1 - flinchLeft / ACTORS.effects.flinchTicks;
        pose.joints.torso -= Math.sin(progress * Math.PI) * 0.32;
        pose.joints.head += Math.sin(progress * Math.PI) * 0.18;
        pose.joints.leftArm += Math.sin(progress * Math.PI) * 0.24;
        pose.joints.rightArm -= Math.sin(progress * Math.PI) * 0.24;
      }
    }

    rig.root.position.set(pose.x, pose.y, pose.z);
    rig.root.rotation.set(-fallProgress * (Math.PI / 2), pose.yaw, 0);
    rig.pelvis.rotation.x = pose.joints.pelvis;
    rig.torso.rotation.x = pose.joints.torso;
    rig.head.rotation.x = pose.joints.head;
    rig.leftArm.rotation.x = pose.joints.leftArm;
    rig.rightArm.rotation.x = pose.joints.rightArm;
    rig.leftLeg.rotation.x = pose.joints.leftLeg;
    rig.rightLeg.rotation.x = pose.joints.rightLeg;
  };

  const view: ZombieViews = {
    rigCount: rigs.length,
    beforeStep: (state) => {
      previousEnemies = new Map(state.enemies.map((enemy) => [enemy.id, copyEnemy(enemy)]));
    },
    sync: (state, interpolation) => {
      const alpha = Math.max(0, Math.min(1, interpolation));
      const tick = Math.max(0, state.tick - 1 + alpha);
      const present = new Set<number>();

      for (const enemy of state.enemies) {
        const rig = acquireRig(enemy);
        present.add(enemy.id);
        const previous = previousEnemies.get(enemy.id);
        if (enemy.phase !== 'dead' && rig.lastHp !== null && enemy.hp < rig.lastHp) {
          rig.flinchUntilTick = state.tick + ACTORS.effects.flinchTicks;
        }
        const lane = state.windows[enemy.window]?.queue.indexOf(enemy.id) ?? -1;
        rig.laneIndex = lane >= 0 ? lane : 0;
        rig.lastEnemy = copyEnemy(enemy);
        rig.lastHp = enemy.hp;
        if (enemy.phase === 'dead' && rig.fallStartTick === null) {
          rig.fallStartTick = state.tick;
          rig.fallUntilTick = state.tick + ACTORS.effects.fallTicks;
        }
        rig.root.setEnabled(true);
        setTargets(rig, enemy.id);
        const displayEnemy = interpolateEnemy(previous, enemy, alpha);
        if (displayEnemy.phase === 'dead') {
          displayEnemy.timer = Math.max(0, state.tick + alpha - (rig.fallStartTick ?? state.tick));
        }
        applyPose(rig, displayEnemy, rig.laneIndex, tick, state.tick + alpha);
      }

      for (const rig of rigs) {
        if (rig.enemyId === null || present.has(rig.enemyId)) continue;
        const currentTick = state.tick + alpha;
        if (
          rig.lastEnemy &&
          rig.fallStartTick !== null &&
          rig.fallUntilTick !== null &&
          currentTick <= rig.fallUntilTick
        ) {
          const deadEnemy: Enemy = {
            ...rig.lastEnemy,
            phase: 'dead',
            timer: currentTick - rig.fallStartTick,
          };
          rig.root.setEnabled(true);
          applyPose(rig, deadEnemy, rig.laneIndex, tick, currentTick);
        } else {
          releaseRig(rig);
        }
      }
    },
    handleEvents: (events, state) => {
      for (const event of events) {
        if (event.type !== 'Kill') continue;
        const enemy = state.enemies.find((candidate) => candidate.id === event.enemyId);
        if (!enemy) continue;
        const rig = acquireRig(enemy);
        rig.fallStartTick = state.tick;
        rig.fallUntilTick = state.tick + ACTORS.effects.fallTicks;
        rig.lastEnemy = { ...enemy, phase: 'dead' };
      }
    },
    reset: () => {
      previousEnemies.clear();
      for (const rig of rigs) releaseRig(rig);
    },
    aimAt: (state, window, part) => {
      if (part === 'goldBox') {
        const active = state.goldBox?.window === window;
        if (!active) return null;
        const angle = windowYaw(window);
        const z = WORLD.wallPlane + 0.18;
        return worldLook(z * Math.sin(angle), 2.25, z * Math.cos(angle));
      }
      const queuedId = state.windows[window]?.queue[0];
      const enemy =
        state.enemies.find((candidate) => candidate.id === queuedId) ??
        state.enemies.find(
          (candidate) => candidate.window === window && candidate.phase !== 'dead',
        );
      if (!enemy) return null;
      const lane = state.windows[window]?.queue.indexOf(enemy.id) ?? -1;
      const pose = zombiePose(enemy, lane >= 0 ? lane : 0, state.tick);
      const scale = ACTORS.zombie.scale[enemy.kind];
      const height = part === 'head' ? ACTORS.zombie.aim.headHeight : ACTORS.zombie.aim.bodyHeight;
      return worldLook(pose.x, pose.y + height * scale.y, pose.z);
    },
    dispose: () => {
      previousEnemies.clear();
      rigByEnemyId.clear();
      for (const rig of rigs) rig.root.dispose(false, false);
      for (const source of [
        sources.skin,
        sources.cloth,
        sources.hair,
        sources.eyes,
        sources.teeth,
      ]) {
        source.dispose(false, false);
      }
      for (const material of sources.materials) material.dispose(false, false);
    },
  };

  return view;
}
