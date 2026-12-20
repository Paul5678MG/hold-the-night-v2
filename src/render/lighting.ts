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
    // Bleed the fading edges into the board shadows instead of hard black gaps.
    for (const [i, point] of vertices.entries()) {
      const offset = quad ? (i < 2 ? 1 : -1) * SCENE.moon.patchSoftness : 0;
      positions.push(point.x, point.y, point.z + offset);
    }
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
  const fillDirection = SCENE.fill.direction;
  const fill = new HemisphericLight(
    'cabin-fill-light',
    new Vector3(fillDirection.x, fillDirection.y, fillDirection.z),
    scene,
  );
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
    lantern.specular = Color3.Black();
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
