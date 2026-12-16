import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { SCENE, WINDOW_LABELS, WORLD } from '../config';
import { createRng } from './rng';

export interface RenderMaterials {
  wood: StandardMaterial;
  floor: StandardMaterial;
  beam: StandardMaterial;
  ceiling: StandardMaterial;
  backing: StandardMaterial;
  trim: StandardMaterial;
  door: StandardMaterial;
  crate: StandardMaterial;
  boards: StandardMaterial[];
  glass: StandardMaterial;
  glassStreak: StandardMaterial;
  metal: StandardMaterial;
  lanternGlow: StandardMaterial;
  lanternPool: StandardMaterial;
  map: StandardMaterial;
  signs: Record<(typeof WINDOW_LABELS)[number], StandardMaterial>;
  rustFlag: StandardMaterial;
  slateFlag: StandardMaterial;
  moonPatch: StandardMaterial;
  moonDisc: StandardMaterial;
  outsideGround: StandardMaterial;
  treeTrunk: StandardMaterial;
  treeFoliageLayers: StandardMaterial[];
}

const GLYPHS: Record<(typeof WINDOW_LABELS)[number], readonly string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
};

function hexToRgb(hex: string): [number, number, number] {
  const color = Color3.FromHexString(hex);
  return [color.r * 255, color.g * 255, color.b * 255];
}

function shade(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const channel = (value: number): number => Math.max(0, Math.min(255, Math.round(value * factor)));
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
}

