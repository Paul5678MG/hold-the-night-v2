import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { CABIN } from '../config';
import { wallToWorld } from './meshUtils';
import { faceShade, hexToRgb, woodLight } from './woodLight';
import type { Point3 } from './woodLight';

/** One box of wood in wall-local metres; `size.x` runs along the grain. */
export interface WoodPiece {
  size: Point3;
  at: Point3;
  side?: number;
  rotation?: { x?: number; y?: number; z?: number };
  color: string;
  /** Extra darkening from the wall-local vertex position. */
  shade?: (local: Point3) => number;
  strip?: number;
  grainOffset?: number;
}

export interface WoodBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

export function createWoodBuffers(): WoodBuffers {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

/** Babylon rotation order: roll (z), then pitch (x), then yaw (y). */
function rotate(point: Point3, rotation: WoodPiece['rotation']): Point3 {
  let { x, y, z } = point;
  const roll = rotation?.z ?? 0;
  const pitch = rotation?.x ?? 0;
  const yaw = rotation?.y ?? 0;
  if (roll !== 0) {
    const [c, s] = [Math.cos(roll), Math.sin(roll)];
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  if (pitch !== 0) {
    const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (yaw !== 0) {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  return { x, y, z };
}

function component(point: Point3, axis: number): number {
  return axis === 0 ? point.x : axis === 1 ? point.y : point.z;
}

function axisPoint(axis: number, value: number): Point3 {
  return { x: axis === 0 ? value : 0, y: axis === 1 ? value : 0, z: axis === 2 ? value : 0 };
}

function add(a: Point3, b: Point3): Point3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

/**
 * Appends a box split into segments of at most `segment` metres along its length, with the
 * cabin light baked into the vertex colours.
 */
export function appendWoodPiece(buffers: WoodBuffers, piece: WoodPiece, segment: number): void {
  const side = piece.side ?? 0;
  const color = hexToRgb(piece.color);
  const size = piece.size;
  const half = { x: size.x / 2, y: size.y / 2, z: size.z / 2 };
  const count = Math.max(1, Math.ceil(size.x / segment - 1e-9));
  const strips = CABIN.grain.strips;
  const strip = (((piece.strip ?? 0) % strips) + strips) % strips;
  const vLow = strip / strips + 0.01;
  const vHigh = (strip + 1) / strips - 0.01;
  const grainOffset = piece.grainOffset ?? 0;

  for (let index = 0; index < count; index += 1) {
    const left = -half.x + (size.x * index) / count;
    const right = -half.x + (size.x * (index + 1)) / count;
    const centre = (left + right) / 2;
    const extent = [(right - left) / 2, half.y, half.z];

    for (let axis = 0; axis < 3; axis += 1) {
      for (const sign of [-1, 1]) {
        if (axis === 0 && ((sign < 0 && index > 0) || (sign > 0 && index < count - 1))) continue;
        const first = (axis + 1) % 3;
        const second = (axis + 2) % 3;
        const normal = rotate(axisPoint(axis, sign), piece.rotation);
        const worldNormal = wallToWorld(normal.x, normal.z, side);
        const faceFactor = faceShade(normal);
        const base = buffers.positions.length / 3;

        for (const [a, b] of CORNERS) {
          const local = add(
            add(axisPoint(0, centre), axisPoint(axis, sign * (extent[axis] ?? 0))),
            add(
              axisPoint(first, a * (extent[first] ?? 0)),
              axisPoint(second, b * sign * (extent[second] ?? 0)),
            ),
          );
          const wallLocal = add(rotate(local, piece.rotation), piece.at);
          const world = wallToWorld(wallLocal.x, wallLocal.z, side);
          const point = { x: world.x, y: wallLocal.y, z: world.z };
          buffers.positions.push(point.x, point.y, point.z);
          buffers.normals.push(worldNormal.x, normal.y, worldNormal.z);

          const uAxis = axis === 0 ? 2 : 0;
          const vAxis = axis === 1 ? 2 : 1;
          const uMetres = component(local, uAxis) + component(half, uAxis);
          const vHalf = component(half, vAxis);
          const vRatio = (component(local, vAxis) + vHalf) / (2 * vHalf);
          buffers.uvs.push(
            grainOffset + uMetres / CABIN.grain.textureMeters,
            vLow + (vHigh - vLow) * vRatio,
          );

          const shade = faceFactor * (piece.shade?.(wallLocal) ?? 1);
          const light = woodLight(point, color, shade);
          buffers.colors.push(light[0], light[1], light[2], 1);
        }
        buffers.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
  }
}

/** Collects wood pieces for one lit, merged mesh and one cheap invisible copy for shots. */
export class WoodBuilder {
  private readonly visual = createWoodBuffers();
  private readonly collider = createWoodBuffers();

  add(piece: WoodPiece): void {
    appendWoodPiece(this.visual, piece, CABIN.bakeSegment);
    appendWoodPiece(this.collider, piece, Number.POSITIVE_INFINITY);
  }

  build(scene: Scene, name: string, material: Material): Mesh {
    const mesh = applyBuffers(new Mesh(name, scene), this.visual, true);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();

    const collider = applyBuffers(new Mesh(`${name}-collider`, scene), this.collider, false);
    collider.isVisible = false;
    collider.isPickable = true;
    collider.freezeWorldMatrix();
    return mesh;
  }
}

function applyBuffers(mesh: Mesh, buffers: WoodBuffers, withColors: boolean): Mesh {
  const data = new VertexData();
  data.positions = buffers.positions;
  data.normals = buffers.normals;
  data.indices = buffers.indices;
  if (withColors) {
    data.uvs = buffers.uvs;
    data.colors = buffers.colors;
  }
  data.applyToMesh(mesh, false);
  return mesh;
}
