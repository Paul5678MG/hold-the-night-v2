import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { SCENE, WINDOW_LABELS, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { createBeamBetween, createPlank, mergeMeshes, sideYaw, wallToWorld } from './meshUtils';
import { createRng } from './rng';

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

function addBox(
  scene: Scene,
  meshes: Mesh[],
  name: string,
  spec: BoxSpec,
  parent?: TransformNode,
): Mesh {
  const mesh = CreateBox(name, spec, scene);
  mesh.position.set(spec.x, spec.y, spec.z);
  mesh.rotation.set(spec.rotation?.x ?? 0, spec.rotation?.y ?? 0, spec.rotation?.z ?? 0);
  if (parent) mesh.parent = parent;
  meshes.push(mesh);
  return mesh;
}

function addCrate(
  scene: Scene,
  bodies: Mesh[],
  frames: Mesh[],
  index: number,
  center: Vector3,
  yaw: number,
): TransformNode {
  const size = SCENE.crates.size;
  const t = size * 0.1;
  const edge = size / 2 - t / 2;
  const node = new TransformNode(`crate-${index}`, scene);
  node.position.copyFrom(center);
  node.rotation.y = yaw;

  const body = size * 0.94;
  addBox(
    scene,
    bodies,
    `crate-${index}-body`,
    { width: body, height: body, depth: body, x: 0, y: 0, z: 0 },
    node,
  );

  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      const name = `crate-${index}-edge-${a}-${b}`;
      addBox(
        scene,
        frames,
        `${name}-v`,
        { width: t, height: size, depth: t, x: a * edge, y: 0, z: b * edge },
        node,
      );
      addBox(
        scene,
        frames,
        `${name}-x`,
        { width: size, height: t, depth: t, x: 0, y: a * edge, z: b * edge },
        node,
      );
      addBox(
        scene,
        frames,
        `${name}-z`,
        { width: t, height: t, depth: size, x: a * edge, y: b * edge, z: 0 },
        node,
      );
    }
  }

  const diagonal = (size - t * 2) * Math.SQRT2;
  const faceOffset = size / 2 - t * 0.3;
  for (const sign of [-1, 1]) {
    addBox(
      scene,
      frames,
      `crate-${index}-diag-z-${sign}`,
      {
        width: diagonal,
        height: t,
        depth: t * 0.6,
        x: 0,
        y: 0,
        z: sign * faceOffset,
        rotation: { z: sign * (Math.PI / 4) },
      },
      node,
    );
    addBox(
      scene,
      frames,
      `crate-${index}-diag-x-${sign}`,
      {
        width: diagonal,
        height: t,
        depth: t * 0.6,
        x: sign * faceOffset,
        y: 0,
        z: 0,
        rotation: { y: Math.PI / 2, z: sign * (Math.PI / 4) },
      },
      node,
    );
  }

  return node;
}

function addCrates(scene: Scene, materials: RenderMaterials): void {
  const bodies: Mesh[] = [];
  const frames: Mesh[] = [];
  const nodes: TransformNode[] = [];
  const random = createRng(SCENE.wood.seed + 3);
  const size = SCENE.crates.size;

  for (const [index, crate] of SCENE.crates.stacks.entries()) {
    const world = wallToWorld(crate.x, crate.z, crate.side);
    const center = new Vector3(world.x, size / 2 + crate.level * size, world.z);
    const yaw = sideYaw(crate.side) + (random() - 0.5) * 0.12;
    nodes.push(addCrate(scene, bodies, frames, index, center, yaw));
  }

  mergeMeshes('supply-crate-bodies', bodies, materials.crate).freezeWorldMatrix();
  mergeMeshes('supply-crate-frames', frames, materials.trim).freezeWorldMatrix();
  nodes.forEach((node) => node.dispose());
}

function addShelves(scene: Scene, materials: RenderMaterials): void {
  const parts: Mesh[] = [];
  const random = createRng(SCENE.wood.seed + 4);
  const props = WORLD.props;
  const shelfX = WORLD.cabinSize * props.shelfOffset;
  const shelfZ = INNER_FACE - props.shelfDepth / 2;

  for (const side of [1, 3]) {
    for (const sign of [-1, 1]) {
      for (const [level, y] of props.shelfLevels.entries()) {
        parts.push(
          createPlank(
            scene,
            `shelf-${side}-${sign}-${level}`,
            {
              length: props.shelfWidth,
              height: props.shelfHeight,
              depth: props.shelfDepth,
              x: sign * shelfX,
              y,
              z: shelfZ,
              side,
            },
            random,
          ),
        );
      }
      for (const supportSign of [-1, 1]) {
        parts.push(
          createPlank(
            scene,
            `shelf-support-${side}-${sign}-${supportSign}`,
            {
              length: props.shelfSupportHeight,
              height: props.shelfHeight,
              depth: props.shelfDepth * 0.86,
              x: sign * shelfX + supportSign * props.shelfWidth * props.shelfSupportOffset,
              y: props.shelfSupportCenterY,
              z: shelfZ,
              side,
              roll: Math.PI / 2,
            },
            random,
          ),
        );
      }
    }
  }

  mergeMeshes('wall-shelves', parts, materials.beam).freezeWorldMatrix();
}

