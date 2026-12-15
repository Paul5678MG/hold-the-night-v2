import { Mesh, MeshBuilder, Scene, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { WINDOW_LABELS, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { mergeMeshes } from './meshUtils';

function addWallBox(
  scene: Scene,
  meshes: Mesh[],
  name: string,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  side: number,
  tilt = 0,
): void {
  const yaw = (side * Math.PI) / 2;
  const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
  mesh.position.set(
    x * Math.cos(yaw) + z * Math.sin(yaw),
    y,
    -x * Math.sin(yaw) + z * Math.cos(yaw),
  );
  mesh.rotation.y = yaw;
  mesh.rotation.z = tilt;
  meshes.push(mesh);
}

function addCrates(scene: Scene, materials: RenderMaterials): void {
  const crates: Mesh[] = [];
  const crateSize = WORLD.props.crateSize;
  const crateOffset = WORLD.cabinSize / 2 - crateSize * WORLD.props.crateSpacingFactor;

  for (const xSign of [-1, 1]) {
    for (const zSign of [-1, 1]) {
      const x = xSign * crateOffset;
      const z = zSign * crateOffset;
      const centerY = crateSize / 2;
      const body = MeshBuilder.CreateBox(
        `supply-crate-${xSign}-${zSign}`,
        { width: crateSize, height: crateSize, depth: crateSize },
        scene,
      );
      body.position.set(x, centerY, z);
      crates.push(body);

      for (const sideSign of [-1, 1]) {
        const slat = MeshBuilder.CreateBox(
          `supply-crate-slat-${xSign}-${zSign}-${sideSign}`,
          { width: crateSize * 0.12, height: crateSize * 0.96, depth: crateSize * 1.01 },
          scene,
        );
        slat.position.set(x + sideSign * crateSize * 0.32, centerY, z);
        crates.push(slat);
      }
    }
  }

  const merged = mergeMeshes('supply-crates', crates, materials.crate);
  merged.freezeWorldMatrix();
}

function addShelves(scene: Scene, materials: RenderMaterials): void {
  const shelves: Mesh[] = [];
  const supports: Mesh[] = [];
  const shelfX = WORLD.cabinSize * WORLD.props.shelfOffset;
  const shelfZ = WORLD.wallPlane - WORLD.props.shelfDepth / 2 - WORLD.structure.wallThickness / 2;

  for (const side of [1, 3]) {
    for (const sign of [-1, 1]) {
      for (const [level, y] of WORLD.props.shelfLevels.entries()) {
        addWallBox(
          scene,
          shelves,
          `shelf-${side}-${sign}-${level}`,
          WORLD.props.shelfWidth,
          WORLD.props.shelfHeight,
          WORLD.props.shelfDepth,
          sign * shelfX,
          y,
          shelfZ,
          side,
        );
      }

      for (const supportSign of [-1, 1]) {
        addWallBox(
          scene,
          supports,
          `shelf-support-${side}-${sign}-${supportSign}`,
          WORLD.props.shelfHeight,
          WORLD.props.shelfSupportHeight,
          WORLD.props.shelfDepth * 0.86,
          sign * shelfX + supportSign * WORLD.props.shelfWidth * WORLD.props.shelfSupportOffset,
          WORLD.props.shelfSupportCenterY,
          shelfZ,
          side,
        );
      }
    }
  }

  const shelfMesh = mergeMeshes('wall-shelves', shelves, materials.darkWood);
  shelfMesh.freezeWorldMatrix();
  const supportMesh = mergeMeshes('wall-shelf-supports', supports, materials.darkWood);
  supportMesh.freezeWorldMatrix();
}

function addSealedDoors(scene: Scene, materials: RenderMaterials): void {
  const doorPanels: Mesh[] = [];
  const doorTrim: Mesh[] = [];
  const leafWidth = WORLD.props.doorWidth / 2;
  const doorPlane =
    WORLD.wallPlane - WORLD.structure.wallThickness / 2 - WORLD.props.doorThickness / 2;
  const layouts = [
    { side: 0, centerX: -WORLD.cabinSize * WORLD.props.doorCenterOffset },
    { side: 2, centerX: WORLD.cabinSize * WORLD.props.doorCenterOffset },
  ];

  for (const [doorIndex, layout] of layouts.entries()) {
    const { centerX, side } = layout;
    const leafHeight = WORLD.props.doorHeight;
    const braceLength = Math.sqrt(leafWidth * leafWidth + leafHeight * leafHeight);
    for (const leafSign of [-1, 1]) {
      const leafX = centerX + (leafSign * leafWidth) / 2;
      addWallBox(
        scene,
        doorPanels,
        `sealed-door-${doorIndex}-leaf-${leafSign}`,
        leafWidth,
        leafHeight,
        WORLD.props.doorThickness,
        leafX,
        leafHeight / 2,
        doorPlane,
        side,
      );

      for (const angleSign of [-1, 1]) {
        addWallBox(
          scene,
          doorTrim,
          `sealed-door-${doorIndex}-brace-${leafSign}-${angleSign}`,
          braceLength,
          WORLD.structure.beamHeight * 0.45,
          WORLD.structure.beamHeight * 0.35,
          leafX,
          leafHeight / 2,
          doorPlane - WORLD.props.doorThickness / 2,
          side,
          angleSign * Math.atan2(leafHeight, leafWidth),
        );
      }
    }

    addWallBox(
      scene,
      doorTrim,
      `sealed-door-${doorIndex}-header`,
      WORLD.props.doorWidth + WORLD.structure.beamHeight,
      WORLD.structure.beamHeight,
      WORLD.structure.beamHeight * 0.6,
      centerX,
      WORLD.props.doorHeight + WORLD.structure.beamHeight / 2,
      doorPlane,
      side,
    );
  }

  const panels = mergeMeshes('sealed-double-doors', doorPanels, materials.darkWood);
  panels.freezeWorldMatrix();
  const trim = mergeMeshes('sealed-door-x-braces-and-headers', doorTrim, materials.trim);
  trim.freezeWorldMatrix();
}

function addFlags(scene: Scene, materials: RenderMaterials): void {
  const flagY = WORLD.props.flagHeight;
  const span = WORLD.props.flagSpan;
  const flagZ = WORLD.props.flagZ;
  const centerX = WORLD.props.flagCenterX;
  const path = [
    new Vector3(centerX - span / 2, flagY, flagZ),
    new Vector3(centerX + span / 2, flagY, flagZ),
  ];
  const cord = MeshBuilder.CreateTube(
    'flag-string',
    { path, radius: WORLD.structure.plankGap },
    scene,
  );
  cord.material = materials.darkWood;
  cord.freezeWorldMatrix();

  const count = WORLD.props.flagCount;
  for (let index = 0; index < count; index += 1) {
    const mesh = new Mesh(`flag-${index}`, scene);
    const size = WORLD.props.flagSize;
    const positions = [-size / 2, 0, 0, size / 2, 0, 0, 0, -size, 0];
    const indices = [0, 1, 2];
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.indices = indices;
    vertexData.normals = normals;
    vertexData.applyToMesh(mesh);
    mesh.position.set(centerX - span / 2 + (index + 0.5) * (span / count), flagY, flagZ);
    mesh.material = index % 2 === 0 ? materials.redFlag : materials.tealFlag;
    mesh.freezeWorldMatrix();
  }
}

function addWindowProps(scene: Scene, materials: RenderMaterials, roots: TransformNode[]): void {
  const lanternZ =
    WORLD.wallPlane - WORLD.structure.wallThickness / 2 - WORLD.props.lanternDepth / 2;
  const mapZ = lanternZ - WORLD.props.lanternDepth / 2 - WORLD.windowFrame.glassInset;

  roots.forEach((root, index) => {
    const label = WINDOW_LABELS[index];
    if (!label) throw new Error(`Unknown window index: ${index}`);

    const lanternGlass = MeshBuilder.CreateBox(
      `lantern-${label}-glow`,
      {
        width: WORLD.props.lanternWidth * 0.7,
        height: WORLD.props.lanternHeight * 0.72,
        depth: WORLD.props.lanternDepth * 0.62,
      },
      scene,
    );
    lanternGlass.position.set(WORLD.lantern.x, WORLD.lantern.y, lanternZ);
    lanternGlass.material = materials.lanternGlow;
    lanternGlass.parent = root;
    lanternGlass.freezeWorldMatrix();

    const lanternFrameParts: Mesh[] = [];
    for (const [bar, sign] of [
      ['top', 1],
      ['bottom', -1],
    ] as const) {
      const framePart = MeshBuilder.CreateBox(
        `lantern-${label}-${bar}`,
        {
          width: WORLD.props.lanternWidth,
          height: WORLD.props.lanternHeight * 0.1,
          depth: WORLD.props.lanternDepth,
        },
        scene,
      );
      framePart.position.set(
        WORLD.lantern.x,
        WORLD.lantern.y + sign * WORLD.props.lanternHeight * 0.45,
        lanternZ,
      );
      lanternFrameParts.push(framePart);
    }
    for (const sign of [-1, 1]) {
      const framePart = MeshBuilder.CreateBox(
        `lantern-${label}-side-${sign}`,
        {
          width: WORLD.props.lanternWidth * 0.1,
          height: WORLD.props.lanternHeight,
          depth: WORLD.props.lanternDepth,
        },
        scene,
      );
      framePart.position.set(
        WORLD.lantern.x + sign * WORLD.props.lanternWidth * 0.45,
        WORLD.lantern.y,
        lanternZ,
      );
      lanternFrameParts.push(framePart);
    }
    const braceLength = Math.sqrt(WORLD.props.lanternWidth ** 2 + WORLD.props.lanternHeight ** 2);
    for (const sign of [-1, 1]) {
      const brace = MeshBuilder.CreateBox(
        `lantern-${label}-cross-brace-${sign}`,
        {
          width: braceLength,
          height: WORLD.windowFrame.width * 0.35,
          depth: WORLD.windowFrame.width * 0.2,
        },
        scene,
      );
      brace.position.set(
        WORLD.lantern.x,
        WORLD.lantern.y,
        lanternZ - WORLD.props.lanternDepth / 2 - WORLD.windowFrame.width * 0.1,
      );
      brace.rotation.z = sign * Math.atan2(WORLD.props.lanternHeight, WORLD.props.lanternWidth);
      lanternFrameParts.push(brace);
    }
    const lanternFrame = mergeMeshes(
      `lantern-${label}-frame`,
      lanternFrameParts,
      materials.lanternMetal,
    );
    lanternFrame.parent = root;
    lanternFrame.freezeWorldMatrix();

    const map = MeshBuilder.CreatePlane(
      `wall-map-${label}`,
      { width: WORLD.props.mapWidth, height: WORLD.props.mapHeight },
      scene,
    );
    map.position.set(-WORLD.lantern.x, WORLD.lantern.y, mapZ);
    map.material = materials.map;
    map.parent = root;
    map.freezeWorldMatrix();

    const pin = MeshBuilder.CreateSphere(
      `wall-map-${label}-pin`,
      { diameter: WORLD.windowFrame.width * 0.55, segments: 8 },
      scene,
    );
    pin.position.set(-WORLD.lantern.x, WORLD.lantern.y + WORLD.props.mapHeight / 2, mapZ - 0.025);
    pin.material = materials.lanternMetal;
    pin.parent = root;
    pin.freezeWorldMatrix();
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
