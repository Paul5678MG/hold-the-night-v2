import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { CABIN, SCENE, WINDOW_LABELS, WORLD } from '../config';
import { createRng } from './rng';
import { woodLight } from './woodLight';

export interface RenderMaterials {
  /** All cabin wood: unlit, light baked into vertex colours, grain from a neutral texture. */
  bakedWood: StandardMaterial;
  boards: StandardMaterial[];
  glass: StandardMaterial;
  glassStreak: StandardMaterial;
  metal: StandardMaterial;
  lanternGlow: StandardMaterial;
  lanternFrame: StandardMaterial;
  map: StandardMaterial;
  signs: Record<(typeof WINDOW_LABELS)[number], StandardMaterial>;
  rustFlag: StandardMaterial;
  slateFlag: StandardMaterial;
  moonPatch: StandardMaterial;
  moonDisc: StandardMaterial;
  moonHalo: StandardMaterial;
  outsideGround: StandardMaterial;
  treeTrunk: StandardMaterial;
  treeFoliageLayers: StandardMaterial[];
}

/** Letters of 3 x 5 blocks. */
const GLYPHS: Record<(typeof WINDOW_LABELS)[number], readonly string[]> = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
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

/** A neutral grain: soft bands and lines along the board, a few knots, dark joints. */
function createGrainTexture(scene: Scene): DynamicTexture {
  const width = 1024;
  const height = 512;
  const strips = CABIN.grain.strips;
  const stripHeight = height / strips;
  const random = createRng(CABIN.grain.seed);
  const texture = new DynamicTexture('wood-neutral-grain', { width, height }, scene, true);
  const context = texture.getContext();
  const grey = (value: number): string => {
    const channel = Math.round(Math.max(0, Math.min(1, value)) * 255);
    return `rgb(${channel}, ${channel}, ${channel})`;
  };

  for (let strip = 0; strip < strips; strip += 1) {
    const top = strip * stripHeight;
    context.fillStyle = grey(0.97);
    context.fillRect(0, top, width, stripHeight);
    for (let band = 0; band < 6; band += 1) {
      context.fillStyle = grey(0.9 + random() * 0.1);
      context.fillRect(0, top + random() * stripHeight, width, 3 + random() * 8);
    }
    for (let line = 0; line < 12; line += 1) {
      const y = top + 5 + random() * (stripHeight - 10);
      const amplitude = 0.6 + random() * 2.2;
      const frequency = 0.004 + random() * 0.01;
      const phase = random() * Math.PI * 2;
      context.strokeStyle = grey(random() < 0.7 ? 0.8 : 1);
      context.lineWidth = 0.6 + random() * 1.2;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 16; x <= width; x += 16) {
        context.lineTo(x, y + Math.sin(x * frequency + phase) * amplitude);
      }
      context.stroke();
    }
    const knots = strip % CABIN.grain.knotStride === 0 ? 1 : 0;
    for (let knot = 0; knot < knots; knot += 1) {
      const x = 60 + random() * (width - 120);
      const y = top + stripHeight * (0.3 + random() * 0.4);
      const radius = 4 + random() * 4;
      for (let ring = 2; ring >= 0; ring -= 1) {
        context.fillStyle = grey(CABIN.grain.knotShade[ring % 2] ?? 1);
        context.beginPath();
        context.save();
        context.translate(x, y);
        context.scale(1.6 + ring, 1 + ring * 0.5);
        context.arc(0, 0, radius, 0, Math.PI * 2);
        context.restore();
        context.fill();
      }
    }
    context.fillStyle = grey(0.55);
    context.fillRect(0, top, width, 3);
    context.fillRect(0, top + stripHeight - 3, width, 3);
  }

  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 4;
  texture.update();
  return texture;
}