function createWoodTexture(scene: Scene): DynamicTexture {
  const width = 1024;
  const height = 512;
  const strips = SCENE.wood.strips;
  const stripHeight = height / strips;
  const random = createRng(SCENE.wood.seed);
  const texture = new DynamicTexture('wood-grain', { width, height }, scene, true);
  const context = texture.getContext();

  for (let strip = 0; strip < strips; strip += 1) {
    const top = strip * stripHeight;
    const base = SCENE.wood.plankColors[strip % SCENE.wood.plankColors.length] ?? '#8c5b37';
    context.fillStyle = base;
    context.fillRect(0, top, width, stripHeight);

    for (let band = 0; band < 5; band += 1) {
      context.fillStyle = shade(base, 0.9 + random() * 0.2);
      const bandY = top + random() * stripHeight;
      context.fillRect(0, bandY, width, 2 + random() * 6);
    }

    for (let line = 0; line < 14; line += 1) {
      const y = top + 4 + random() * (stripHeight - 8);
      const amplitude = 0.6 + random() * 2.2;
      const frequency = 0.004 + random() * 0.01;
      const phase = random() * Math.PI * 2;
      context.strokeStyle = random() < 0.65 ? SCENE.wood.grainDark : SCENE.wood.grainLight;
      context.lineWidth = 0.6 + random() * 1.4;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 16; x <= width; x += 16) {
        context.lineTo(x, y + Math.sin(x * frequency + phase) * amplitude);
      }
      context.stroke();
    }

    const knots = strip % 2 === 0 ? 1 : 0;
    for (let knot = 0; knot < knots; knot += 1) {
      const x = 60 + random() * (width - 120);
      const y = top + stripHeight * (0.3 + random() * 0.4);
      const radiusX = 9 + random() * 10;
      const radiusY = 4 + random() * 4;
      for (let ring = 3; ring >= 0; ring -= 1) {
        context.fillStyle = ring % 2 === 0 ? SCENE.wood.knot : shade(base, 0.75);
        const ringX = radiusX * (1 + ring * 0.55);
        const ringY = radiusY * (1 + ring * 0.45);
        context.save();
        context.translate(x, y);
        context.scale(ringX / ringY, 1);
        context.beginPath();
        context.arc(0, 0, ringY, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }

    context.fillStyle = shade(base, 0.55);
    context.fillRect(0, top, width, 3);
    context.fillStyle = shade(base, 1.18);
    context.fillRect(0, top + 3, width, 2);
    context.fillStyle = shade(base, 0.5);
    context.fillRect(0, top + stripHeight - 3, width, 3);
  }

  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;
  texture.update();
  return texture;
}

function createSignTexture(scene: Scene, label: (typeof WINDOW_LABELS)[number]): DynamicTexture {
  const size = 128;
  const texture = new DynamicTexture(`sign-${label}-texture`, { width: size, height: size }, scene);
  const context = texture.getContext();
  context.fillStyle = '#6e4a2c';
  context.fillRect(0, 0, size, size);
  context.fillStyle = '#9a6a40';
  context.fillRect(4, 4, size - 8, 4);
  context.fillStyle = '#1a1410';
  context.fillRect(12, 12, size - 24, size - 24);

  const glyph = GLYPHS[label];
  const cell = 12;
  const left = (size - cell * 5) / 2;
  const top = (size - cell * 7) / 2;
  glyph.forEach((row, rowIndex) => {
    [...row].forEach((pixel, columnIndex) => {
      if (pixel !== '1') return;
      const x = left + columnIndex * cell;
      const y = top + rowIndex * cell;
      context.fillStyle = WORLD.sign.color;
      context.fillRect(x, y, cell - 1, cell - 1);
      context.fillStyle = '#c9965a';
      context.fillRect(x, y + cell - 4, cell - 1, 3);
    });
  });

  texture.update();
  return texture;
}

function createMapTexture(scene: Scene): DynamicTexture {
  const width = 256;
  const height = 320;
  const texture = new DynamicTexture('map-paper-texture', { width, height }, scene, true);
  const context = texture.getContext();
  context.fillStyle = '#cdbb92';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#6a5640';
  context.lineWidth = 6;
  context.strokeRect(10, 10, width - 20, height - 20);
  context.fillStyle = '#3a2f26';
  for (const [x, y] of [
    [22, 22],
    [width - 30, 22],
    [22, height - 30],
    [width - 30, height - 30],
  ] as const) {
    context.fillRect(x, y, 8, 8);
  }

  context.strokeStyle = '#6f6150';
  context.lineWidth = 3;
  for (let row = 0; row < 7; row += 1) {
    const y = 84 + row * 14;
    context.beginPath();
    context.moveTo(34, y);
    context.lineTo(row % 2 === 0 ? 82 : 72, y);
    context.stroke();
  }

  context.strokeStyle = '#8f3931';
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(150, 60);
  context.lineTo(126, 104);
  context.lineTo(150, 138);
  context.lineTo(140, 182);
  context.lineTo(176, 220);
  context.lineTo(196, 236);
  context.stroke();
  context.lineWidth = 8;
  context.beginPath();
  context.moveTo(176, 222);
  context.lineTo(212, 258);
  context.moveTo(212, 222);
  context.lineTo(176, 258);
  context.stroke();

  texture.update();
  return texture;
}

function createSoftTexture(
  scene: Scene,
  name: string,
  color: string,
  falloff: (u: number, v: number) => number,
): DynamicTexture {
  const size = 128;
  const texture = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const image = new ImageData(size, size);
  const [r, g, b] = hexToRgb(color);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const strength = Math.max(0, Math.min(1, falloff((x + 0.5) / size, (y + 0.5) / size)));
      const offset = (y * size + x) * 4;
      image.data[offset] = r * strength;
      image.data[offset + 1] = g * strength;
      image.data[offset + 2] = b * strength;
      image.data[offset + 3] = 255;
    }
  }
  texture.getContext().putImageData(image, 0, 0);
  texture.wrapU = Texture.CLAMP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.update();
  return texture;
}

