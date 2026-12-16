import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { SCENE, WINDOW_COUNT, WORLD } from '../config';
import type { RenderMaterials } from './materials';
import { createBeamBetween, createPlank, mergeMeshes } from './meshUtils';
import { createRng } from './rng';

interface Span {
  low: number;
  high: number;
}

const HALF = WORLD.cabinSize / 2;
const INNER_FACE = WORLD.wallPlane - WORLD.structure.wallThickness / 2;

function fillSpan(
  span: Span,
  random: () => number,
  minLength: number,
  maxLength: number,
  place: (center: number, length: number) => void,
): void {
  const gap = SCENE.walls.seamGap;
  let cursor = span.low;
  let first = true;
  while (cursor < span.high - 0.05) {
    const wanted = minLength + random() * (maxLength - minLength);
    const length = Math.min(first ? wanted * (0.35 + random() * 0.65) : wanted, span.high - cursor);
    place(cursor + length / 2, Math.max(0.05, length - gap));
    cursor += length;
    first = false;
  }
}

function addWalls(scene: Scene, materials: RenderMaterials, random: () => number): void {
  const planks: Mesh[] = [];
  const backing: Mesh[] = [];
  const rows = WORLD.structure.plankRows;
  const plankHeight = WORLD.ceilingHeight / rows;
  const opening = WORLD.opening;
  const plankZ = INNER_FACE + SCENE.walls.plankDepth / 2;
  const backingZ = INNER_FACE + SCENE.walls.plankDepth + SCENE.walls.backingDepth / 2;

  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    for (let row = 0; row < rows; row += 1) {
      const bottom = row * plankHeight;
      const overlapsOpening = bottom < opening.top && bottom + plankHeight > opening.sill;
      const spans: Span[] = overlapsOpening
        ? [
            { low: -HALF, high: -opening.halfWidth },
            { low: opening.halfWidth, high: HALF },
          ]
        : [{ low: -HALF, high: HALF }];
      for (const span of spans) {
        fillSpan(span, random, SCENE.walls.minSegment, SCENE.walls.maxSegment, (x, length) => {
          planks.push(
            createPlank(
              scene,
              `wall-plank-${side}-${row}`,
              {
                length,
                height: plankHeight - WORLD.structure.plankGap,
                depth: SCENE.walls.plankDepth,
                x,
                y: bottom + plankHeight / 2,
                z: plankZ,
                side,
              },
              random,
            ),
          );
        });
      }
    }

    const backingPieces = [
      { low: -HALF, high: HALF, bottom: 0, top: opening.sill },
      { low: -HALF, high: HALF, bottom: opening.top, top: WORLD.ceilingHeight },
      { low: -HALF, high: -opening.halfWidth, bottom: opening.sill, top: opening.top },
      { low: opening.halfWidth, high: HALF, bottom: opening.sill, top: opening.top },
    ];
    for (const [index, piece] of backingPieces.entries()) {
      backing.push(
        createPlank(
          scene,
          `wall-backing-${side}-${index}`,
          {
            length: piece.high - piece.low,
            height: piece.top - piece.bottom,
            depth: SCENE.walls.backingDepth,
            x: (piece.low + piece.high) / 2,
            y: (piece.bottom + piece.top) / 2,
            z: backingZ,
            side,
          },
          random,
        ),
      );
    }
  }

  mergeMeshes('cabin-wall-planks', planks, materials.wood).freezeWorldMatrix();
  mergeMeshes('cabin-wall-backing', backing, materials.backing).freezeWorldMatrix();
}

