import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  PointLight,
  Scene,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import { SCENE, WINDOW_COUNT, WINDOW_LABELS, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { moonPatchQuads } from './moonPatch';
import type { Direction3, FloorQuad } from './moonPatch';

export interface LightingSystem {
  updateMoonPatch(windowIndex: number, count: number): void;
}

function patchVertexData(
  quads: FloorQuad[],
  maxQuads: number,
): {
  positions: number[];
  normals: number[];
  indices: number[];
} {
  const positions: number[] = [];
  const indices: number[] = [];
  const fallback = quads[0]?.vertices[0] ?? { x: 0, y: 0, z: 0 };

  for (let quadIndex = 0; quadIndex < maxQuads; quadIndex += 1) {
    const quad = quads[quadIndex];
    const vertices = quad?.vertices ?? [fallback, fallback, fallback, fallback];
    const vertexOffset = quadIndex * 4;
    for (const point of vertices) positions.push(point.x, point.y, point.z);
    indices.push(
      vertexOffset,
      vertexOffset + 1,
      vertexOffset + 2,
      vertexOffset,
      vertexOffset + 2,
      vertexOffset + 3,
    );
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, normals, indices };
}

function createMoonPatch(
  scene: Scene,
  materials: RenderMaterials,
  root: TransformNode,
  label: string,
): Mesh {
  const maxQuads = WORLD.boards.heights.length + 1;
  const quads = moonPatchQuads(
    SCENE.moon.direction,
    WORLD.opening,
    WORLD.boards,
    WORLD.boards.heights.length,
    WORLD.wallPlane,
  );
  const data = patchVertexData(quads, maxQuads);
  const mesh = new Mesh(`moonlight-patch-${label}`, scene);
  const vertexData = new VertexData();
  vertexData.positions = data.positions;
  vertexData.normals = data.normals;
  vertexData.indices = data.indices;
  vertexData.applyToMesh(mesh, true);
  mesh.material = materials.moonPatch;
  mesh.parent = root;
  mesh.position.y = SCENE.moon.patchFloorOffset;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

export function updateMoonPatchMesh(mesh: Mesh, count: number): void {
  const data = patchVertexData(
    moonPatchQuads(SCENE.moon.direction, WORLD.opening, WORLD.boards, count, WORLD.wallPlane),
    WORLD.boards.heights.length + 1,
  );
  mesh.updateVerticesData(VertexBuffer.PositionKind, data.positions, true);
  mesh.updateVerticesData(VertexBuffer.NormalKind, data.normals, true);
}

export function createLighting(
  scene: Scene,
  materials: RenderMaterials,
  windowRoots: TransformNode[],
): LightingSystem {
  const fill = new HemisphericLight('cabin-fill-light', new Vector3(0, 1, 0), scene);
  fill.intensity = SCENE.fill.intensity;
  fill.diffuse = Color3.FromHexString('#a6b3bd');
  fill.groundColor = Color3.FromHexString('#29343c');

  const moonDirection: Direction3 = SCENE.moon.direction;
  const moon = new DirectionalLight(
    'moon-directional-light',
    new Vector3(moonDirection.x, moonDirection.y, moonDirection.z),
    scene,
  );
  moon.diffuse = Color3.FromHexString(SCENE.moon.color);
  moon.intensity = SCENE.moon.intensity;

  const lanternZ =
    WORLD.wallPlane - WORLD.structure.wallThickness / 2 - WORLD.props.lanternDepth / 2;
  for (let windowIndex = 0; windowIndex < WINDOW_COUNT; windowIndex += 1) {
    const root = windowRoots[windowIndex];
    if (!root) throw new RangeError(`Unknown window index: ${windowIndex}`);
    const worldPosition = Vector3.TransformCoordinates(
      new Vector3(WORLD.lantern.x, WORLD.lantern.y, lanternZ),
      root.computeWorldMatrix(true),
    );
    const lantern = new PointLight(`lantern-light-${windowIndex}`, worldPosition, scene);
    lantern.diffuse = Color3.FromHexString(SCENE.lantern.color);
    lantern.intensity = SCENE.lantern.intensity;
    lantern.range = SCENE.lantern.range;
  }

  const patches = windowRoots.map((root, index) => {
    const label = WINDOW_LABELS[index];
    if (!label) throw new RangeError(`Unknown window index: ${index}`);
    const patch = createMoonPatch(scene, materials, root, label);
    patch.position.y = SCENE.moon.patchFloorOffset;
    return patch;
  });

  return {
    updateMoonPatch: (windowIndex, count) => {
      const patch = patches[windowIndex];
      if (!Number.isInteger(windowIndex) || !patch) {
        throw new RangeError(`Unknown window index: ${windowIndex}`);
      }
      updateMoonPatchMesh(patch, count);
    },
  };
}
