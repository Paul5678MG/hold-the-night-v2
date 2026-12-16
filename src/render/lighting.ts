import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { SCENE, WINDOW_COUNT, WINDOW_LABELS, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { moonPatchQuads } from './moonPatch';
import type { FloorQuad } from './moonPatch';

export interface LightingSystem {
  updateMoonPatch(windowIndex: number, count: number): void;
}

const INNER_FACE = WORLD.wallPlane - WORLD.structure.wallThickness / 2;
const MAX_QUADS = WORLD.boards.heights.length + 1;

function edgeCoordinate(strength: number, edge: number): number {
  const target = Math.max(0, Math.min(1, strength));
  let low = 0;
  let high = edge;
  for (let iteration = 0; iteration < 16; iteration += 1) {
    const midpoint = (low + high) / 2;
    const t = midpoint / edge;
    const value = t * t * (3 - 2 * t);
    if (value < target) low = midpoint;
    else high = midpoint;
  }
  return (low + high) / 2;
}

function patchQuads(count: number): FloorQuad[] {
  return moonPatchQuads(
    SCENE.moon.patchDirection,
    WORLD.opening,
    WORLD.boards,
    count,
    WORLD.wallPlane + SCENE.moon.patchShift,
  );
}

function patchVertexData(quads: FloorQuad[]): {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
} {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const fallback = quads[0]?.vertices[0] ?? { x: 0, y: 0, z: 0 };

  for (let quadIndex = 0; quadIndex < MAX_QUADS; quadIndex += 1) {
    const quad = quads[quadIndex];
    const vertices = quad?.vertices ?? [fallback, fallback, fallback, fallback];
    const vertexOffset = quadIndex * 4;
    for (const point of vertices) positions.push(point.x, point.y, point.z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(
      vertexOffset,
      vertexOffset + 1,
      vertexOffset + 2,
      vertexOffset,
      vertexOffset + 2,
      vertexOffset + 3,
    );
  }

  const fogStart = MAX_QUADS * 4;
  const fogWidth = SCENE.groundFog.width / SCENE.moon.patchWidthScale;
  const fogHeight = SCENE.groundFog.height;
  const fogCenterU = edgeCoordinate(
    SCENE.groundFog.alpha / SCENE.moon.patchAlpha,
    SCENE.moon.patchFade.horizontal,
  );
  const fogU = [0, fogCenterU, 0];
  const fogV = [0, 0.5, 1];
  const fogZ = WORLD.wallPlane + SCENE.groundFog.offset;
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      const x = ((column - 1) * fogWidth) / 2;
      const y = SCENE.groundFog.centerY + ((row - 1) * fogHeight) / 2;
      positions.push(x, y, fogZ);
      uvs.push(fogU[column] ?? 0, fogV[row] ?? 0);
    }
  }
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const vertex = fogStart + row * 3 + column;
      indices.push(vertex, vertex + 1, vertex + 4, vertex, vertex + 4, vertex + 3);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, normals, uvs, indices };
}

function createMoonPatch(
  scene: Scene,
  materials: RenderMaterials,
  root: TransformNode,
  label: string,
): Mesh {
  const data = patchVertexData(patchQuads(WORLD.boards.heights.length));
  const mesh = new Mesh(`moonlight-patch-${label}`, scene);
  const vertexData = new VertexData();
  vertexData.positions = data.positions;
  vertexData.normals = data.normals;
  vertexData.uvs = data.uvs;
  vertexData.indices = data.indices;
  vertexData.applyToMesh(mesh, true);
  mesh.material = materials.moonPatch;
  mesh.parent = root;
  mesh.position.y = SCENE.moon.patchFloorOffset;
  mesh.scaling.x = SCENE.moon.patchWidthScale;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  return mesh;
}

export function updateMoonPatchMesh(mesh: Mesh, count: number): void {
  const data = patchVertexData(patchQuads(count));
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
  fill.diffuse = Color3.FromHexString(SCENE.fill.diffuse);
  fill.groundColor = Color3.FromHexString(SCENE.fill.ground);
  fill.specular = Color3.Black();

  const direction = SCENE.moon.direction;
  const moon = new DirectionalLight(
    'moon-directional-light',
    new Vector3(direction.x, direction.y, direction.z),
    scene,
  );
  moon.diffuse = Color3.FromHexString(SCENE.moon.color);
  moon.specular = Color3.Black();
  moon.intensity = SCENE.moon.intensity;

  const lanternLocal = new Vector3(
    WORLD.lantern.x,
    WORLD.lantern.y,
    INNER_FACE - SCENE.lantern.lightOffset,
  );
  for (let windowIndex = 0; windowIndex < WINDOW_COUNT; windowIndex += 1) {
    const root = windowRoots[windowIndex];
    if (!root) throw new RangeError(`Unknown window index: ${windowIndex}`);
    const worldPosition = Vector3.TransformCoordinates(lanternLocal, root.computeWorldMatrix(true));
    const lantern = new PointLight(`lantern-light-${windowIndex}`, worldPosition, scene);
    lantern.diffuse = Color3.FromHexString(SCENE.lantern.color);
    lantern.specular = Color3.FromHexString('#5a3a18');
    lantern.intensity = SCENE.lantern.intensity;
    lantern.range = SCENE.lantern.range;
  }

  const patches = windowRoots.map((root, index) => {
    const label = WINDOW_LABELS[index];
    if (!label) throw new RangeError(`Unknown window index: ${index}`);
    return createMoonPatch(scene, materials, root, label);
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