function addFloorAndCeiling(scene: Scene, materials: RenderMaterials, random: () => number): void {
  const floorPlanks: Mesh[] = [];
  const columns = Math.round(WORLD.cabinSize / SCENE.walls.floorPlankWidth);
  const columnWidth = WORLD.cabinSize / columns;
  const thickness = WORLD.structure.floorThickness;
  for (let column = 0; column < columns; column += 1) {
    const x = -HALF + columnWidth * (column + 0.5);
    fillSpan(
      { low: -HALF, high: HALF },
      random,
      SCENE.walls.floorMinSegment,
      SCENE.walls.floorMaxSegment,
      (z, length) => {
        floorPlanks.push(
          createPlank(
            scene,
            `floor-plank-${column}`,
            {
              length,
              height: thickness,
              depth: columnWidth - WORLD.structure.plankGap,
              x: -z,
              y: -thickness / 2,
              z: x,
              side: 1,
            },
            random,
          ),
        );
      },
    );
  }
  mergeMeshes('cabin-floor-planks', floorPlanks, materials.floor).freezeWorldMatrix();

  const ceilingPlanks: Mesh[] = [];
  const ceilingRows = WORLD.structure.floorPlankCount;
  const rowDepth = WORLD.cabinSize / ceilingRows;
  for (let row = 0; row < ceilingRows; row += 1) {
    ceilingPlanks.push(
      createPlank(
        scene,
        `ceiling-plank-${row}`,
        {
          length: WORLD.cabinSize,
          height: WORLD.structure.ceilingThickness,
          depth: rowDepth - WORLD.structure.plankGap,
          x: 0,
          y: WORLD.ceilingHeight + WORLD.structure.ceilingThickness / 2,
          z: -HALF + rowDepth * (row + 0.5),
        },
        random,
      ),
    );
  }
  mergeMeshes('cabin-ceiling-planks', ceilingPlanks, materials.ceiling).freezeWorldMatrix();
}

function addStructure(scene: Scene, materials: RenderMaterials, random: () => number): void {
  const parts: Mesh[] = [];
  const structure = SCENE.structure;
  const height = WORLD.ceilingHeight;
  const vertical = Math.PI / 2;

  const corner = structure.cornerPostSize;
  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    parts.push(
      createPlank(
        scene,
        `corner-post-${side}`,
        {
          length: height,
          height: corner,
          depth: corner,
          x: HALF - corner / 2,
          y: height / 2,
          z: INNER_FACE - corner / 2 + WORLD.structure.wallThickness / 2,
          side,
          roll: vertical,
        },
        random,
      ),
    );

    for (const sign of [-1, 1]) {
      for (const [name, x, size] of [
        ['window-post', structure.windowPostX, structure.windowPostSize],
        ['outer-post', structure.outerPostX, structure.outerPostSize],
      ] as const) {
        parts.push(
          createPlank(
            scene,
            `${name}-${side}-${sign}`,
            {
              length: height,
              height: size,
              depth: size,
              x: sign * x,
              y: height / 2,
              z: INNER_FACE - size / 2,
              side,
              roll: vertical,
            },
            random,
          ),
        );
      }

      for (const [index, brace] of structure.braces.entries()) {
        parts.push(
          createBeamBetween(
            scene,
            `wall-brace-${side}-${sign}-${index}`,
            { x: sign * brace.from.x, y: brace.from.y },
            { x: sign * brace.to.x, y: brace.to.y },
            structure.braceWidth,
            structure.braceDepth,
            INNER_FACE - structure.braceDepth / 2,
            side,
            random,
          ),
        );
      }
    }

    const beamSize = WORLD.structure.beamHeight;
    for (const [name, y, beamHeight, depth] of [
      ['top-plate', height - beamSize / 2, beamSize, beamSize],
      ['sole-plate', beamSize / 2, beamSize, beamSize],
      ['mid-beam', structure.midBeamY, structure.midBeamHeight, structure.midBeamDepth],
    ] as const) {
      parts.push(
        createPlank(
          scene,
          `${name}-${side}`,
          {
            length: WORLD.cabinSize,
            height: beamHeight,
            depth,
            x: 0,
            y,
            z: INNER_FACE - depth / 2,
            side,
          },
          random,
        ),
      );
    }
  }

  const joist = SCENE.walls.joistSize;
  for (const [index, z] of SCENE.walls.ceilingJoists.entries()) {
    parts.push(
      createPlank(
        scene,
        `ceiling-joist-${index}`,
        {
          length: WORLD.cabinSize,
          height: joist,
          depth: joist,
          x: 0,
          y: height - joist / 2,
          z,
        },
        random,
      ),
    );
  }

  mergeMeshes('cabin-posts-beams-and-braces', parts, materials.beam).freezeWorldMatrix();
}

export function createCabin(scene: Scene, materials: RenderMaterials): void {
  const random = createRng(SCENE.wood.seed + 1);
  addWalls(scene, materials, random);
  addFloorAndCeiling(scene, materials, random);
  addStructure(scene, materials, random);
}
