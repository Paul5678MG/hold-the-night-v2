import type { Scene } from '@babylonjs/core/scene';
import { CABIN, WINDOW_COUNT, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { createRng } from './rng';
import { lanternFlicker } from './woodLight';
import type { Point3 } from './woodLight';
import { WoodBuilder } from './woodMesh';
import type { WoodPiece } from './woodMesh';

export interface CabinView {
  /** Lantern flicker from the render time in seconds. */
  update(seconds: number): void;
}

const HALF = WORLD.cabinSize / 2;
const INNER_FACE = WORLD.wallPlane - WORLD.structure.wallThickness / 2;
const VERTICAL = Math.PI / 2;

type AddPiece = (piece: WoodPiece) => void;

function pick<T>(list: readonly T[], index: number): T {
  const value = list[((index % list.length) + list.length) % list.length];
  if (value === undefined) throw new RangeError(`Empty colour list at ${index}`);
  return value;
}

/** Darker towards the posts and under the top beam. */
function wallShade(local: Point3): number {
  const shading = CABIN.shading;
  const halfPost = CABIN.posts.width / 2;
  let nearest = Number.POSITIVE_INFINITY;
  for (const x of CABIN.posts.x) {
    nearest = Math.min(nearest, Math.max(0, Math.abs(Math.abs(local.x) - x) - halfPost));
  }
  const post = 1 - shading.postDarken * Math.exp(-nearest / shading.postReach);
  const below = Math.max(0, shading.beamBottom - local.y);
  const beam = 1 - shading.beamDarken * Math.exp(-below / shading.beamReach);
  return post * beam;
}

function addWalls(add: AddPiece, random: () => number): void {
  const planks = CABIN.wallPlanks;
  const opening = WORLD.opening;
  const plankZ = INNER_FACE + planks.depth / 2;
  const backingZ = INNER_FACE + planks.depth + CABIN.backing.depth / 2;
  const strips = CABIN.grain.strips;

  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (let row = 0; row < planks.rows; row += 1) {
      const bottom = row * planks.height + planks.gap / 2;
      const top = Math.min(bottom + planks.height - planks.gap, WORLD.ceilingHeight);
      if (top <= bottom) continue;
      const overlapsOpening = bottom < opening.top && top > opening.sill;
      const spans = overlapsOpening
        ? [
            { low: -HALF, high: -opening.halfWidth },
            { low: opening.halfWidth, high: HALF },
          ]
        : [{ low: -HALF, high: HALF }];
      const color = pick(planks.colors, Math.floor(random() * planks.colors.length));
      const strip = Math.floor(random() * strips);
      const grainOffset = random();
      for (const span of spans) {
        add({
          size: { x: span.high - span.low, y: top - bottom, z: planks.depth },
          at: { x: (span.low + span.high) / 2, y: (bottom + top) / 2, z: plankZ },
          side,
          color,
          strip,
          grainOffset: grainOffset + (span.low + HALF) / CABIN.grain.textureMeters,
          shade: wallShade,
        });
      }
    }

    for (const piece of [
      { low: -HALF, high: HALF, bottom: 0, top: opening.sill },
      { low: -HALF, high: HALF, bottom: opening.top, top: WORLD.ceilingHeight },
      { low: -HALF, high: -opening.halfWidth, bottom: opening.sill, top: opening.top },
      { low: opening.halfWidth, high: HALF, bottom: opening.sill, top: opening.top },
    ]) {
      add({
        size: { x: piece.high - piece.low, y: piece.top - piece.bottom, z: CABIN.backing.depth },
        at: { x: (piece.low + piece.high) / 2, y: (piece.bottom + piece.top) / 2, z: backingZ },
        side,
        color: CABIN.backing.color,
      });
    }
  }
}