function createSignTexture(scene: Scene, label: (typeof WINDOW_LABELS)[number]): DynamicTexture {
  const sign = CABIN.sign;
  const width = 144;
  const height = Math.round((width * sign.height) / sign.width);
  const texture = new DynamicTexture(`sign-${label}-texture`, { width, height }, scene);
  const context = texture.getContext();
  const border = 9;
  context.fillStyle = sign.frame;
  context.fillRect(0, 0, width, height);
  context.fillStyle = sign.color;
  context.fillRect(border, border, width - border * 2, height - border * 2);

  const glyph = GLYPHS[label];
  const cell = 22;
  const left = (width - cell * 3) / 2;
  const top = (height - cell * 5) / 2;
  context.fillStyle = sign.letter;
  glyph.forEach((row, rowIndex) => {
    [...row].forEach((pixel, columnIndex) => {
      if (pixel !== '1') return;
      context.fillRect(left + columnIndex * cell, top + rowIndex * cell, cell - 1, cell - 1);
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
  context.fillStyle = CABIN.map.parchment;
  context.fillRect(0, 0, width, height);
  context.fillStyle = CABIN.map.frame;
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

  context.strokeStyle = CABIN.map.trail;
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

/** Unlit diffuse colour for flat props, from the baked wood light at a wall-local point. */
function bakedTint(x: number, y: number, z: number): Color3 {
  const [r, g, b] = woodLight({ x, y, z }, [1, 1, 1]);
  return new Color3(Math.min(1, r), Math.min(1, g), Math.min(1, b));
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
  const bakedWood = new StandardMaterial('cabin-baked-wood-material', scene);
  bakedWood.diffuseTexture = createGrainTexture(scene);
  bakedWood.diffuseColor = Color3.White();
  // Unlit StandardMaterial still needs a light term to show the vertex colors.
  bakedWood.emissiveColor = Color3.White();
  bakedWood.linkEmissiveWithDiffuse = true;
  bakedWood.specularColor = Color3.Black();
  bakedWood.disableLighting = true;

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

  const lanternGlow = colorMaterial(scene, 'lantern-glow-material', CABIN.lantern.body);
  lanternGlow.emissiveColor = Color3.FromHexString(CABIN.lantern.body);
  lanternGlow.disableLighting = true;
  const lanternFrame = colorMaterial(scene, 'lantern-frame-material', CABIN.lantern.frame);

  const innerFace = WORLD.wallPlane - WORLD.structure.wallThickness / 2;
  const map = new StandardMaterial('map-material', scene);
  map.diffuseTexture = createMapTexture(scene);
  map.diffuseColor = bakedTint(CABIN.map.x, CABIN.map.y, innerFace - 0.045);
  map.specularColor = Color3.Black();
  map.disableLighting = true;
  map.emissiveColor = map.diffuseColor.clone();
  map.backFaceCulling = false;

  const signTint = bakedTint(0, CABIN.sign.y, CABIN.sign.z);
  const signs = Object.fromEntries(
    WINDOW_LABELS.map((label) => {
      const material = new StandardMaterial(`sign-${label}-material`, scene);
      material.diffuseTexture = createSignTexture(scene, label);
      material.diffuseColor = signTint;
      material.emissiveColor = Color3.White();
      material.specularColor = Color3.Black();
      material.disableLighting = true;
      return [label, material];
    }),
  ) as RenderMaterials['signs'];

  const [rustColor, slateColor] = CABIN.flags;
  const rustFlag = colorMaterial(scene, 'rust-flag-material', rustColor);
  const slateFlag = colorMaterial(scene, 'slate-flag-material', slateColor);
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

  const moonDisc = colorMaterial(scene, 'moon-disc-material', CABIN.sky.moon.color);
  moonDisc.emissiveColor = Color3.FromHexString(CABIN.sky.moon.color);
  moonDisc.disableLighting = true;
  moonDisc.fogEnabled = false;
  const moonHalo = additiveMaterial(
    scene,
    'moon-halo-material',
    createSoftTexture(scene, 'moon-halo-texture', CABIN.sky.moon.halo, (u, v) => {
      const distance = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
      return (1 - distance) ** 2;
    }),
    CABIN.sky.moon.haloAlpha,
  );
  moonHalo.fogEnabled = false;

  const outsideGround = colorMaterial(scene, 'outside-ground-material', SCENE.palette.ground);
  const treeTrunk = colorMaterial(scene, 'tree-trunk-material', '#1a120c');
  const treeFoliageLayers = SCENE.palette.foliageLayers.map((color, index) => {
    const material = colorMaterial(scene, `tree-foliage-material-${index}`, color);
    material.emissiveColor = Color3.FromHexString(SCENE.palette.foliageEmissive);
    return material;
  });

  const interiorMaterials = [
    bakedWood,
    ...boards,
    glass,
    glassStreak,
    metal,
    lanternGlow,
    lanternFrame,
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
    bakedWood,
    boards,
    glass,
    glassStreak,
    metal,
    lanternGlow,
    lanternFrame,
    map,
    signs,
    rustFlag,
    slateFlag,
    moonPatch,
    moonDisc,
    moonHalo,
    outsideGround,
    treeTrunk,
    treeFoliageLayers,
  };
}
