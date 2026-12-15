import { Mesh, MeshBuilder, Scene, TransformNode } from '@babylonjs/core';
import { WINDOW_COUNT, WINDOW_LABELS, WORLD } from '../config';
import { windowYaw } from './look';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';

export interface WindowAssemblies {
  roots: TransformNode[];
  boards: Mesh[][];
  glass: Mesh[];
}

function addFrameBox(
  scene: Scene,
  meshes: Mesh[],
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

export function createWindows(scene: Scene, materials: RenderMaterials): WindowAssemblies {
  const roots: TransformNode[] = [];
  const boardsByWindow: Mesh[][] = [];
  const glassByWindow: Mesh[] = [];
  const opening = WORLD.opening;
  const frame = WORLD.windowFrame;
  const centerY = (opening.sill + opening.top) / 2;
  const frameZ = WORLD.wallPlane - WORLD.structure.wallThickness / 2 - frame.depth / 2;
  const glassZ = WORLD.wallPlane - WORLD.structure.wallThickness / 2 - frame.glassInset;

  for (let windowIndex = 0; windowIndex < WINDOW_COUNT; windowIndex += 1) {
    const label = WINDOW_LABELS[windowIndex];
    if (!label) throw new Error(`Unknown window index: ${windowIndex}`);
    const root = new TransformNode(`window-${label}`, scene);
    root.rotation.y = windowYaw(windowIndex);
    roots.push(root);

    const frameMeshes: Mesh[] = [];
    const frameSpan = opening.halfWidth * 2 + frame.overhang * 2;
    const frameHeight = opening.top - opening.sill + frame.width;
    const postX = opening.halfWidth + frame.width / 2;
    addFrameBox(
      scene,
      frameMeshes,
      `window-${label}-left-post`,
      frame.width,
      frameHeight,
      frame.depth,
      -postX,
      centerY,
      frameZ,
    );
    addFrameBox(
      scene,
      frameMeshes,
      `window-${label}-right-post`,
      frame.width,
      frameHeight,
      frame.depth,
      postX,
      centerY,
      frameZ,
    );
    addFrameBox(
      scene,
      frameMeshes,
      `window-${label}-header`,
      frameSpan,
      frame.width,
      frame.depth,
      0,
      opening.top + frame.width / 2,
      frameZ,
    );
    addFrameBox(
      scene,
      frameMeshes,
      `window-${label}-sill`,
      frameSpan,
      frame.width,
      frame.depth * 1.35,
      0,
      opening.sill - frame.width / 2,
      frameZ,
    );
    const mergedFrame = mergeMeshes(`window-${label}-frame`, frameMeshes, materials.trim);
    mergedFrame.parent = root;
    mergedFrame.freezeWorldMatrix();

    const glass = MeshBuilder.CreatePlane(
      `window-${label}-glass`,
      { width: opening.halfWidth * 2, height: opening.top - opening.sill },
      scene,
    );
    glass.position.set(0, centerY, glassZ);
    glass.material = materials.glass;
    glass.parent = root;
    glass.freezeWorldMatrix();
    glassByWindow.push(glass);

    const streakMeshes: Mesh[] = [];
    for (const [index, streak] of WORLD.windowFrame.glassStreaks.entries()) {
      const mesh = MeshBuilder.CreatePlane(
        `window-${label}-glass-streak-${index}`,
        { width: streak.width, height: streak.height },
        scene,
      );
      mesh.position.set(streak.x, centerY + streak.y, glassZ - frame.glassInset / 4);
      mesh.rotation.z = streak.tilt;
      mesh.material = materials.glassStreak;
      streakMeshes.push(mesh);
    }
    const streaks = mergeMeshes(
      `window-${label}-glass-streaks`,
      streakMeshes,
      materials.glassStreak,
    );
    streaks.parent = root;
    streaks.freezeWorldMatrix();

    const windowBoards: Mesh[] = [];
    for (let boardIndex = 0; boardIndex < WORLD.boards.heights.length; boardIndex += 1) {
      const boardHeight = WORLD.boards.heights[boardIndex];
      const boardTilt = WORLD.boards.tilts[boardIndex];
      const boardMaterial = materials.boards[boardIndex];
      if (boardHeight === undefined || boardTilt === undefined || !boardMaterial) {
        throw new Error(`Missing board configuration for index ${boardIndex}`);
      }
      const board = MeshBuilder.CreateBox(
        `window-${label}-board-${boardIndex}`,
        WORLD.boards.size,
        scene,
      );
      board.position.set(0, boardHeight, WORLD.boards.z);
      board.rotation.z = boardTilt;
      board.material = boardMaterial;
      board.parent = root;

      for (const sign of [-1, 1]) {
        const nail = MeshBuilder.CreateCylinder(
          `window-${label}-board-${boardIndex}-nail-${sign}`,
          { diameter: WORLD.boards.size.height * 0.45, height: 0.025, tessellation: 8 },
          scene,
        );
        nail.position.set(
          sign * (WORLD.boards.size.width / 2 - WORLD.windowFrame.width),
          0,
          -WORLD.boards.size.depth / 2 - 0.012,
        );
        nail.rotation.x = Math.PI / 2;
        nail.material = materials.nails;
        nail.parent = board;
      }

      board.freezeWorldMatrix();
      windowBoards.push(board);
    }
    boardsByWindow.push(windowBoards);

    const sign = MeshBuilder.CreatePlane(`window-${label}-sign`, { size: frame.signSize }, scene);
    sign.position.set(0, opening.top + frame.signSize / 2 + frame.overhang, glassZ - 0.01);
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