function addFloorAndCeiling(add: AddPiece, random: () => number): void {
  const floor = CABIN.floor;
  const columns = Math.round(WORLD.cabinSize / floor.plankWidth);
  for (let column = 0; column < columns; column += 1) {
    add({
      size: { x: WORLD.cabinSize, y: floor.thickness, z: floor.plankWidth - floor.gap },
      at: { x: 0, y: -floor.thickness / 2, z: -HALF + floor.plankWidth * (column + 0.5) },
      side: 1,
      color: pick(floor.colors, column),
      strip: Math.floor(random() * CABIN.grain.strips),
      grainOffset: random(),
    });
  }

  const ceiling = CABIN.ceiling;
  const rowDepth = WORLD.cabinSize / ceiling.rows;
  for (let row = 0; row < ceiling.rows; row += 1) {
    add({
      size: { x: WORLD.cabinSize, y: ceiling.thickness, z: rowDepth - floor.gap },
      at: {
        x: 0,
        y: WORLD.ceilingHeight + ceiling.thickness / 2,
        z: -HALF + rowDepth * (row + 0.5),
      },
      color: ceiling.color,
      strip: Math.floor(random() * CABIN.grain.strips),
      grainOffset: random(),
    });
  }
  for (const z of ceiling.joists) {
    add({
      size: { x: WORLD.cabinSize, y: ceiling.joistSize, z: ceiling.joistSize },
      at: { x: 0, y: WORLD.ceilingHeight - ceiling.joistSize / 2, z },
      color: CABIN.beams.color,
      strip: Math.floor(random() * CABIN.grain.strips),
    });
  }
}

function addFrame(add: AddPiece, random: () => number): void {
  const posts = CABIN.posts;
  const beams = CABIN.beams;
  const braces = CABIN.braces;
  const strip = (): number => Math.floor(random() * CABIN.grain.strips);

  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (const sign of [-1, 1]) {
      for (const postX of posts.x) {
        const x = sign * postX;
        add({
          size: { x: posts.height, y: posts.width, z: posts.depth },
          at: { x, y: posts.height / 2, z: INNER_FACE - posts.depth / 2 },
          side,
          rotation: { z: VERTICAL },
          color: posts.color,
          strip: strip(),
          grainOffset: random(),
        });
        add({
          size: { x: posts.height, y: posts.edgeWidth, z: 0.02 },
          at: {
            x: x - posts.width / 2 + posts.edgeWidth / 2,
            y: posts.height / 2,
            z: INNER_FACE - posts.depth - 0.01,
          },
          side,
          rotation: { z: VERTICAL },
          color: posts.edgeColor,
          strip: strip(),
        });
        for (const y of posts.bandY) {
          add({
            size: { x: posts.width + 0.02, y: posts.bandHeight, z: posts.depth + 0.04 },
            at: { x, y, z: INNER_FACE - posts.depth / 2 - 0.01 },
            side,
            color: posts.bandColor,
          });
        }
      }

      for (const brace of braces.list) {
        const dx = sign * (brace.to.x - brace.from.x);
        const dy = brace.to.y - brace.from.y;
        add({
          size: { x: Math.hypot(dx, dy), y: braces.width, z: braces.depth },
          at: {
            x: (sign * (brace.from.x + brace.to.x)) / 2,
            y: (brace.from.y + brace.to.y) / 2,
            z: INNER_FACE - braces.depth / 2,
          },
          side,
          rotation: { z: Math.atan2(dy, dx) },
          color: braces.color,
          strip: strip(),
          grainOffset: random(),
        });
      }
    }

    for (const y of beams.y) {
      add({
        size: { x: WORLD.cabinSize, y: beams.height, z: beams.depth },
        at: { x: 0, y, z: INNER_FACE - beams.depth / 2 },
        side,
        color: beams.color,
        strip: strip(),
        grainOffset: random(),
      });
    }
  }
}

