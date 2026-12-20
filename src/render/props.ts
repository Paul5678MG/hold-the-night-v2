import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { CABIN, SCENE, WINDOW_LABELS, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';

const INNER_FACE = WORLD.wallPlane - WORLD.structure.wallThickness / 2;

interface BoxSpec {
  width: number;
  height: number;
  depth: number;
  x: number;
  y: number;
  z: number;
  rotation?: { x?: number; y?: number; z?: number };
}

function addBox(scene: Scene, meshes: Mesh[], name: string, spec: BoxSpec): Mesh {
  const mesh = CreateBox(name, spec, scene);
  mesh.position.set(spec.x, spec.y, spec.z);
  mesh.rotation.set(spec.rotation?.x ?? 0, spec.rotation?.y ?? 0, spec.rotation?.z ?? 0);
  meshes.push(mesh);
  return mesh;
}

function addFlags(scene: Scene, materials: RenderMaterials): void {
  const flags = SCENE.flags;
  const cordY = (t: number): number => flags.height - flags.sag * 4 * t * (1 - t);
  const pointAt = (t: number): Vector3 =>
    new Vector3(flags.centerX - flags.span / 2 + flags.span * t, cordY(t), flags.z);
  const path = Array.from({ length: 17 }, (_, index) => pointAt(index / 16));
  const cord = CreateTube('flag-string', { path, radius: 0.012, tessellation: 5 }, scene);
  cord.material = materials.metal;
  cord.freezeWorldMatrix();

  const rust: Mesh[] = [];
  const slate: Mesh[] = [];
  for (let index = 0; index < flags.count; index += 1) {
    const t = (index + 0.5) / flags.count;
    const point = pointAt(t);
    const half = flags.size / 2;
    const slope = Math.atan2(cordY(t + 0.01) - cordY(t - 0.01), flags.span * 0.02);
    const mesh = new Mesh(`flag-${index}`, scene);
    const positions = [-half, 0, 0, half, 0, 0, 0, -flags.size * 1.25, 0];
    const indices = [0, 1, 2];
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.indices = indices;
    vertexData.normals = normals;
    vertexData.applyToMesh(mesh);
    mesh.position.copyFrom(point);
    mesh.rotation.set(0.12, (index % 3) * 0.12 - 0.12, slope);
    (index % 2 === 0 ? rust : slate).push(mesh);
  }
  mergeMeshes('flags-rust', rust, materials.rustFlag).freezeWorldMatrix();
  mergeMeshes('flags-slate', slate, materials.slateFlag).freezeWorldMatrix();
}

function lanternFrameParts(scene: Scene, label: string): Mesh[] {
  const lantern = CABIN.lantern;
  const parts: Mesh[] = [];
  const { x, y, z, width: w, height: h, depth: d } = lantern;
  const top = y + h / 2;
  const bottom = y - h / 2;
  addBox(scene, parts, `lantern-${label}-cap`, {
    width: w + 0.1,
    height: 0.06,
    depth: d + 0.1,
    x,
    y: top + 0.03,
    z,
  });
  addBox(scene, parts, `lantern-${label}-roof`, {
    width: w * 0.6,
    height: 0.06,
    depth: d * 0.6,
    x,
    y: top + 0.09,
    z,
  });
  addBox(scene, parts, `lantern-${label}-base`, {
    width: w + 0.08,
    height: 0.06,
    depth: d + 0.08,
    x,
    y: bottom - 0.03,
    z,
  });
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      addBox(scene, parts, `lantern-${label}-bar-${a}-${b}`, {
        width: 0.04,
        height: h,
        depth: 0.04,
        x: x + a * (w / 2 + 0.01),
        y,
        z: z + b * (d / 2 + 0.01),
      });
    }
  }
  const crossLength = Math.hypot(w, h);
  const crossAngle = Math.atan2(h, w);
  for (const sign of [-1, 1]) {
    addBox(scene, parts, `lantern-${label}-cross-${sign}`, {
      width: crossLength,
      height: 0.03,
      depth: 0.02,
      x,
      y,
      z: z - d / 2 - 0.02,
      rotation: { z: sign * crossAngle },
    });
  }
  const armY = top + 0.26;
  const reach = INNER_FACE - z;
  addBox(scene, parts, `lantern-${label}-arm`, {
    width: 0.05,
    height: 0.05,
    depth: reach + 0.04,
    x,
    y: armY,
    z: z + reach / 2,
  });
  addBox(scene, parts, `lantern-${label}-hook`, {
    width: 0.03,
    height: armY - top - 0.12,
    depth: 0.03,
    x,
    y: (armY + top + 0.12) / 2,
    z,
  });
  addBox(scene, parts, `lantern-${label}-wall-plate`, {
    width: 0.14,
    height: 0.42,
    depth: 0.03,
    x,
    y: armY - 0.12,
    z: INNER_FACE - 0.015,
  });
  return parts;
}

function addWindowProps(scene: Scene, materials: RenderMaterials, roots: TransformNode[]): void {
  const lantern = CABIN.lantern;
  const map = CABIN.map;
  const paperZ = INNER_FACE - 0.045;

  roots.forEach((root, index) => {
    const label = WINDOW_LABELS[index];
    if (!label) throw new Error(`Unknown window index: ${index}`);

    const glow = CreateBox(
      `lantern-${label}-glow`,
      { width: lantern.width, height: lantern.height, depth: lantern.depth },
      scene,
    );
    glow.position.set(lantern.x, lantern.y, lantern.z);
    glow.material = materials.lanternGlow;
    glow.parent = root;
    glow.freezeWorldMatrix();

    const paperWidth = map.width - map.border * 2;
    const paperHeight = map.height - map.border * 2;
    // Map pins share the dark lantern iron so both cost one draw call per wall.
    const pins: Mesh[] = [];
    for (const sign of [-1, 1]) {
      const pin = CreateSphere(
        `wall-map-${label}-pin-${sign}`,
        { diameter: 0.06, segments: 6 },
        scene,
      );
      pin.position.set(
        map.x + sign * (paperWidth / 2 - 0.06),
        map.y + paperHeight / 2 - 0.06,
        paperZ - 0.02,
      );
      pins.push(pin);
    }
    const frame = mergeMeshes(
      `lantern-${label}-frame`,
      [...lanternFrameParts(scene, label), ...pins],
      materials.lanternFrame,
    );
    frame.parent = root;
    frame.freezeWorldMatrix();

    const paper = CreatePlane(
      `wall-map-${label}`,
      { width: paperWidth, height: paperHeight },
      scene,
    );
    paper.position.set(map.x, map.y, paperZ);
    paper.material = materials.map;
    paper.parent = root;
    paper.freezeWorldMatrix();
  });
}

export function createProps(
  scene: Scene,
  materials: RenderMaterials,
  windowRoots: TransformNode[],
): void {
  addFlags(scene, materials);
  addWindowProps(scene, materials, windowRoots);
}
