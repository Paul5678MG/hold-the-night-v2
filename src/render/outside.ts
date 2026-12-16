import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { SCENE, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';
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
  foliageMeshes: Mesh[][],
  treeIndex: number,
  x: number,
  z: number,
  height: number,
): void {
  const forest = SCENE.forest;
  const trunkHeight = Math.min(forest.trunkHeight, height * forest.trunkHeightScale);
  const trunk = CreateCylinder(
    `forest-trunk-${treeIndex}`,
    {
      height: trunkHeight,
      diameterTop: forest.trunkDiameterTop,
      diameterBottom: forest.trunkDiameterBottom,
      tessellation: forest.trunkTessellation,
    },
    scene,
  );
  trunk.position.set(x, trunkHeight / 2, z);
  trunkMeshes.push(trunk);

  const tiers = forest.canopyTiers;
  const tierHeight = (height * forest.canopyHeightScale) / tiers;
  for (let tier = 0; tier < tiers; tier += 1) {
    const coneHeight = height * (forest.canopyTierHeightScale - tier * forest.canopyTierHeightStep);
    const cone = CreateCylinder(
      `forest-foliage-${treeIndex}-${tier}`,
      {
        height: coneHeight,
        diameterTop: height * forest.canopyTopDiameterScale,
        diameterBottom:
          height * (forest.canopyBaseDiameterScale - tier * forest.canopyTierDiameterStep),
        tessellation: forest.canopyTessellation,
      },
      scene,
    );
    cone.position.set(
      x,
      height * forest.canopyBaseYOffsetScale + tierHeight * tier + coneHeight / 2,
      z,
    );
    cone.rotation.y = treeIndex * forest.canopyTreeTwist + tier * forest.canopyTierTwist;
    const layerMeshes = foliageMeshes[tier];
    if (!layerMeshes) throw new RangeError(`Unknown fir canopy tier: ${tier}`);
    layerMeshes.push(cone);
  }
}

export function createOutside(scene: Scene, materials: RenderMaterials): void {
  scene.clearColor = Color4.FromHexString(`${SCENE.palette.sky}ff`);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = Color3.FromHexString(SCENE.fog.color);
  scene.fogStart = SCENE.fog.start;
  scene.fogEnd = SCENE.fog.end;

  const forest = SCENE.forest;
  const skyMaterial = new StandardMaterial('outside-night-sky-material', scene);
  skyMaterial.diffuseColor = Color3.FromHexString(SCENE.palette.nightSky);
  skyMaterial.emissiveColor = Color3.FromHexString(SCENE.palette.nightSky);
  skyMaterial.specularColor = Color3.Black();
  skyMaterial.disableLighting = true;
  skyMaterial.backFaceCulling = false;
  skyMaterial.disableDepthWrite = true;
  skyMaterial.fogEnabled = false;
  const sky = CreateBox('outside-night-sky', { size: forest.skySize }, scene);
  sky.position.y = forest.skyHeight;
  sky.material = skyMaterial;
  sky.isPickable = false;
  sky.infiniteDistance = true;
  sky.applyFog = false;
  sky.freezeWorldMatrix();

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
  const foliageMeshes: Mesh[][] = Array.from({ length: forest.canopyTiers }, (): Mesh[] => []);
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
  for (const [layer, meshes] of foliageMeshes.entries()) {
    const material = materials.treeFoliageLayers[layer];
    if (!material) throw new RangeError(`Unknown fir canopy material: ${layer}`);
    const foliage = mergeMeshes(`layered-fir-canopy-${layer}`, meshes, material);
    foliage.isPickable = false;
    foliage.freezeWorldMatrix();
  }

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
