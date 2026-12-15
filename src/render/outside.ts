import { Color3, Mesh, MeshBuilder, Scene } from '@babylonjs/core';
import { SCENE, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';
import { createRng } from './rng';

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
  const trunk = MeshBuilder.CreateCylinder(
    `forest-trunk-${treeIndex}`,
    { height: trunkHeight, diameterTop: 0.18, diameterBottom: 0.28, tessellation: 5 },
    scene,
  );
  trunk.position.set(x, trunkHeight / 2, z);
  trunkMeshes.push(trunk);

  const tierHeight = (height * 0.72) / SCENE.forest.canopyTiers;
  for (let tier = 0; tier < SCENE.forest.canopyTiers; tier += 1) {
    const coneHeight = height * 0.54;
    const cone = MeshBuilder.CreateCylinder(
      `forest-foliage-${treeIndex}-${tier}`,
      {
        height: coneHeight,
        diameterTop: 0,
        diameterBottom: height * (0.56 - tier * 0.1),
        tessellation: 5,
      },
      scene,
    );
    cone.position.set(x, height * 0.18 + tierHeight * tier + coneHeight / 2, z);
    cone.rotation.y = treeIndex * 0.37 + tier;
    foliageMeshes.push(cone);
  }
}

export function createOutside(scene: Scene, materials: RenderMaterials): void {
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = Color3.FromHexString(SCENE.fog.color);
  scene.fogDensity = SCENE.fog.density;

  const groundSize = SCENE.forest.maxRadius * 2 + WORLD.cabinSize;
  const ground = MeshBuilder.CreateGround(
    'outside-ground',
    { width: groundSize, height: groundSize, subdivisions: 1 },
    scene,
  );
  ground.position.y = -WORLD.structure.floorThickness;
  ground.material = materials.outsideGround;
  ground.isPickable = false;
  ground.freezeWorldMatrix();

  const random = createRng(SCENE.forest.seed);
  const trunkMeshes: Mesh[] = [];
  const foliageMeshes: Mesh[] = [];
  const radiusRange = SCENE.forest.maxRadius - SCENE.forest.minRadius;
  let treeIndex = 0;

  for (let ring = 0; ring < SCENE.forest.rings; ring += 1) {
    const radius = SCENE.forest.minRadius + (radiusRange * (ring + 0.5)) / SCENE.forest.rings;
    const angleOffset = random() * Math.PI * 2;
    for (let index = 0; index < SCENE.forest.treesPerRing; index += 1) {
      const angle = angleOffset + (index / SCENE.forest.treesPerRing) * Math.PI * 2;
      const treeRadius = radius + (random() - 0.5) * radiusRange * 0.04;
      const height =
        SCENE.forest.minHeight + random() * (SCENE.forest.maxHeight - SCENE.forest.minHeight);
      addTree(
        scene,
        trunkMeshes,
        foliageMeshes,
        treeIndex,
        Math.cos(angle) * treeRadius,
        Math.sin(angle) * treeRadius,
        height,
      );
      treeIndex += 1;
    }
  }

  const trunks = mergeMeshes('layered-fir-trunks', trunkMeshes, materials.treeTrunk);
  trunks.isPickable = false;
  trunks.freezeWorldMatrix();
  const foliage = mergeMeshes('layered-fir-canopies', foliageMeshes, materials.treeFoliage);
  foliage.isPickable = false;
  foliage.freezeWorldMatrix();

  const moon = MeshBuilder.CreateSphere(
    'outside-moon',
    { diameter: SCENE.moon.discSize, segments: 12 },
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
