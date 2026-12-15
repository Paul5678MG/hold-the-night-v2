import {
  Color3,
  Constants,
  DynamicTexture,
  Scene,
  StandardMaterial,
  Texture,
} from '@babylonjs/core';
import { SCENE, WINDOW_LABELS, WORLD } from '../config';

export interface RenderMaterials {
  wood: StandardMaterial;
  darkWood: StandardMaterial;
  trim: StandardMaterial;
  boards: StandardMaterial[];
  glass: StandardMaterial;
  glassStreak: StandardMaterial;
  nails: StandardMaterial;
  lanternMetal: StandardMaterial;
  lanternGlow: StandardMaterial;
  map: StandardMaterial;
  signs: Record<(typeof WINDOW_LABELS)[number], StandardMaterial>;
  crate: StandardMaterial;
  redFlag: StandardMaterial;
  tealFlag: StandardMaterial;
  moonPatch: StandardMaterial;
  moonDisc: StandardMaterial;
  outsideGround: StandardMaterial;
  treeTrunk: StandardMaterial;
  treeFoliage: StandardMaterial;
}

const GLYPHS: Record<(typeof WINDOW_LABELS)[number], readonly string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
};

function createWoodTexture(scene: Scene): DynamicTexture {
  const texture = new DynamicTexture('wood-grain', { width: 512, height: 128 }, scene, false);
  const context = texture.getContext();
  context.fillStyle = SCENE.palette.woodDark;
  context.fillRect(0, 0, 512, 128);

  for (let line = 0; line < 12; line += 1) {
    const y = 7 + line * 10;
    context.strokeStyle = line % 3 === 0 ? '#79563b' : '#433023';
    context.lineWidth = line % 3 === 0 ? 0.9 : 0.55;
    context.beginPath();
    context.moveTo(0, y);
    for (let segment = 1; segment <= 8; segment += 1) {
      context.lineTo(segment * 64, y + Math.sin(segment * 1.7 + line) * 0.45);
    }
    context.stroke();
  }

  for (const [x, y] of [
    [84, 36],
    [318, 88],
    [442, 52],
  ] as const) {
    context.strokeStyle = '#4b3021';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x - 13, y);
    context.lineTo(x - 8, y - 4);
    context.lineTo(x + 8, y - 4);
    context.lineTo(x + 13, y);
    context.lineTo(x + 8, y + 4);
    context.lineTo(x - 8, y + 4);
    context.closePath();
    context.stroke();
  }

  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.update(false);
  return texture;
}

function createSignTexture(scene: Scene, label: (typeof WINDOW_LABELS)[number]): DynamicTexture {
  const texture = new DynamicTexture(
    `sign-${label}-texture`,
    { width: 128, height: 128 },
    scene,
    false,
  );
  const context = texture.getContext();
  context.fillStyle = '#241a14';
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = '#8b653e';
  context.lineWidth = 5;
  context.strokeRect(4, 4, 120, 120);
  context.fillStyle = WORLD.sign.color;

  const glyph = GLYPHS[label];
  const cellSize = 13;
  const left = 31;
  const top = 18;
  glyph.forEach((row, rowIndex) => {
    [...row].forEach((pixel, columnIndex) => {
      if (pixel === '1') {
        context.fillRect(
          left + columnIndex * cellSize,
          top + rowIndex * cellSize,
          cellSize - 1,
          cellSize - 1,
        );
      }
    });
  });

  texture.update(false);
  return texture;
}

function createMapTexture(scene: Scene): DynamicTexture {
  const texture = new DynamicTexture(
    'map-paper-texture',
    { width: 256, height: 352 },
    scene,
    false,
  );
  const context = texture.getContext();
  context.fillStyle = '#d9c79b';
  context.fillRect(0, 0, 256, 352);
  context.strokeStyle = '#947d5b';
  context.lineWidth = 5;
  context.strokeRect(8, 8, 240, 336);
  context.strokeStyle = '#a79878';
  context.lineWidth = 1;

  for (let y = 42; y < 332; y += 38) {
    context.beginPath();
    context.moveTo(20, y);
    context.lineTo(236, y);
    context.stroke();
  }

  context.strokeStyle = '#8f3931';
  context.lineWidth = 8;
  context.beginPath();
  context.moveTo(50, 290);
  context.lineTo(90, 230);
  context.lineTo(78, 162);
  context.lineTo(146, 118);
  context.lineTo(198, 60);
  context.stroke();
  context.beginPath();
  context.moveTo(180, 62);
  context.lineTo(214, 96);
  context.moveTo(214, 62);
  context.lineTo(180, 96);
  context.stroke();

  texture.update(false);
  return texture;
}

function colorMaterial(scene: Scene, name: string, color: string): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  return material;
}