function addSealedDoors(scene: Scene, materials: RenderMaterials): void {
  const planks: Mesh[] = [];
  const trim: Mesh[] = [];
  const straps: Mesh[] = [];
  const random = createRng(SCENE.wood.seed + 5);
  const door = SCENE.door;
  const thickness = WORLD.props.doorThickness;
  const plankZ = INNER_FACE - thickness / 2;
  const trimZ = INNER_FACE - thickness - 0.05;
  const plankCount = 8;
  const plankWidth = door.width / plankCount;
  const layouts = [
    { side: 0, centerX: -door.centerX },
    { side: 2, centerX: door.centerX },
  ];

  for (const [doorIndex, { side, centerX }] of layouts.entries()) {
    const left = centerX - door.width / 2;
    const right = centerX + door.width / 2;
    for (let plank = 0; plank < plankCount; plank += 1) {
      planks.push(
        createPlank(
          scene,
          `door-${doorIndex}-plank-${plank}`,
          {
            length: door.height,
            height: plankWidth - WORLD.structure.plankGap * 1.5,
            depth: thickness,
            x: left + plankWidth * (plank + 0.5),
            y: door.height / 2,
            z: plankZ,
            side,
            roll: Math.PI / 2,
          },
          random,
        ),
      );
    }

    const rail = door.braceWidth;
    for (const y of [rail * 1.6, door.height - rail * 1.6]) {
      trim.push(
        createPlank(
          scene,
          `door-${doorIndex}-rail-${y.toFixed(2)}`,
          { length: door.width, height: rail, depth: 0.08, x: centerX, y, z: trimZ, side },
          random,
        ),
      );
    }
    const inset = rail * 0.8;
    const low = rail * 2.4;
    const high = door.height - rail * 2.4;
    for (const [index, [from, to]] of [
      [
        { x: left + inset, y: low },
        { x: right - inset, y: high },
      ],
      [
        { x: left + inset, y: high },
        { x: right - inset, y: low },
      ],
    ].entries()) {
      if (!from || !to) continue;
      trim.push(
        createBeamBetween(
          scene,
          `door-${doorIndex}-x-${index}`,
          from,
          to,
          rail,
          0.08,
          trimZ - 0.02 - index * 0.03,
          side,
          random,
        ),
      );
    }
    trim.push(
      createPlank(
        scene,
        `door-${doorIndex}-header`,
        {
          length: door.width + 0.5,
          height: 0.26,
          depth: 0.3,
          x: centerX,
          y: door.height + 0.13,
          z: INNER_FACE - 0.15,
          side,
        },
        random,
      ),
    );
    for (const sign of [-1, 1]) {
      trim.push(
        createPlank(
          scene,
          `door-${doorIndex}-jamb-${sign}`,
          {
            length: door.height,
            height: 0.22,
            depth: 0.26,
            x: centerX + sign * (door.width / 2 + 0.11),
            y: door.height / 2,
            z: INNER_FACE - 0.13,
            side,
            roll: Math.PI / 2,
          },
          random,
        ),
      );
    }

    for (const y of [0.75, door.height - 0.75]) {
      for (const x of [left + 0.4, centerX - 0.35, centerX + 0.35, right - 0.4]) {
        const world = wallToWorld(x, plankZ - thickness / 2 - 0.02, side);
        addBox(scene, straps, `door-${doorIndex}-strap`, {
          width: 0.6,
          height: 0.1,
          depth: 0.03,
          x: world.x,
          y,
          z: world.z,
          rotation: { y: sideYaw(side) },
        });
      }
    }
  }

  mergeMeshes('sealed-door-planks', planks, materials.door).freezeWorldMatrix();
  mergeMeshes('sealed-door-x-braces-and-frames', trim, materials.trim).freezeWorldMatrix();
  mergeMeshes('sealed-door-straps', straps, materials.metal).freezeWorldMatrix();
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

function addWindowProps(scene: Scene, materials: RenderMaterials, roots: TransformNode[]): void {
  const lantern = SCENE.lantern;
  const lanternZ = INNER_FACE - lantern.hangOffset;
  const mapZ = INNER_FACE - 0.02;
  const lx = WORLD.lantern.x;
  const ly = WORLD.lantern.y;
  const top = ly + lantern.height / 2;
  const bottom = ly - lantern.height / 2;

  roots.forEach((root, index) => {
    const label = WINDOW_LABELS[index];
    if (!label) throw new Error(`Unknown window index: ${index}`);

    const glow = CreateBox(
      `lantern-${label}-glow`,
      {
        width: lantern.width - 0.08,
        height: lantern.height * 0.78,
        depth: lantern.depth - 0.08,
      },
      scene,
    );
    glow.position.set(lx, ly, lanternZ);
    glow.material = materials.lanternGlow;
    glow.parent = root;
    glow.freezeWorldMatrix();

    const metal: Mesh[] = [];
    const w = lantern.width;
    const d = lantern.depth;
    addBox(scene, metal, `lantern-${label}-cap`, {
      width: w + 0.1,
      height: 0.1,
      depth: d + 0.1,
      x: lx,
      y: top + 0.05,
      z: lanternZ,
    });
    addBox(scene, metal, `lantern-${label}-roof`, {
      width: w * 0.5,
      height: 0.1,
      depth: d * 0.5,
      x: lx,
      y: top + 0.15,
      z: lanternZ,
    });
    addBox(scene, metal, `lantern-${label}-base`, {
      width: w + 0.06,
      height: 0.08,
      depth: d + 0.06,
      x: lx,
      y: bottom + 0.02,
      z: lanternZ,
    });
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        addBox(scene, metal, `lantern-${label}-bar-${a}-${b}`, {
          width: 0.05,
          height: lantern.height,
          depth: 0.05,
          x: lx + a * (w / 2 - 0.025),
          y: ly,
          z: lanternZ + b * (d / 2 - 0.025),
        });
      }
    }
    const crossLength = Math.hypot(w - 0.05, lantern.height - 0.05);
    const crossAngle = Math.atan2(lantern.height - 0.05, w - 0.05);
    for (const sign of [-1, 1]) {
      addBox(scene, metal, `lantern-${label}-cross-${sign}`, {
        width: crossLength,
        height: 0.035,
        depth: 0.03,
        x: lx,
        y: ly,
        z: lanternZ - d / 2 - 0.015,
        rotation: { z: sign * crossAngle },
      });
    }
    const armY = top + 0.32;
    addBox(scene, metal, `lantern-${label}-arm`, {
      width: 0.06,
      height: 0.06,
      depth: lantern.hangOffset + 0.04,
      x: lx,
      y: armY,
      z: INNER_FACE - lantern.hangOffset / 2,
    });
    addBox(scene, metal, `lantern-${label}-hook`, {
      width: 0.03,
      height: armY - top - 0.15,
      depth: 0.03,
      x: lx,
      y: (armY + top + 0.15) / 2,
      z: lanternZ,
    });
    const strutLength = Math.hypot(lantern.hangOffset, 0.4);
    addBox(scene, metal, `lantern-${label}-strut`, {
      width: 0.04,
      height: strutLength,
      depth: 0.04,
      x: lx,
      y: armY - 0.2,
      z: INNER_FACE - lantern.hangOffset / 2,
      rotation: { x: -Math.atan2(lantern.hangOffset, 0.4) },
    });
    addBox(scene, metal, `lantern-${label}-wall-plate`, {
      width: 0.16,
      height: 0.6,
      depth: 0.03,
      x: lx,
      y: armY - 0.2,
      z: INNER_FACE - 0.015,
    });
    for (const sign of [-1, 1]) {
      const pin = CreateSphere(
        `wall-map-${label}-pin-${sign}`,
        { diameter: 0.07, segments: 6 },
        scene,
      );
      pin.position.set(
        -lx + sign * (SCENE.map.width / 2 - 0.08),
        ly + SCENE.map.height / 2 - 0.08,
        mapZ - 0.02,
      );
      metal.push(pin);
    }
    const metalMesh = mergeMeshes(`lantern-${label}-metal`, metal, materials.metal);
    metalMesh.parent = root;
    metalMesh.freezeWorldMatrix();

    const pool = CreatePlane(
      `lantern-${label}-pool`,
      { width: lantern.glowWidth, height: lantern.glowHeight },
      scene,
    );
    pool.position.set(lantern.glowCenterX, ly, INNER_FACE - 0.012);
    pool.material = materials.lanternPool;
    pool.parent = root;
    pool.isPickable = false;
    pool.freezeWorldMatrix();

    const map = CreatePlane(
      `wall-map-${label}`,
      { width: SCENE.map.width, height: SCENE.map.height },
      scene,
    );
    map.position.set(-lx, ly, mapZ);
    map.material = materials.map;
    map.parent = root;
    map.freezeWorldMatrix();
  });
}

export function createProps(
  scene: Scene,
  materials: RenderMaterials,
  windowRoots: TransformNode[],
): void {
  addCrates(scene, materials);
  addShelves(scene, materials);
  addSealedDoors(scene, materials);
  addFlags(scene, materials);
  addWindowProps(scene, materials, windowRoots);
}
