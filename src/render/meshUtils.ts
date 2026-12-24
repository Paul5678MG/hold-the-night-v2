import type { Material } from '@babylonjs/core/Materials/material';
import { Vector4 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { CABIN } from '../config';

export interface PlankSpec {
  length: number;
  height: number;
  depth: number;
  x: number;
  y: number;
  z: number;
  side?: number;
  roll?: number;
}

export function mergeMeshes(name: string, meshes: Mesh[], material: Material): Mesh {
  if (meshes.length === 0) throw new Error(`Cannot merge an empty mesh group: ${name}`);

  const merged =
    meshes.length === 1 ? meshes[0] : Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
  if (!merged) throw new Error(`Could not merge mesh group: ${name}`);

  merged.name = name;
  merged.material = material;
  return merged;
}

export function sideYaw(side: number): number {
  return (side * Math.PI) / 2;
}

export function wallToWorld(x: number, z: number, side: number): { x: number; z: number } {
  const yaw = sideYaw(side);
  return {
    x: x * Math.cos(yaw) + z * Math.sin(yaw),
    z: -x * Math.sin(yaw) + z * Math.cos(yaw),
  };
}

export function createPlank(
  scene: Scene,
  name: string,
  spec: PlankSpec,
  random: () => number,
): Mesh {
  const strips = CABIN.grain.strips;
  const strip = Math.floor(random() * strips);
  const u0 = random();
  const u1 = u0 + spec.length / CABIN.grain.textureMeters;
  const v0 = strip / strips + 0.01;
  const v1 = (strip + 1) / strips - 0.01;
  const uv = new Vector4(u0, v0, u1, v1);
  const mesh = CreateBox(
    name,
    {
      width: spec.length,
      height: spec.height,
      depth: spec.depth,
      faceUV: [uv, uv, uv, uv, uv, uv],
    },
    scene,
  );
  const side = spec.side ?? 0;
  const world = wallToWorld(spec.x, spec.z, side);
  mesh.position.set(world.x, spec.y, world.z);
  mesh.rotation.set(0, sideYaw(side), spec.roll ?? 0);
  return mesh;
}

export function createBeamBetween(
  scene: Scene,
  name: string,
  from: { x: number; y: number },
  to: { x: number; y: number },
  width: number,
  depth: number,
  z: number,
  side: number,
  random: () => number,
): Mesh {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return createPlank(
    scene,
    name,
    {
      length: Math.hypot(dx, dy),
      height: width,
      depth,
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2,
      z,
      side,
      roll: Math.atan2(dy, dx),
    },
    random,
  );
}