export function createMaterials(scene: Scene): RenderMaterials {
  const wood = new StandardMaterial('wood-material', scene);
  wood.diffuseTexture = createWoodTexture(scene);
  wood.diffuseColor = Color3.White();
  wood.specularColor = Color3.FromHexString('#080604');
  wood.specularPower = 48;

  const darkWood = colorMaterial(scene, 'dark-wood-material', SCENE.palette.woodDark);
  const trim = colorMaterial(scene, 'wood-trim-material', SCENE.palette.woodLight);
  darkWood.specularColor = Color3.FromHexString('#261a13');
  trim.specularColor = Color3.FromHexString('#38271b');
  trim.specularPower = 20;
  const boards = WORLD.boards.colors.map((color, index) =>
    colorMaterial(scene, `board-material-${index}`, color),
  );
  const glass = colorMaterial(scene, 'window-glass-material', SCENE.palette.glass);
  glass.alpha = WORLD.windowFrame.glassAlpha;
  glass.backFaceCulling = false;
  glass.emissiveColor = Color3.FromHexString('#10202b');

  const glassStreak = colorMaterial(scene, 'glass-streak-material', '#a8d7f0');
  glassStreak.alpha = 0.32;
  glassStreak.backFaceCulling = false;
  glassStreak.disableLighting = true;

  const nails = colorMaterial(scene, 'board-nail-material', '#272525');
  nails.specularColor = Color3.FromHexString('#6b665f');

  const lanternMetal = colorMaterial(scene, 'lantern-metal-material', '#372a20');
  const lanternGlow = colorMaterial(scene, 'lantern-glow-material', SCENE.palette.lantern);
  lanternGlow.emissiveColor = Color3.FromHexString(SCENE.palette.lantern);
  lanternGlow.alpha = 0.82;

  const map = new StandardMaterial('map-material', scene);
  map.diffuseTexture = createMapTexture(scene);
  map.backFaceCulling = false;

  const signs = Object.fromEntries(
    WINDOW_LABELS.map((label) => {
      const material = new StandardMaterial(`sign-${label}-material`, scene);
      material.diffuseTexture = createSignTexture(scene, label);
      material.emissiveColor = Color3.White();
      material.backFaceCulling = false;
      return [label, material];
    }),
  ) as RenderMaterials['signs'];

  const crate = colorMaterial(scene, 'crate-material', '#6d4930');
  const redFlag = colorMaterial(scene, 'red-flag-material', '#9c302a');
  const tealFlag = colorMaterial(scene, 'teal-flag-material', '#277c7a');
  redFlag.emissiveColor = Color3.FromHexString('#37100d');
  tealFlag.emissiveColor = Color3.FromHexString('#0a2928');
  redFlag.backFaceCulling = false;
  tealFlag.backFaceCulling = false;

  const moonPatch = colorMaterial(scene, 'moonlight-patch-material', SCENE.palette.moon);
  moonPatch.diffuseColor = Color3.FromHexString(SCENE.moon.patchColor);
  moonPatch.emissiveColor = Color3.FromHexString(SCENE.moon.patchColor);
  moonPatch.alpha = SCENE.moon.patchAlpha;
  moonPatch.alphaMode = Constants.ALPHA_ADD;
  moonPatch.disableLighting = true;
  moonPatch.backFaceCulling = false;

  const moonDisc = colorMaterial(scene, 'moon-disc-material', SCENE.palette.moon);
  moonDisc.emissiveColor = Color3.FromHexString(SCENE.palette.moon);
  moonDisc.disableLighting = true;
  moonDisc.backFaceCulling = false;

  const outsideGround = colorMaterial(scene, 'outside-ground-material', SCENE.palette.ground);
  const treeTrunk = colorMaterial(scene, 'tree-trunk-material', SCENE.palette.woodDark);
  const treeFoliage = colorMaterial(scene, 'tree-foliage-material', SCENE.palette.foliage);
  treeFoliage.emissiveColor = Color3.FromHexString('#101d2c');

  const interiorMaterials = [
    wood,
    darkWood,
    trim,
    ...boards,
    glass,
    glassStreak,
    nails,
    lanternMetal,
    lanternGlow,
    map,
    ...Object.values(signs),
    crate,
    redFlag,
    tealFlag,
    moonPatch,
  ];
  interiorMaterials.forEach((material) => {
    material.maxSimultaneousLights = 6;
    material.fogEnabled = false;
  });
  for (const material of [moonDisc, outsideGround, treeTrunk, treeFoliage]) {
    material.maxSimultaneousLights = 6;
    material.fogEnabled = true;
  }

  return {
    wood,
    darkWood,
    trim,
    boards,
    glass,
    glassStreak,
    nails,
    lanternMetal,
    lanternGlow,
    map,
    signs,
    crate,
    redFlag,
    tealFlag,
    moonPatch,
    moonDisc,
    outsideGround,
    treeTrunk,
    treeFoliage,
  };
}
