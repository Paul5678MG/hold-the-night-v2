import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { SCENE, WINDOW_COUNT, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes, sideYaw, wallToWorld } from './meshUtils';
import { createRng } from './rng';

const QUARTER = Math.PI / 2;

function angleFromWindowAxis(x: number, z: number): number {
  const angle = Math.atan2(x, z);
  const offset = ((angle % QUARTER) + QUARTER) % QUARTER;
  return Math.min(offset, QUARTER - offset);
}

function addTree(
  scene: Scene,
  trunkMeshes: Mesh[],
  foliageMeshes: Mesh[],
  treeIndex: number,
  x: number,
  z: number,
  height: number,
): void {
  const trunkHeight = Math.min(SCENE.forest.trunkHeight, height * 0.3);
  const trunk = CreateCylinder(
    `forest-trunk-${treeIndex}`,
    { height: trunkHeight, diameterTop: 0.2, diameterBottom: 0.32, tessellation: 5 },
    scene,
  );
  trunk.position.set(x, trunkHeight / 2, z);
  trunkMeshes.push(trunk);

  const tiers = SCENE.forest.canopyTiers;
  const tierHeight = (height * 0.74) / tiers;
  for (let tier = 0; tier < tiers; tier += 1) {
    const coneHeight = height * (0.5 - tier * 0.06);
    const cone = CreateCylinder(
      `forest-foliage-${treeIndex}-${tier}`,
      {
        height: coneHeight,
        diameterTop: 0,
        diameterBottom: height * (0.5 - tier * 0.1),
        tessellation: 6,
      },
      scene,
    );
    cone.position.set(x, height * 0.16 + tierHeight * tier + coneHeight / 2, z);
    cone.rotation.y = treeIndex * 0.37 + tier;
    foliageMeshes.push(cone);
  }
}

export function createOutside(scene: Scene, materials: RenderMaterials): void {
  scene.clearColor = Color4.FromHexString(`${SCENE.palette.sky}ff`);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = Color3.FromHexString(SCENE.fog.color);
  scene.fogDensity = SCENE.fog.density;

  const forest = SCENE.forest;
  const groundSize = forest.maxRadius * 2 + WORLD.cabinSize;
  const ground = CreateGround(
    'outside-ground',
    { width: groundSize, height: groundSize, subdivisions: 1 },
    scene,
  );
  ground.position.y = -WORLD.structure.floorThickness;
  ground.material = materials.outsideGround;
  ground.isPickable = false;
  ground.freezeWorldMatrix();

  const random = createRng(forest.seed);
  const trunkMeshes: Mesh[] = [];
  const foliageMeshes: Mesh[] = [];
  const radiusRange = forest.maxRadius - forest.minRadius;
  let treeIndex = 0;

  for (let ring = 0; ring < forest.rings; ring += 1) {
    const radius = forest.minRadius + (radiusRange * (ring + 0.5)) / forest.rings;
    const angleOffset = random() * Math.PI * 2;
    for (let index = 0; index < forest.treesPerRing; index += 1) {
      const angle =
        angleOffset + ((index + (random() - 0.5) * 0.6) / forest.treesPerRing) * Math.PI * 2;
      const treeRadius = radius + (random() - 0.5) * (radiusRange / forest.rings) * 0.8;
      const height = forest.minHeight + random() * (forest.maxHeight - forest.minHeight);
      const x = Math.cos(angle) * treeRadius;
      const z = Math.sin(angle) * treeRadius;
      const canopyAngle = (height * 0.25) / treeRadius;
      if (Math.max(Math.abs(x), Math.abs(z)) < forest.cabinClearance) continue;
      if (angleFromWindowAxis(x, z) < forest.corridorHalfAngle + canopyAngle * 0.5) continue;
      addTree(scene, trunkMeshes, foliageMeshes, treeIndex, x, z, height);
      treeIndex += 1;
    }
  }

  const trunks = mergeMeshes('layered-fir-trunks', trunkMeshes, materials.treeTrunk);
  trunks.isPickable = false;
  trunks.freezeWorldMatrix();
  const foliage = mergeMeshes('layered-fir-canopies', foliageMeshes, materials.treeFoliage);
  foliage.isPickable = false;
  foliage.freezeWorldMatrix();

  const fogPlanes: Mesh[] = [];
  const groundFog = SCENE.groundFog;
  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (const [layer, offset] of groundFog.offsets.entries()) {
      const world = wallToWorld(0, WORLD.wallPlane + offset, side);
      const plane = CreatePlane(
        `corridor-ground-fog-${side}-${layer}`,
        { width: groundFog.width * (1 + layer * 0.35), height: groundFog.height },
        scene,
      );
      plane.position.set(world.x, groundFog.centerY, world.z);
      plane.rotation.y = sideYaw(side);
      fogPlanes.push(plane);
    }
  }
  const fog = mergeMeshes('corridor-ground-fog', fogPlanes, materials.groundFog);
  fog.isPickable = false;
  fog.freezeWorldMatrix();

  const moon = CreateDisc(
    'outside-moon',
    { radius: SCENE.moon.discSize / 2, tessellation: 24 },
    scene,
  );
  moon.position.set(
    SCENE.moon.discPosition.x,
    SCENE.moon.discPosition.y,
    SCENE.moon.discPosition.z,
  );
  moon.material = materials.moonDisc;
  moon.isPickable = false;
  moon.freezeWorldMatrix();
}