function createLanternTexture(scene: Scene): DynamicTexture {
  const size = 128;
  const texture = new DynamicTexture(
    'lantern-glow-texture',
    { width: size, height: size },
    scene,
    true,
  );
  const image = new ImageData(size, size);
  const inner = hexToRgb(SCENE.lantern.color);
  const outer = hexToRgb(SCENE.lantern.edgeColor);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.min(1, Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2);
      const brightness = (1 - distance) ** SCENE.lantern.poolFalloffExponent;
      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const innerChannel = inner[channel] ?? 0;
        const outerChannel = outer[channel] ?? 0;
        image.data[offset + channel] = Math.round(
          (innerChannel + (outerChannel - innerChannel) * distance) * brightness,
        );
      }
      image.data[offset + 3] = 255;
    }
  }

  texture.getContext().putImageData(image, 0, 0);
  texture.wrapU = Texture.CLAMP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.update();
  return texture;
}

function smoothEdge(t: number, edge: number): number {
  const clamp = (value: number): number => Math.max(0, Math.min(1, value));
  const rise = clamp(t / edge);
  const fall = clamp((1 - t) / edge);
  return rise * rise * (3 - 2 * rise) * fall * fall * (3 - 2 * fall);
}

function colorMaterial(scene: Scene, name: string, color: string): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor = Color3.Black();
  return material;
}

function woodMaterial(
  scene: Scene,
  name: string,
  texture: DynamicTexture,
  tint: string,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseTexture = texture;
  material.diffuseColor = Color3.FromHexString(tint);
  material.specularColor = Color3.Black();
  return material;
}

function additiveMaterial(
  scene: Scene,
  name: string,
  texture: DynamicTexture,
  alpha: number,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseTexture = texture;
  material.diffuseColor = Color3.Black();
  material.emissiveColor = Color3.White();
  material.specularColor = Color3.Black();
  material.disableLighting = true;
  material.alpha = alpha;
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}

