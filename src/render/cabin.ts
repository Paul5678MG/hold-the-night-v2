import { MeshBuilder, Scene } from '@babylonjs/core';
import { WINDOW_COUNT, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';

function addWallBox(
  scene: Scene,
  meshes: ReturnType<typeof MeshBuilder.CreateBox>[],
  name: string,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  side: number,
): ReturnType<typeof MeshBuilder.CreateBox> {
  const yaw = (side * Math.PI) / 2;
  const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
  mesh.position.set(
    x * Math.cos(yaw) + WORLD.wallPlane * Math.sin(yaw),
    y,
    -x * Math.sin(yaw) + WORLD.wallPlane * Math.cos(yaw),
  );
  mesh.rotation.y = yaw;
  meshes.push(mesh);
  return mesh;
}

function addBox(
  scene: Scene,
  meshes: ReturnType<typeof MeshBuilder.CreateBox>[],
  name: string,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): void {
  const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
  mesh.position.set(x, y, z);
  meshes.push(mesh);
}

export function createCabin(scene: Scene, materials: RenderMaterials): void {
  const wallPlanks: ReturnType<typeof MeshBuilder.CreateBox>[] = [];
  const plankHeight = WORLD.ceilingHeight / WORLD.structure.plankRows;
  const halfWall = WORLD.cabinSize / 2;
  const opening = WORLD.opening;
  const sideLength = halfWall - opening.halfWidth;

  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (let row = 0; row < WORLD.structure.plankRows; row += 1) {
      const bottom = row * plankHeight;
      const centerY = bottom + plankHeight / 2;
      const overlapsOpening = bottom < opening.top && bottom + plankHeight > opening.sill;
      if (overlapsOpening) {
        for (const sign of [-1, 1]) {
          addWallBox(
            scene,
            wallPlanks,
            `wall-plank-${side}-${row}-${sign}`,
            sideLength,
            plankHeight - WORLD.structure.plankGap,
            WORLD.structure.wallThickness,
            sign * (halfWall + opening.halfWidth) * 0.5,
            centerY,
            side,
          );
        }
      } else {
        addWallBox(
          scene,
          wallPlanks,
          `wall-plank-${side}-${row}`,
          WORLD.cabinSize,
          plankHeight - WORLD.structure.plankGap,
          WORLD.structure.wallThickness,
          0,
          centerY,
          side,
        );
      }
    }
  }

  const walls = mergeMeshes('cabin-wall-planks', wallPlanks, materials.wood);
  walls.freezeWorldMatrix();

  const floorPlanks: ReturnType<typeof MeshBuilder.CreateBox>[] = [];
  const plankDepth = WORLD.cabinSize / WORLD.structure.floorPlankCount;
  for (let index = 0; index < WORLD.structure.floorPlankCount; index += 1) {
    const z = -halfWall + plankDepth * (index + 0.5);
    addBox(
      scene,
      floorPlanks,
      `floor-plank-${index}`,
      WORLD.cabinSize,
      WORLD.structure.floorThickness,
      plankDepth - WORLD.structure.plankGap,
      0,
      -WORLD.structure.floorThickness / 2,
      z,
    );
  }
  const floor = mergeMeshes('cabin-floor-planks', floorPlanks, materials.darkWood);
  floor.freezeWorldMatrix();

  const ceilingPlanks: ReturnType<typeof MeshBuilder.CreateBox>[] = [];
  for (let index = 0; index < WORLD.structure.floorPlankCount; index += 1) {
    const z = -halfWall + plankDepth * (index + 0.5);
    addBox(
      scene,
      ceilingPlanks,
      `ceiling-plank-${index}`,
      WORLD.cabinSize,
      WORLD.structure.ceilingThickness,
      plankDepth - WORLD.structure.plankGap,
      0,
      WORLD.ceilingHeight + WORLD.structure.ceilingThickness / 2,
      z,
    );
  }
  const ceiling = mergeMeshes('cabin-ceiling-planks', ceilingPlanks, materials.wood);
  ceiling.freezeWorldMatrix();

  const trimMeshes: ReturnType<typeof MeshBuilder.CreateBox>[] = [];
  const postInset = WORLD.structure.postSize / 2;
  for (const xSign of [-1, 1]) {
    for (const zSign of [-1, 1]) {
      addBox(
        scene,
        trimMeshes,
        `cabin-corner-post-${xSign}-${zSign}`,
        WORLD.structure.postSize,
        WORLD.ceilingHeight,
        WORLD.structure.postSize,
        xSign * (halfWall - postInset),
        WORLD.ceilingHeight / 2,
        zSign * (halfWall - postInset),
      );
    }
  }

  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    addWallBox(
      scene,
      trimMeshes,
      `top-wall-beam-${side}`,
      WORLD.cabinSize,
      WORLD.structure.beamHeight,
      WORLD.structure.beamHeight,
      0,
      WORLD.ceilingHeight - WORLD.structure.beamHeight / 2,
      side,
    );
    addWallBox(
      scene,
      trimMeshes,
      `bottom-wall-beam-${side}`,
      WORLD.cabinSize,
      WORLD.structure.beamHeight,
      WORLD.structure.beamHeight,
      0,
      WORLD.structure.beamHeight / 2,
      side,
    );

    const braceSize = WORLD.structure.beamHeight * 5;
    for (const sign of [-1, 1]) {
      const brace = addWallBox(
        scene,
        trimMeshes,
        `wall-brace-${side}-${sign}`,
        WORLD.structure.beamHeight * 0.55,
        braceSize,
        WORLD.structure.beamHeight * 0.55,
        sign * (halfWall - WORLD.structure.beamHeight * 3),
        WORLD.ceilingHeight - braceSize / 2,
        side,
      );
      brace.rotation.z = sign * (Math.PI / 4);
    }
  }

  const trim = mergeMeshes('cabin-posts-beams-and-braces', trimMeshes, materials.trim);
  trim.freezeWorldMatrix();
}
