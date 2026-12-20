import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { ACTORS, ENEMIES, MAX_ALIVE, PLAYER, WORLD } from '../config';
import type { Enemy, EnemyKind, GameEvent, GameState, WindowId } from '../simulation/types';
import type { DebugAimPart, StageOffset } from './runLoop';
import { windowYaw } from './look';
import { zombiePose, type ZombiePose } from './zombiePose';

interface RigNodes {
  root: TransformNode;
  pelvis: TransformNode;
  torso: TransformNode;
  head: TransformNode;
  jaw: TransformNode;
  leftArm: TransformNode;
  rightArm: TransformNode;
  leftElbow: TransformNode;
  rightElbow: TransformNode;
  leftLeg: TransformNode;
  rightLeg: TransformNode;
  leftKnee: TransformNode;
  rightKnee: TransformNode;
}

interface ZombieRig extends RigNodes {
  allParts: InstancedMesh[];
  headParts: InstancedMesh[];
  bodyParts: InstancedMesh[];
  cloth: InstancedMesh[];
  contactShadow: InstancedMesh;
  bruteShoulderPads: InstancedMesh[];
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
    enemyId?: number,
  ): { yaw: number; pitch: number } | null;
  setStageOffset(offsetY: number): void;
  setStageDepthOffset(offsetZ: number): void;
  setStageEnemyOffsets(offsets: ReadonlyMap<number, StageOffset>): void;
  dispose(): void;
}

