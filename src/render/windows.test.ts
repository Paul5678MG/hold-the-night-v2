import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it, vi } from 'vitest';
import { updateMoonPatchMesh } from './lighting';
import { setBoards } from './windows';

describe('setBoards', () => {
  it('toggles existing board meshes, updates the floor patch, and allocates no resources', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const boards = [
      new Mesh('board-0', scene),
      new Mesh('board-1', scene),
      new Mesh('board-2', scene),
    ];
    const patch = new Mesh('moon-patch', scene);
    const patchVertexData = new VertexData();
    patchVertexData.positions = new Array<number>(48).fill(0);
    patchVertexData.normals = new Array<number>(48).fill(0);
    patchVertexData.indices = Array.from({ length: 4 }, (_, quadIndex) => {
      const offset = quadIndex * 4;
      return [offset, offset + 1, offset + 2, offset, offset + 2, offset + 3];
    }).flat();
    patchVertexData.applyToMesh(patch, true);
    const windows = [[], boards];
    const updatePatch = vi.fn((windowIndex: number, count: number) => {
      expect(windowIndex).toBe(1);
      updateMoonPatchMesh(patch, count);
    });
    const originalPatchVertices = Array.from(
      patch.getVerticesData(VertexBuffer.PositionKind) ?? [],
    );
    const meshCount = scene.meshes.length;
    const materialCount = scene.materials.length;

    setBoards(1, 1, windows, updatePatch);

    expect(boards.map((board) => board.isEnabled())).toEqual([true, false, false]);
    expect(updatePatch).toHaveBeenCalledOnce();
    expect(updatePatch).toHaveBeenCalledWith(1, 1);
    expect(Array.from(patch.getVerticesData(VertexBuffer.PositionKind) ?? [])).not.toEqual(
      originalPatchVertices,
    );
    expect(scene.meshes).toHaveLength(meshCount);
    expect(scene.materials).toHaveLength(materialCount);

    scene.dispose();
    engine.dispose();
  });

  it('clamps counts and rejects unknown windows', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const boards = [new Mesh('board-0', scene), new Mesh('board-1', scene)];
    const windows = [boards];
    const updatePatch = vi.fn();

    setBoards(0, 4, windows, updatePatch);
    expect(boards.map((board) => board.isEnabled())).toEqual([true, true]);
    expect(updatePatch).toHaveBeenLastCalledWith(0, 2);

    expect(() => setBoards(1, 1, windows, updatePatch)).toThrow(RangeError);

    scene.dispose();
    engine.dispose();
  });
});