function addWindowTrim(add: AddPiece, random: () => number): void {
  const trim = CABIN.windowTrim;
  const opening = WORLD.opening;
  const frame = WORLD.windowFrame;
  const frontZ = INNER_FACE - 0.02 - trim.depth / 2;
  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (const [y, stripY] of [
      [opening.top + trim.height / 2, opening.top + trim.height - trim.stripHeight / 2],
      [opening.sill - trim.height / 2, opening.sill - trim.stripHeight / 2],
    ] as const) {
      add({
        size: { x: trim.width, y: trim.height, z: trim.depth },
        at: { x: 0, y, z: frontZ + trim.depth / 2 },
        side,
        color: trim.color,
        strip: Math.floor(random() * CABIN.grain.strips),
        grainOffset: random(),
      });
      add({
        size: { x: trim.stripWidth, y: trim.stripHeight, z: 0.02 },
        at: { x: 0, y: stripY, z: frontZ - 0.01 },
        side,
        color: trim.stripColor,
      });
    }
    for (const sign of [-1, 1]) {
      add({
        size: { x: opening.top - opening.sill, y: frame.width, z: frame.depth },
        at: {
          x: sign * (opening.halfWidth + frame.width / 2),
          y: (opening.top + opening.sill) / 2,
          z: INNER_FACE - frame.depth / 2,
        },
        side,
        rotation: { z: VERTICAL },
        color: trim.color,
        strip: Math.floor(random() * CABIN.grain.strips),
      });
    }
  }
}

function addCrates(add: AddPiece): void {
  const crates = CABIN.crates;
  const size = crates.size;
  const bar = crates.frame;
  const edge = size / 2 - bar / 2 + 0.01;
  const barLength = size + 0.02;
  const face = size / 2 + 0.01;
  const diagonal = (size - bar * 2) * Math.SQRT2;
  const quarter = Math.PI / 4;

  for (const stack of crates.stacks) {
    const at = (x: number, y: number, z: number): Point3 => ({
      x: stack.x + x,
      y: stack.y + y,
      z: crates.z + z,
    });
    const part = (piece: Omit<WoodPiece, 'side'>): void => add({ ...piece, side: crates.side });
    part({ size: { x: size, y: size, z: size }, at: at(0, 0, 0), color: crates.color, strip: 2 });
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        const frame = { color: crates.frameColor, strip: 5 };
        part({
          size: { x: barLength, y: bar, z: bar },
          at: at(0, a * edge, b * edge),
          ...frame,
        });
        part({
          size: { x: barLength, y: bar, z: bar },
          at: at(a * edge, 0, b * edge),
          rotation: { z: VERTICAL },
          ...frame,
        });
        part({
          size: { x: barLength, y: bar, z: bar },
          at: at(a * edge, b * edge, 0),
          rotation: { y: VERTICAL },
          ...frame,
        });
      }
    }
    const brace = { color: crates.frameColor, strip: 6 };
    part({
      size: { x: diagonal, y: bar, z: 0.02 },
      at: at(0, 0, -face),
      rotation: { z: quarter },
      ...brace,
    });
    for (const sign of [-1, 1]) {
      part({
        size: { x: diagonal, y: bar, z: 0.02 },
        at: at(sign * face, 0, 0),
        rotation: { z: sign * quarter, y: VERTICAL },
        ...brace,
      });
    }
    part({
      size: { x: diagonal, y: 0.02, z: bar },
      at: at(0, face, 0),
      rotation: { y: quarter },
      ...brace,
    });
  }
}

function addDoors(add: AddPiece, random: () => number): void {
  const door = CABIN.door;
  const bottom = CABIN.beams.height;
  const frontZ = INNER_FACE - CABIN.beams.depth - 0.09;
  const plankZ = frontZ + door.thickness / 2;
  const count = 8;
  const plankWidth = door.width / count;
  const left = door.x - door.width / 2;
  const right = door.x + door.width / 2;

  for (const side of door.sides) {
    for (let plank = 0; plank < count; plank += 1) {
      add({
        size: { x: door.height, y: plankWidth - 0.012, z: door.thickness },
        at: { x: left + plankWidth * (plank + 0.5), y: bottom + door.height / 2, z: plankZ },
        side,
        rotation: { z: VERTICAL },
        color: pick(door.planks, plank),
        strip: Math.floor(random() * CABIN.grain.strips),
        grainOffset: random(),
      });
    }
    add({
      size: { x: door.width + 0.3, y: 0.22, z: 0.2 },
      at: { x: door.x, y: bottom + door.height + 0.11, z: frontZ + 0.06 },
      side,
      color: CABIN.posts.color,
    });
    const low = bottom + 0.45;
    const high = bottom + door.height - 0.45;
    for (const [index, [fromY, toY]] of [
      [low, high],
      [high, low],
    ].entries()) {
      const dx = door.width - 0.36;
      const dy = (toY ?? 0) - (fromY ?? 0);
      add({
        size: { x: Math.hypot(dx, dy), y: door.boardWidth, z: 0.06 },
        at: {
          x: door.x,
          y: ((fromY ?? 0) + (toY ?? 0)) / 2,
          z: frontZ - 0.03 - index * 0.06,
        },
        side,
        rotation: { z: Math.atan2(dy, dx) },
        color: door.boards,
        strip: Math.floor(random() * CABIN.grain.strips),
      });
    }
    for (const y of [bottom + 0.55, bottom + door.height - 0.55]) {
      for (const x of [left + 0.42, right - 0.42]) {
        add({
          size: { x: 0.62, y: 0.1, z: 0.03 },
          at: { x, y, z: frontZ - 0.015 },
          side,
          color: door.iron,
        });
      }
    }
  }
}

