import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { CABIN, SCENE, WINDOW_COUNT, WINDOW_LABELS, WORLD } from '../config';
import { windowYaw } from './look';
import type { RenderMaterials } from './materials';
import { createPlank, mergeMeshes } from './meshUtils';
import { createRng } from './rng';

export interface WindowAssemblies {
  roots: TransformNode[];
  boards: Mesh[][];
  glass: Mesh[];
}

const INNER_FACE = WORLD.wallPlane - WORLD.structure.wallThickness / 2;

function addBox(
  scene: Scene,
  meshes: Mesh[],
  name: string,
  size: { width: number; height: number; depth: number },
  x: number,
  y: number,
  z: number,
): void {
  const mesh = CreateBox(name, size, scene);
  mesh.position.set(x, y, z);
  meshes.push(mesh);
}

export function createWindows(scene: Scene, materials: RenderMaterials): WindowAssemblies {
  const roots: TransformNode[] = [];
  const boardsByWindow: Mesh[][] = [];
  const glassByWindow: Mesh[] = [];
  const opening = WORLD.opening;
  const frame = WORLD.windowFrame;
  const trim = CABIN.windowTrim;
  const centerY = (opening.sill + opening.top) / 2;
  const glassZ = INNER_FACE + frame.glassInset;
  const random = createRng(SCENE.wood.seed + 2);

  for (let windowIndex = 0; windowIndex < WINDOW_COUNT; windowIndex += 1) {
    const label = WINDOW_LABELS[windowIndex];
    if (!label) throw new Error(`Unknown window index: ${windowIndex}`);
    const root = new TransformNode(`window-${label}`, scene);
    root.rotation.y = windowYaw(windowIndex);
    roots.push(root);

    // Header and sill wood is baked with the cabin; only the iron plates live here.
    const headerY = opening.top + trim.height / 2;
    const sillY = opening.sill - trim.height / 2;
    const trimFrontZ = INNER_FACE - 0.02 - trim.depth / 2;
    const plates: Mesh[] = [];
    const plateSize = { width: 0.12, height: 0.11, depth: 0.025 };
    const boltSize = { width: 0.04, height: 0.04, depth: 0.03 };
    for (const sign of [-1, 1]) {
      for (const [part, y, frontZ] of [
        ['header', headerY, trimFrontZ],
        ['sill', sillY, trimFrontZ],
      ] as const) {
        const x = sign * trim.plateX;
        addBox(scene, plates, `window-${label}-${part}-plate-${sign}`, plateSize, x, y, frontZ);
        addBox(
          scene,
          plates,
          `window-${label}-${part}-bolt-${sign}`,
          boltSize,
          x,
          y,
          frontZ - 0.02,
        );
      }
    }
    const mergedPlates = mergeMeshes(`window-${label}-plates`, plates, materials.metal);
    mergedPlates.parent = root;
    mergedPlates.freezeWorldMatrix();

    const glass = CreatePlane(
      `window-${label}-glass`,
      { width: opening.halfWidth * 2, height: opening.top - opening.sill },
      scene,
    );
    glass.position.set(0, centerY, glassZ);
    glass.material = materials.glass;
    glass.parent = root;
    glass.isPickable = false;
    glass.freezeWorldMatrix();
    glassByWindow.push(glass);

    const streakMeshes: Mesh[] = [];
    for (const [index, streak] of frame.glassStreaks.entries()) {
      const mesh = CreatePlane(
        `window-${label}-glass-streak-${index}`,
        { width: streak.width, height: streak.height },
        scene,
      );
      mesh.position.set(streak.x, centerY + streak.y, glassZ - frame.glassInset / 4);
      mesh.rotation.z = streak.tilt;
      streakMeshes.push(mesh);
    }
    const streaks = mergeMeshes(
      `window-${label}-glass-streaks`,
      streakMeshes,
      materials.glassStreak,
    );
    streaks.parent = root;
    streaks.isPickable = false;
    streaks.freezeWorldMatrix();

    const windowBoards: Mesh[] = [];
    for (let boardIndex = 0; boardIndex < WORLD.boards.heights.length; boardIndex += 1) {
      const boardHeight = WORLD.boards.heights[boardIndex];
      const boardTilt = WORLD.boards.tilts[boardIndex];
      const boardMaterial = materials.boards[boardIndex];
      if (boardHeight === undefined || boardTilt === undefined || !boardMaterial) {
        throw new Error(`Missing board configuration for index ${boardIndex}`);
      }
      const board = createPlank(
        scene,
        `window-${label}-board-${boardIndex}`,
        {
          length: WORLD.boards.size.width,
          height: WORLD.boards.size.height,
          depth: WORLD.boards.size.depth,
          x: 0,
          y: boardHeight,
          z: WORLD.boards.z,
          roll: boardTilt,
        },
        random,
      );
      board.material = boardMaterial;
      board.parent = root;
      board.isPickable = false;

      const nailParts: Mesh[] = [];
      for (const sign of [-1, 1]) {
        const nail = CreateCylinder(
          `window-${label}-board-${boardIndex}-nail-${sign}`,
          { diameter: WORLD.boards.size.height * 0.4, height: 0.025, tessellation: 8 },
          scene,
        );
        nail.position.set(
          sign * (WORLD.boards.size.width / 2 - frame.width),
          0,
          -WORLD.boards.size.depth / 2 - 0.012,
        );
        nail.rotation.x = Math.PI / 2;
        nailParts.push(nail);
      }
      const nails = mergeMeshes(
        `window-${label}-board-${boardIndex}-nails`,
        nailParts,
        materials.metal,
      );
      nails.parent = board;
      nails.isPickable = false;

      board.freezeWorldMatrix();
      nails.freezeWorldMatrix();
      windowBoards.push(board);
    }
    boardsByWindow.push(windowBoards);

    const sign = CreatePlane(
      `window-${label}-sign`,
      { width: CABIN.sign.width, height: CABIN.sign.height },
      scene,
    );
    sign.position.set(0, CABIN.sign.y, CABIN.sign.z);
    sign.material = materials.signs[label];
    sign.parent = root;
    sign.freezeWorldMatrix();

    root.computeWorldMatrix(true);
  }

  return { roots, boards: boardsByWindow, glass: glassByWindow };
}

export function setBoards(
  windowIndex: number,
  count: number,
  boardsByWindow: Mesh[][],
  updateFloorPatch: (windowIndex: number, count: number) => void,
): void {
  const boards = boardsByWindow[windowIndex];
  if (!Number.isInteger(windowIndex) || !boards) {
    throw new RangeError(`Unknown window index: ${windowIndex}`);
  }

  const visibleCount = Number.isFinite(count)
    ? Math.max(0, Math.min(boards.length, Math.trunc(count)))
    : 0;
  boards.forEach((board, index) => board.setEnabled(index < visibleCount));
  updateFloorPatch(windowIndex, visibleCount);
}
