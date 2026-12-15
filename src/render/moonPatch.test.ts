import { describe, expect, it } from 'vitest';
import { WORLD } from '../config';
import { moonPatchQuads } from './moonPatch';

const moonDirection = { x: 0.18, y: -0.72, z: -1 };

describe('moonPatchQuads', () => {
  it('projects one floor quad for each clear opening interval', () => {
    const quads = moonPatchQuads(moonDirection, WORLD.opening, WORLD.boards, 3, WORLD.wallPlane);

    expect(quads).toHaveLength(4);
    expect(quads.flatMap((quad) => quad.vertices).every((point) => point.y === 0)).toBe(true);
  });

  it('recomputes the number of floor gaps for the visible-board count', () => {
    expect(
      moonPatchQuads(moonDirection, WORLD.opening, WORLD.boards, 0, WORLD.wallPlane),
    ).toHaveLength(1);
    expect(
      moonPatchQuads(moonDirection, WORLD.opening, WORLD.boards, 1, WORLD.wallPlane),
    ).toHaveLength(2);
    expect(
      moonPatchQuads(moonDirection, WORLD.opening, WORLD.boards, 2, WORLD.wallPlane),
    ).toHaveLength(3);
  });

  it('returns no floor patches when moonlight points away from the floor or window', () => {
    expect(
      moonPatchQuads({ x: 0, y: 1, z: -1 }, WORLD.opening, WORLD.boards, 3, WORLD.wallPlane),
    ).toEqual([]);
    expect(
      moonPatchQuads({ x: 0, y: -1, z: 1 }, WORLD.opening, WORLD.boards, 3, WORLD.wallPlane),
    ).toEqual([]);
  });
});