export function createMaterials(scene: Scene): RenderMaterials {
  const woodTexture = createWoodTexture(scene);
  const wood = woodMaterial(scene, 'wood-material', woodTexture, SCENE.palette.woodTint);
  const floor = woodMaterial(scene, 'floor-material', woodTexture, SCENE.palette.floorTint);
  const beam = woodMaterial(scene, 'beam-material', woodTexture, SCENE.palette.beamTint);
  const ceiling = woodMaterial(scene, 'ceiling-material', woodTexture, SCENE.palette.ceilingTint);
  const trim = woodMaterial(scene, 'trim-material', woodTexture, SCENE.palette.trimTint);
  const door = woodMaterial(scene, 'door-material', woodTexture, SCENE.palette.doorTint);
  const crate = woodMaterial(scene, 'crate-material', woodTexture, SCENE.palette.crateTint);
  wood.emissiveColor = Color3.FromHexString(SCENE.palette.woodLift);
  floor.emissiveColor = Color3.FromHexString(SCENE.palette.floorLift);
  beam.emissiveColor = Color3.FromHexString(SCENE.palette.beamLift);
  door.emissiveColor = Color3.FromHexString(SCENE.palette.doorLift);
  crate.emissiveColor = Color3.FromHexString(SCENE.crates.bodyLift);
  trim.emissiveColor = Color3.FromHexString(SCENE.crates.frameLift);
  const backing = colorMaterial(scene, 'wall-backing-material', SCENE.palette.backing);

  const boards = WORLD.boards.colors.map((_, index) =>
    woodMaterial(
      scene,
      `board-material-${index}`,
      woodTexture,
      SCENE.palette.boardTints[index % SCENE.palette.boardTints.length] ?? '#ffc48a',
    ),
  );

  const glass = colorMaterial(scene, 'window-glass-material', SCENE.palette.glass);
  glass.alpha = WORLD.windowFrame.glassAlpha;
  glass.backFaceCulling = false;
  glass.emissiveColor = Color3.FromHexString('#14283a');
  glass.specularColor = Color3.Black();

  const glassStreak = colorMaterial(scene, 'glass-streak-material', '#c8e6f8');
  glassStreak.alpha = WORLD.windowFrame.glassAlpha;
  glassStreak.backFaceCulling = false;
  glassStreak.disableLighting = true;
  glassStreak.emissiveColor = Color3.FromHexString('#c8e6f8');

  const metal = colorMaterial(scene, 'metal-material', SCENE.palette.metal);
  metal.specularColor = Color3.Black();

  const lanternGlow = colorMaterial(scene, 'lantern-glow-material', SCENE.palette.lantern);
  lanternGlow.emissiveColor = Color3.FromHexString(SCENE.lantern.color);
  lanternGlow.disableLighting = true;

  const lanternPool = additiveMaterial(
    scene,
    'lantern-pool-material',
    createLanternTexture(scene),
    SCENE.lantern.glowAlpha,
  );

  const map = new StandardMaterial('map-material', scene);
  map.diffuseTexture = createMapTexture(scene);
  map.specularColor = Color3.Black();
  map.backFaceCulling = false;

  const signs = Object.fromEntries(
    WINDOW_LABELS.map((label) => {
      const material = new StandardMaterial(`sign-${label}-material`, scene);
      material.diffuseTexture = createSignTexture(scene, label);
      material.emissiveColor = Color3.FromHexString('#5a4a3a');
      material.specularColor = Color3.Black();
      return [label, material];
    }),
  ) as RenderMaterials['signs'];

  const rustFlag = colorMaterial(scene, 'rust-flag-material', SCENE.palette.flagRust);
  const slateFlag = colorMaterial(scene, 'slate-flag-material', SCENE.palette.flagSlate);
  rustFlag.backFaceCulling = false;
  slateFlag.backFaceCulling = false;

  const moonPatch = additiveMaterial(
    scene,
    'moonlight-patch-material',
    createSoftTexture(
      scene,
      'moonlight-patch-texture',
      SCENE.moon.patchColor,
      (u, v) =>
        smoothEdge(u, SCENE.moon.patchFade.horizontal) *
        smoothEdge(v, SCENE.moon.patchFade.vertical),
    ),
    SCENE.moon.patchAlpha,
  );

  const moonDisc = colorMaterial(scene, 'moon-disc-material', SCENE.palette.moon);
  moonDisc.emissiveColor = Color3.FromHexString(SCENE.palette.moon);
  moonDisc.disableLighting = true;
  moonDisc.fogEnabled = false;

  const outsideGround = colorMaterial(scene, 'outside-ground-material', SCENE.palette.ground);
  const treeTrunk = colorMaterial(scene, 'tree-trunk-material', '#1a120c');
  const treeFoliageLayers = SCENE.palette.foliageLayers.map((color, index) => {
    const material = colorMaterial(scene, `tree-foliage-material-${index}`, color);
    material.emissiveColor = Color3.FromHexString(SCENE.palette.foliageEmissive);
    return material;
  });

  const interiorMaterials = [
    wood,
    floor,
    beam,
    ceiling,
    backing,
    trim,
    door,
    crate,
    ...boards,
    glass,
    glassStreak,
    metal,
    lanternGlow,
    lanternPool,
    map,
    ...Object.values(signs),
    rustFlag,
    slateFlag,
    moonPatch,
  ];
  interiorMaterials.forEach((material) => {
    material.maxSimultaneousLights = 6;
    material.fogEnabled = false;
  });
  moonDisc.maxSimultaneousLights = 6;
  for (const material of [outsideGround, treeTrunk, ...treeFoliageLayers]) {
    material.maxSimultaneousLights = 6;
    material.fogEnabled = true;
  }

  return {
    wood,
    floor,
    beam,
    ceiling,
    backing,
    trim,
    door,
    crate,
    boards,
    glass,
    glassStreak,
    metal,
    lanternGlow,
    lanternPool,
    map,
    signs,
    rustFlag,
    slateFlag,
    moonPatch,
    moonDisc,
    outsideGround,
    treeTrunk,
    treeFoliageLayers,
  };
}
