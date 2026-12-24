import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { CABIN, SCENE, WINDOW_COUNT, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';
import { createRng } from './rng';
import { hexToRgb } from './woodLight';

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
    // Alternate drooping tips and recessed branches on each tier, including the cap.
    const data = VertexData.ExtractFromMesh(cone);
    const { positions, indices, normals } = data;
    if (positions && indices && normals) {
      for (let i = 0; i < positions.length; i += 3) {
        if ((positions[i + 1] ?? 0) >= 0) continue;
        const dx = positions[i] ?? 0;
        const dz = positions[i + 2] ?? 0;
        const spoke = Math.round((Math.atan2(dz, dx) * forest.canopyTessellation) / (2 * Math.PI));
        if (spoke % 2) {
          positions[i] = dx * forest.branchInset;
          positions[i + 2] = dz * forest.branchInset;
        } else if (dx || dz) {
          positions[i + 1] = -coneHeight * (0.5 + forest.branchDrop);
        }
      }
      VertexData.ComputeNormals(positions, indices, normals);
      data.applyToMesh(cone);
    }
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

/** Sky colour at an elevation in radians, interpolated between the configured stops. */
export function skyColorAt(elevation: number): [number, number, number] {
  const stops = CABIN.sky.stops;
  const first = stops[0];
  if (!first) throw new RangeError('The sky needs colour stops');
  let previous: (typeof stops)[number] = first;
  for (const stop of stops) {
    if (elevation <= stop.elevation) {
      const span = stop.elevation - previous.elevation;
      const t = span <= 0 ? 1 : (elevation - previous.elevation) / span;
      const a = hexToRgb(previous.color);
      const b = hexToRgb(stop.color);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    previous = stop;
  }
  const [r, g, b] = hexToRgb(previous.color);
  return [r, g, b];
}

function createSkyDome(scene: Scene): Mesh {
  const sky = CABIN.sky;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rings = sky.stops.map((stop) => stop.elevation);
  const columns = sky.segments;
  for (const elevation of rings) {
    const color = skyColorAt(elevation);
    for (let column = 0; column <= columns; column += 1) {
      const azimuth = (column / columns) * Math.PI * 2;
      const flat = Math.cos(elevation) * sky.radius;
      positions.push(
        Math.sin(azimuth) * flat,
        Math.sin(elevation) * sky.radius,
        Math.cos(azimuth) * flat,
      );
      colors.push(color[0], color[1], color[2], 1);
    }
  }
  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = ring * (columns + 1) + column;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  data.normals = normals;
  const dome = new Mesh('outside-night-sky', scene);
  data.applyToMesh(dome, false);
  return dome;
}

export function createOutside(scene: Scene, materials: RenderMaterials): void {
  scene.clearColor = Color4.FromHexString(`${SCENE.palette.sky}ff`);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = Color3.FromHexString(SCENE.fog.color);
  scene.fogStart = SCENE.fog.start;
  scene.fogEnd = SCENE.fog.end;

  const forest = SCENE.forest;
  const skyMaterial = new StandardMaterial('outside-night-sky-material', scene);
  skyMaterial.diffuseColor = Color3.White();
  skyMaterial.emissiveColor = Color3.White();
  skyMaterial.specularColor = Color3.Black();
  skyMaterial.disableLighting = true;
  skyMaterial.backFaceCulling = false;
  skyMaterial.disableDepthWrite = true;
  skyMaterial.fogEnabled = false;
  // Not frozen: an infinite-distance mesh follows the walking camera every frame.
  const sky = createSkyDome(scene);
  sky.material = skyMaterial;
  sky.isPickable = false;
  sky.infiniteDistance = true;
  sky.applyFog = false;

  const groundSize = CABIN.sky.groundRadius * 2;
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

  const distant = forest.distant;
  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (let index = 0; index < distant.perWindow; index += 1) {
      const step = (index + 0.5 + (random() - 0.5) * 0.6) / distant.perWindow;
      const angle = side * QUARTER + (step * 2 - 1) * distant.halfAngle;
      const radius = distant.radius + (random() - 0.5) * 2 * distant.radiusJitter;
      const height = distant.minHeight + random() * (distant.maxHeight - distant.minHeight);
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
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

  const moonSpec = CABIN.sky.moon;
  const halo = CreatePlane('outside-moon-halo', { size: moonSpec.haloRadius * 2 }, scene);
  halo.position.set(moonSpec.x, moonSpec.y, moonSpec.z + 0.05);
  halo.material = materials.moonHalo;
  halo.isPickable = false;
  halo.freezeWorldMatrix();

  const moon = CreateDisc('outside-moon', { radius: moonSpec.radius, tessellation: 24 }, scene);
  moon.position.set(moonSpec.x, moonSpec.y, moonSpec.z);
  moon.material = materials.moonDisc;
  moon.isPickable = false;
  moon.freezeWorldMatrix();
}