interface ZombieSources {
  skin: Mesh;
  cloth: Mesh;
  hair: Mesh;
  eyes: Mesh;
  teeth: Mesh;
  details: Mesh;
  shadow: Mesh;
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

function colorBuffer(hex: string): Color4 {
  const color = Color3.FromHexString(hex);
  return new Color4(color.r, color.g, color.b, 1);
}

function createSources(scene: Scene): ZombieSources {
  const skinMaterial = makeMaterial(scene, 'zombie-skin-material', ACTORS.zombie.skin);
  skinMaterial.emissiveColor = Color3.FromHexString(ACTORS.zombie.skinEmissive);
  addRimLight(skinMaterial);
  const clothMaterial = makeMaterial(scene, 'zombie-cloth-material', '#ffffff');
  clothMaterial.emissiveColor = Color3.FromHexString(ACTORS.zombie.clothEmissive);
  addRimLight(clothMaterial);
  const detailsMaterial = makeMaterial(scene, 'zombie-details-material', '#ffffff');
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
  const details = makeSource(scene, 'zombie-details-source', detailsMaterial);
  details.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  details.instancedBuffers ??= {};
  details.instancedBuffers[VertexBuffer.ColorKind] = new Color4(1, 1, 1, 1);
  const hair = makeSource(scene, 'zombie-hair-source', hairMaterial);
  const eyes = makeSource(scene, 'zombie-eyes-source', eyeMaterial);
  const teeth = makeSource(scene, 'zombie-teeth-source', teethMaterial);
  const shadowMaterial = makeMaterial(
    scene,
    'zombie-contact-shadow-material',
    ACTORS.zombie.rig.shadow.color,
  );
  shadowMaterial.disableLighting = true;
  shadowMaterial.alpha = ACTORS.zombie.rig.shadow.alpha;
  shadowMaterial.backFaceCulling = false;
  const shadow = CreateDisc(
    'zombie-contact-shadow-source',
    { radius: ACTORS.zombie.rig.shadow.radius, tessellation: 16 },
    scene,
  );
  shadow.material = shadowMaterial;
  shadow.isPickable = false;
  shadow.isVisible = false;

  return {
    skin,
    cloth,
    hair,
    eyes,
    teeth,
    details,
    shadow,
    materials: [
      skinMaterial,
      clothMaterial,
      detailsMaterial,
      hairMaterial,
      eyeMaterial,
      teethMaterial,
      shadowMaterial,
    ],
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

function makeColoredPart(
  source: Mesh,
  parent: TransformNode,
  name: string,
  size: { width: number; height: number; depth: number },
  position: { x?: number; y?: number; z?: number },
  color: string,
): InstancedMesh {
  const instance = makePart(source, parent, name, size, position);
  instance.instancedBuffers ??= {};
  instance.instancedBuffers[VertexBuffer.ColorKind] = colorBuffer(color);
  return instance;
}

function createRig(scene: Scene, sources: ZombieSources, index: number): ZombieRig {
  const spec = ACTORS.zombie.rig;
  const root = new TransformNode(`zombie-rig-${index}`, scene);
  const pelvis = new TransformNode(`zombie-${index}-pelvis`, scene);
  pelvis.parent = root;
  pelvis.position.y = spec.hip.y;
  const torso = new TransformNode(`zombie-${index}-torso`, scene);
  torso.parent = root;
  torso.position.y = spec.chestY;
  const head = new TransformNode(`zombie-${index}-head`, scene);
  head.parent = torso;
  head.position.y = spec.head.y;
  const jaw = new TransformNode(`zombie-${index}-jaw`, scene);
  jaw.parent = head;
  jaw.position.set(0, spec.jaw.y, spec.jaw.z);

  const allParts: InstancedMesh[] = [];
  const bodyParts: InstancedMesh[] = [];
  const headParts: InstancedMesh[] = [];
  const cloth: InstancedMesh[] = [];
  const bruteShoulderPads: InstancedMesh[] = [];
  const addBody = (part: InstancedMesh): InstancedMesh => {
    allParts.push(part);
    bodyParts.push(part);
    return part;
  };
  const addHead = (part: InstancedMesh): InstancedMesh => {
    allParts.push(part);
    headParts.push(part);
    return part;
  };
  const addCloth = (part: InstancedMesh): InstancedMesh => {
    cloth.push(part);
    return addBody(part);
  };
  const makeBodyDetail = (
    parent: TransformNode,
    name: string,
    size: { width: number; height: number; depth: number },
    position: { x?: number; y?: number; z?: number },
    color: string,
  ): InstancedMesh =>
    addBody(
      makeColoredPart(sources.details, parent, `zombie-${index}-${name}`, size, position, color),
    );
  const makeHeadDetail = (
    parent: TransformNode,
    name: string,
    size: { width: number; height: number; depth: number },
    position: { x?: number; y?: number; z?: number },
    color: string,
  ): InstancedMesh =>
    addHead(
      makeColoredPart(sources.details, parent, `zombie-${index}-${name}`, size, position, color),
    );

  const torsoMesh = makePart(sources.cloth, torso, `zombie-${index}-torso-mesh`, spec.torso, {
    y: spec.torso.y,
  });
  addCloth(torsoMesh);

  makeBodyDetail(pelvis, 'belt', spec.belt, {}, spec.belt.color);
  for (const [ragIndex, rag] of spec.beltRags.entries()) {
    makeBodyDetail(
      pelvis,
      `belt-rag-${ragIndex}`,
      { width: rag.width, height: rag.height, depth: spec.belt.depth },
      { x: rag.x, y: -spec.belt.height / 2 - rag.height / 2 },
      rag.color,
    );
  }
  for (const [index, position] of spec.lapel.positions.entries()) {
    makeBodyDetail(torso, `lapel-${index}`, spec.lapel, position, spec.lapel.color);
  }
  for (const position of spec.pocket.positions) {
    const side = position.x < 0 ? 'left' : 'right';
    makeBodyDetail(torso, `${side}-pocket`, spec.pocket, position, spec.pocket.color);
    makeBodyDetail(
      torso,
      `${side}-pocket-flap`,
      spec.pocketFlap,
      {
        x: position.x,
        y: position.y + spec.pocket.height / 2 + spec.pocketFlap.height / 2,
        z: position.z - spec.pocket.depth / 2 - spec.pocketFlap.depth / 2,
      },
      spec.pocketFlap.color,
    );
  }
  const strap = makeBodyDetail(
    torso,
    'strap',
    spec.strap,
    { x: spec.strap.x, y: spec.strap.y, z: spec.strap.z },
    spec.strap.color,
  );
  strap.rotation.z = spec.strap.angle;
  makeBodyDetail(
    torso,
    'buckle',
    spec.buckle,
    { x: spec.buckle.x, y: spec.buckle.y, z: spec.buckle.z },
    spec.buckle.color,
  );

  const headMesh = addHead(makePart(sources.skin, head, `zombie-${index}-head-mesh`, spec.head));
  addHead(makePart(sources.hair, head, `zombie-${index}-hair-mesh`, spec.hair, { y: spec.hair.y }));
  const leftEye = addHead(
    makePart(sources.eyes, head, `zombie-${index}-left-eye`, spec.eye, {
      x: -spec.eye.offsetX,
      y: spec.eye.y,
      z: spec.eye.z,
    }),
  );
  leftEye.rotation.z = -spec.eye.tilt;
  const rightEye = addHead(
    makePart(sources.eyes, head, `zombie-${index}-right-eye`, spec.eye, {
      x: spec.eye.offsetX,
      y: spec.eye.y,
      z: spec.eye.z,
    }),
  );
  rightEye.rotation.z = spec.eye.tilt;
  const nose = makeHeadDetail(
    head,
    'nose',
    spec.nose,
    { y: spec.nose.y, z: spec.nose.z },
    spec.nose.color,
  );
  for (const [side, sign] of [
    ['left', -1],
    ['right', 1],
  ] as const) {
    const ear = makeHeadDetail(
      head,
      `${side}-ear`,
      spec.ear,
      { x: sign * spec.ear.offsetX, y: spec.ear.y, z: spec.ear.z },
      spec.ear.color,
    );
    void ear;
    const brow = makeHeadDetail(
      head,
      `${side}-brow`,
      spec.brow,
      { x: sign * spec.brow.offsetX, y: spec.brow.y, z: spec.brow.z },
      spec.brow.color,
    );
    brow.rotation.z = sign * spec.brow.tilt;
  }
  void headMesh;
  void nose;
  makeHeadDetail(jaw, 'jaw-mesh', spec.jaw, { y: spec.jaw.meshY }, spec.jaw.color);
  makeHeadDetail(jaw, 'mouth', spec.mouth, { y: spec.mouth.y, z: spec.mouth.z }, spec.mouth.color);
  for (const [toothIndex, x] of spec.tooth.xOffsets.entries()) {
    addHead(
      makePart(sources.teeth, jaw, `zombie-${index}-tooth-${toothIndex}`, spec.tooth, {
        x,
        y: spec.mouth.y + spec.mouth.height / 2 - spec.tooth.height / 2,
        z: spec.mouth.z - spec.mouth.depth / 2 - spec.tooth.depth / 2,
      }),
    );
  }
  for (const [tuftIndex, tuft] of spec.hairTufts.entries()) {
    const tuftPart = addHead(
      makePart(sources.hair, head, `zombie-${index}-hair-tuft-${tuftIndex}`, tuft, {
        x: tuft.x,
        y: tuft.y,
        z: tuft.z,
      }),
    );
    tuftPart.rotation.z = tuft.roll;
  }

  const makeArm = (
    side: 'left' | 'right',
    sign: -1 | 1,
  ): { shoulder: TransformNode; elbow: TransformNode } => {
    const shoulder = new TransformNode(`zombie-${index}-${side}-arm`, scene);
    shoulder.parent = torso;
    shoulder.position.set(sign * spec.shoulder.offsetX, spec.shoulder.y, 0);
    const elbow = new TransformNode(`zombie-${index}-${side}-elbow`, scene);
    elbow.parent = shoulder;
    elbow.position.y = -spec.elbowDrop;
    addCloth(
      makePart(sources.cloth, shoulder, `zombie-${index}-${side}-upper-arm`, spec.upperArm, {
        y: -spec.upperArm.height / 2,
      }),
    );
    makeBodyDetail(
      elbow,
      `${side}-forearm`,
      spec.forearm,
      { y: -spec.forearm.height / 2 },
      spec.forearm.color,
    );
    makeBodyDetail(
      elbow,
      `${side}-wrist-wrap`,
      spec.wristWrap,
      { y: -spec.forearm.height + spec.wristWrap.height / 2 },
      spec.wristWrap.color,
    );
    makeBodyDetail(
      elbow,
      `${side}-hand`,
      spec.hand,
      { y: -spec.forearm.height - spec.hand.height / 2, z: spec.hand.z },
      spec.hand.color,
    );
    for (const [fingerIndex, x] of spec.finger.offsets.entries()) {
      makeBodyDetail(
        elbow,
        `${side}-finger-${fingerIndex}`,
        spec.finger,
        {
          x,
          y: -spec.forearm.height - spec.hand.height / 2 + spec.finger.y,
          z: spec.hand.z + spec.finger.z,
        },
        spec.finger.color,
      );
    }
    const shoulderPad = makeBodyDetail(
      shoulder,
      `${side}-brute-shoulder-pad`,
      spec.bruteShoulderPad,
      {},
      spec.bruteShoulderPad.color,
    );
    shoulderPad.setEnabled(false);
    bruteShoulderPads.push(shoulderPad);
    return { shoulder, elbow };
  };
  const leftArmParts = makeArm('left', -1);
  const rightArmParts = makeArm('right', 1);

  const makeLeg = (
    side: 'left' | 'right',
    sign: -1 | 1,
  ): { leg: TransformNode; knee: TransformNode } => {
    const leg = new TransformNode(`zombie-${index}-${side}-leg`, scene);
    leg.parent = pelvis;
    leg.position.x = sign * spec.hip.offsetX;
    const knee = new TransformNode(`zombie-${index}-${side}-knee`, scene);
    knee.parent = leg;
    knee.position.y = -spec.kneeDrop;
    makeBodyDetail(
      leg,
      `${side}-thigh`,
      spec.thigh,
      { y: -spec.thigh.height / 2 },
      spec.thigh.color,
    );
    makeBodyDetail(knee, `${side}-shin`, spec.shin, { y: -spec.shin.height / 2 }, spec.shin.color);
    makeBodyDetail(
      knee,
      `${side}-knee-patch`,
      spec.kneePatch,
      { y: spec.kneePatch.y, z: spec.kneePatch.z },
      spec.kneePatch.color,
    );
    const bootY = spec.kneeDrop - spec.hip.y + spec.boot.height / 2;
    makeBodyDetail(knee, `${side}-boot`, spec.boot, { y: bootY, z: spec.boot.z }, spec.boot.color);
    makeBodyDetail(
      knee,
      `${side}-boot-strap`,
      spec.bootStrap,
      { y: bootY + spec.bootStrap.y, z: spec.boot.z + spec.bootStrap.z },
      spec.bootStrap.color,
    );
    return { leg, knee };
  };
  const leftLegParts = makeLeg('left', -1);
  const rightLegParts = makeLeg('right', 1);

  const contactShadow = sources.shadow.createInstance(`zombie-${index}-contact-shadow`);
  contactShadow.parent = root;
  contactShadow.position.y = spec.shadow.y;
  contactShadow.rotation.x = Math.PI / 2;
  contactShadow.isPickable = false;
  contactShadow.setEnabled(false);
  allParts.push(contactShadow);
  root.setEnabled(false);

  return {
    root,
    pelvis,
    torso,
    head,
    jaw,
    leftArm: leftArmParts.shoulder,
    rightArm: rightArmParts.shoulder,
    leftElbow: leftArmParts.elbow,
    rightElbow: rightArmParts.elbow,
    leftLeg: leftLegParts.leg,
    rightLeg: rightLegParts.leg,
    leftKnee: leftLegParts.knee,
    rightKnee: rightLegParts.knee,
    allParts,
    headParts,
    bodyParts,
    cloth,
    contactShadow,
    bruteShoulderPads,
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
  const walked =
    previous.x !== undefined &&
    previous.z !== undefined &&
    current.x !== undefined &&
    current.z !== undefined
      ? {
          x: previous.x + (current.x - previous.x) * amount,
          z: previous.z + (current.z - previous.z) * amount,
        }
      : {};
  return {
    ...current,
    ...walked,
    distance: previous.distance + (current.distance - previous.distance) * amount,
    timer: previous.timer + (current.timer - previous.timer) * amount,
  };
}

export function createZombies(scene: Scene): ZombieViews {
  const sources = createSources(scene);
  const rigs = Array.from({ length: MAX_ALIVE }, (_, index) => createRig(scene, sources, index));
  const rigByEnemyId = new Map<number, ZombieRig>();
  let previousEnemies = new Map<number, Enemy>();
  let stageOffsetY = 0;
  let stageOffsetZ = 0;
  let stageEnemyOffsets = new Map<number, StageOffset>();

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
    rig.torso.scaling.x = enemy.kind === 'brute' ? ACTORS.zombie.rig.bruteTorsoWidthScale : 1;
    for (const shoulderPad of rig.bruteShoulderPads) {
      shoulderPad.setEnabled(enemy.kind === 'brute');
    }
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
    boards?: number,
  ): void => {
    const pose: ZombiePose = zombiePose(enemy, lane, tick, boards);
    const age = Math.max(0, stateTick - (rig.fallStartTick ?? stateTick));
    if (enemy.phase === 'dead') {
      const progressTimer = Math.min(ACTORS.effects.fallTicks, age);
      Object.assign(pose.joints, zombiePose({ ...enemy, timer: progressTimer }, lane, tick).joints);
    } else {
      const flinchLeft = rig.flinchUntilTick - stateTick;
      if (flinchLeft > 0) {
        const remaining = Math.min(1, flinchLeft / ACTORS.effects.flinchTicks);
        const eased = remaining * remaining;
        const hit = ACTORS.zombie.gait;
        pose.joints.torso += hit.hitChestBack * eased;
        pose.joints.head += hit.hitHeadBack * eased;
        pose.joints.leftArm += hit.hitArmBack * eased;
        pose.joints.rightArm += hit.hitArmBack * eased;
      }
    }

    const enemyOffset = stageEnemyOffsets.get(enemy.id);
    const offsetY = stageOffsetY + (enemyOffset?.y ?? 0);
    const offsetZ = stageOffsetZ + (enemyOffset?.z ?? 0);
    rig.root.position.set(pose.x, pose.y + offsetY, pose.z + offsetZ);
    rig.root.rotation.set(0, pose.yaw, 0);
    const scale = ACTORS.zombie.scale[enemy.kind];
    rig.contactShadow.position.y = (ACTORS.zombie.rig.shadow.y - pose.y - offsetY) / scale.y;
    rig.contactShadow.isVisible = true;
    rig.pelvis.rotation.x = pose.joints.pelvis;
    rig.torso.rotation.x = pose.joints.torso;
    rig.torso.rotation.y = pose.joints.torsoTwist;
    rig.torso.rotation.z = pose.joints.torsoRoll;
    rig.head.rotation.x = pose.joints.head;
    rig.head.rotation.y = pose.joints.headYaw;
    rig.head.rotation.z = pose.joints.headRoll;
    rig.jaw.rotation.x = pose.joints.jaw;
    rig.leftArm.rotation.x = pose.joints.leftArm;
    rig.leftArm.rotation.z = pose.joints.leftArmSpread;
    rig.rightArm.rotation.x = pose.joints.rightArm;
    rig.rightArm.rotation.z = pose.joints.rightArmSpread;
    rig.leftElbow.rotation.x = pose.joints.leftElbow;
    rig.rightElbow.rotation.x = pose.joints.rightElbow;
    rig.leftLeg.rotation.x = pose.joints.leftLeg;
    rig.rightLeg.rotation.x = pose.joints.rightLeg;
    rig.leftKnee.rotation.x = -pose.joints.leftKnee;
    rig.rightKnee.rotation.x = -pose.joints.rightKnee;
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
        rig.contactShadow.setEnabled(enemy.phase === 'inside');
        setTargets(rig, enemy.id);
        const displayEnemy = interpolateEnemy(previous, enemy, alpha);
        if (displayEnemy.phase === 'dead') {
          displayEnemy.timer = Math.max(0, state.tick + alpha - (rig.fallStartTick ?? state.tick));
        }
        applyPose(
          rig,
          displayEnemy,
          rig.laneIndex,
          tick,
          state.tick + alpha,
          state.windows[enemy.window]?.boards,
        );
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
      stageOffsetY = 0;
      stageOffsetZ = 0;
      stageEnemyOffsets.clear();
      previousEnemies.clear();
      for (const rig of rigs) releaseRig(rig);
    },
    aimAt: (state, window, part, enemyId) => {
      if (part === 'goldBox') {
        const active = state.goldBox?.window === window;
        if (!active) return null;
        const angle = windowYaw(window);
        const z = WORLD.wallPlane + 0.18;
        return worldLook(z * Math.sin(angle), 2.25, z * Math.cos(angle));
      }
      const queuedId = state.windows[window]?.queue[0];
      const enemy =
        enemyId === undefined
          ? (state.enemies.find((candidate) => candidate.id === queuedId) ??
            state.enemies.find(
              (candidate) => candidate.window === window && candidate.phase !== 'dead',
            ))
          : state.enemies.find(
              (candidate) =>
                candidate.id === enemyId &&
                candidate.window === window &&
                candidate.phase !== 'dead',
            );
      if (!enemy) return null;
      if (enemyId !== undefined) {
        const rig = rigByEnemyId.get(enemy.id);
        const targetPart = part === 'head' ? rig?.headParts[0] : rig?.bodyParts[1];
        if (targetPart) {
          targetPart.computeWorldMatrix(true);
          const targetPosition = targetPart.getAbsolutePosition();
          return worldLook(targetPosition.x, targetPosition.y, targetPosition.z);
        }
      }
      const lane = state.windows[window]?.queue.indexOf(enemy.id) ?? -1;
      const pose = zombiePose(enemy, lane >= 0 ? lane : 0, state.tick);
      const scale = ACTORS.zombie.scale[enemy.kind];
      const height = part === 'head' ? ACTORS.zombie.aim.headHeight : ACTORS.zombie.aim.bodyHeight;
      return worldLook(pose.x, pose.y + height * scale.y, pose.z);
    },
    setStageOffset: (offsetY) => {
      stageOffsetY = offsetY;
    },
    setStageDepthOffset: (offsetZ) => {
      stageOffsetZ = offsetZ;
    },
    setStageEnemyOffsets: (offsets) => {
      stageEnemyOffsets = new Map(offsets);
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
        sources.details,
        sources.shadow,
      ]) {
        source.dispose(false, false);
      }
      for (const material of sources.materials) material.dispose(false, false);
    },
  };

  return view;
}
