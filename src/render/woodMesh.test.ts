import { describe, expect, it } from 'vitest';
import { wallToWorld } from './meshUtils';
import { faceShade, woodLight } from './woodLight';
import { appendWoodPiece, createWoodBuffers } from './woodMesh';

function vertex(values: number[], index: number): [number, number, number] {
  return [values[index * 3] ?? 0, values[index * 3 + 1] ?? 0, values[index * 3 + 2] ?? 0];
}

describe('appendWoodPiece', () => {
  it('splits a long plank into lighting segments without inner end faces', () => {
    const buffers = createWoodBuffers();
    appendWoodPiece(
      buffers,
      { size: { x: 14, y: 0.34, z: 0.11 }, at: { x: 0, y: 1, z: 6.9 }, color: '#855137' },
      0.35,
    );
    expect(buffers.positions.length / 3).toBe(40 * 4 * 4 + 2 * 4);
    expect(buffers.indices.length).toBe((40 * 4 + 2) * 6);
    expect(buffers.colors.length / 4).toBe(buffers.positions.length / 3);
  });

  it('winds every triangle the way Babylon expects for its normal', () => {
    const buffers = createWoodBuffers();
    appendWoodPiece(
      buffers,
      {
        size: { x: 1, y: 0.5, z: 0.3 },
        at: { x: 2, y: 1, z: 6 },
        side: 1,
        rotation: { z: 0.6 },
        color: '#604432',
      },
      0.35,
    );
    for (let index = 0; index < buffers.indices.length; index += 3) {
      const [a, b, c] = [0, 1, 2].map((offset) =>
        vertex(buffers.positions, buffers.indices[index + offset] ?? 0),
      ) as [[number, number, number], [number, number, number], [number, number, number]];
      const normal = vertex(buffers.normals, buffers.indices[index] ?? 0);
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cross = [
        (e1[1] ?? 0) * (e2[2] ?? 0) - (e1[2] ?? 0) * (e2[1] ?? 0),
        (e1[2] ?? 0) * (e2[0] ?? 0) - (e1[0] ?? 0) * (e2[2] ?? 0),
        (e1[0] ?? 0) * (e2[1] ?? 0) - (e1[1] ?? 0) * (e2[0] ?? 0),
      ];
      const dot =
        (cross[0] ?? 0) * normal[0] + (cross[1] ?? 0) * normal[1] + (cross[2] ?? 0) * normal[2];
      expect(dot).toBeLessThan(0);
    }
  });

  it('places pieces on their wall and bakes the wood light into vertex colours', () => {
    const buffers = createWoodBuffers();
    appendWoodPiece(
      buffers,
      { size: { x: 0.2, y: 0.2, z: 0.2 }, at: { x: 1, y: 2, z: 6 }, side: 1, color: '#ff8000' },
      0.35,
    );
    const center = wallToWorld(1, 6, 1);
    const count = buffers.positions.length / 3;
    const sum = { x: 0, y: 0, z: 0 };
    for (let index = 0; index < count; index += 1) {
      const [x, y, z] = vertex(buffers.positions, index);
      sum.x += x;
      sum.y += y;
      sum.z += z;
    }
    expect(sum.x / count).toBeCloseTo(center.x, 10);
    expect(sum.y / count).toBeCloseTo(2, 10);
    expect(sum.z / count).toBeCloseTo(center.z, 10);

    const [x, y, z] = vertex(buffers.positions, 0);
    const [nx, ny, nz] = vertex(buffers.normals, 0);
    const local = wallToWorld(nx, nz, 3);
    const shade = faceShade({ x: local.x, y: ny, z: local.z });
    const expected = woodLight({ x, y, z }, [1, 128 / 255, 0], shade);
    for (let channel = 0; channel < 3; channel += 1) {
      expect(buffers.colors[channel]).toBeCloseTo(expected[channel] ?? 0, 6);
    }
    expect(buffers.colors[3]).toBe(1);
  });
});