function addShelves(add: AddPiece, random: () => number): void {
  const props = WORLD.props;
  const shelfX = WORLD.cabinSize * props.shelfOffset;
  const shelfZ = INNER_FACE - props.shelfDepth / 2;
  const boxes = CABIN.shelves.boxes;
  const boxStep = props.shelfWidth / boxes.perShelf;
  for (const side of CABIN.shelves.sides) {
    for (const sign of [-1, 1]) {
      for (const y of props.shelfLevels) {
        add({
          size: { x: props.shelfWidth, y: props.shelfHeight, z: props.shelfDepth },
          at: { x: sign * shelfX, y, z: shelfZ },
          side,
          color: CABIN.shelves.color,
          strip: Math.floor(random() * CABIN.grain.strips),
          grainOffset: random(),
        });
        for (let box = 0; box < boxes.perShelf; box += 1) {
          const height = boxes.minHeight + random() * (boxes.maxHeight - boxes.minHeight);
          add({
            size: { x: boxes.width, y: height, z: boxes.depth },
            at: {
              x: sign * shelfX + boxStep * (box + 0.5) - props.shelfWidth / 2,
              y: y + props.shelfHeight / 2 + height / 2,
              z: shelfZ,
            },
            side,
            color: pick(boxes.colors, Math.floor(random() * boxes.colors.length)),
            strip: Math.floor(random() * CABIN.grain.strips),
            grainOffset: random(),
          });
        }
      }
      for (const supportSign of [-1, 1]) {
        add({
          size: {
            x: props.shelfSupportHeight,
            y: props.shelfHeight,
            z: props.shelfDepth * 0.86,
          },
          at: {
            x: sign * shelfX + supportSign * props.shelfWidth * props.shelfSupportOffset,
            y: props.shelfSupportCenterY,
            z: shelfZ,
          },
          side,
          rotation: { z: VERTICAL },
          color: CABIN.shelves.color,
          strip: Math.floor(random() * CABIN.grain.strips),
        });
      }
    }
  }
}

function addMapFrames(add: AddPiece): void {
  const map = CABIN.map;
  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    add({
      size: { x: map.width, y: map.height, z: 0.04 },
      at: { x: map.x, y: map.y, z: INNER_FACE - 0.02 },
      side,
      color: map.frame,
      strip: 3,
    });
  }
}

export function createCabin(scene: Scene, materials: RenderMaterials): CabinView {
  const random = createRng(CABIN.grain.seed);
  const builder = new WoodBuilder();
  const add: AddPiece = (piece) => builder.add(piece);
  addWalls(add, random);
  addFloorAndCeiling(add, random);
  addFrame(add, random);
  addWindowTrim(add, random);
  addCrates(add);
  addDoors(add, random);
  addShelves(add, random);
  addMapFrames(add);
  builder.build(scene, 'cabin-baked-wood', materials.bakedWood);

  return {
    update: (seconds) => {
      const light = lanternFlicker(seconds);
      materials.bakedWood.diffuseColor.set(light, light, light);
    },
  };
}
