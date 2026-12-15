import { Mesh, type Material } from '@babylonjs/core';

export function mergeMeshes(name: string, meshes: Mesh[], material: Material): Mesh {
  if (meshes.length === 0) throw new Error(`Cannot merge an empty mesh group: ${name}`);

  const merged =
    meshes.length === 1 ? meshes[0] : Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
  if (!merged) throw new Error(`Could not merge mesh group: ${name}`);

  merged.name = name;
  merged.material = material;
  return merged;
}
