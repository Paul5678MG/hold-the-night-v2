import { describe, expect, it } from 'vitest';
import { wallToWorld } from './meshUtils';
import { faceShade, lanternFlicker, lanternFalloff, woodLight, worldToWall } from './woodLight';

describe('worldToWall', () => {
  it('undoes the wall rotation of every side', () => {
    for (let side = 0; side < 4; side += 1) {
      const world = wallToWorld(2.36, 6.12, side);
      const local = worldToWall({ x: world.x, y: 2.34, z: world.z }, side);
      expect(local.x).toBeCloseTo(2.36, 10);
      expect(local.y).toBe(2.34);
      expect(local.z).toBeCloseTo(6.12, 10);
    }
  });
});

describe('lanternFalloff', () => {
  it('is 1 / (0.42 + 0.45 d²) around (2.36, 2.34, 6.12)', () => {
    expect(lanternFalloff({ x: 2.36, y: 2.34, z: 6.12 })).toBeCloseTo(1 / 0.42, 10);
    expect(lanternFalloff({ x: 2.36, y: 3.34, z: 6.12 })).toBeCloseTo(1 / 0.87, 10);
  });
});

describe('woodLight', () => {
  it('applies the LOOK.md formula from all four walls at the room centre', () => {
    const d2 = 2.36 ** 2 + (2.34 - 1.65) ** 2 + 6.12 ** 2;
    const m2 = (2.3 - 1.65) ** 2 + 6.6 ** 2;
    const g = 1 / (0.42 + 0.45 * d2);
    const moon = 1 / (1 + m2);
    const color = [0.52, 0.32, 0.22] as const;
    const base = [0.42, 0.47, 0.62];
    const lantern = [1.65, 0.84, 0.29];
    const sky = [0.22, 0.53, 0.87];
    const warm = [0.25, 0.092, 0.008];
    const result = woodLight({ x: 0, y: 1.65, z: 0 }, color);
    for (let channel = 0; channel < 3; channel += 1) {
      const factor =
        (base[channel] ?? 0) + 4 * ((lantern[channel] ?? 0) * g + (sky[channel] ?? 0) * moon);
      const expected = (color[channel] ?? 0) * factor + 4 * (warm[channel] ?? 0) * g * g;
      expect(result[channel]).toBeCloseTo(expected, 10);
    }
  });

  it('turns wood next to a lantern orange and keeps far wood cold and dark', () => {
    const brown = [0.52, 0.32, 0.22] as const;
    const near = woodLight({ x: 2.36, y: 2.34, z: 6.89 }, brown);
    const far = woodLight({ x: -5, y: 2, z: 6.89 }, brown);
    expect(near[0]).toBeGreaterThan(1);
    expect(near[0]).toBeGreaterThan(near[1] * 2);
    expect(far[0]).toBeLessThan(0.4);
    expect(far[0]).toBeLessThan(near[0] / 3);
  });

  it('shades the colour term but not the warm additive term', () => {
    const point = { x: 2.36, y: 2.34, z: 6.5 };
    const black = woodLight(point, [0, 0, 0]);
    const shadedBlack = woodLight(point, [0, 0, 0], 0.5);
    expect(shadedBlack).toEqual(black);
    const full = woodLight(point, [0.5, 0.5, 0.5]);
    const half = woodLight(point, [0.5, 0.5, 0.5], 0.5);
    for (let channel = 0; channel < 3; channel += 1) {
      const term = (full[channel] ?? 0) - (black[channel] ?? 0);
      expect((half[channel] ?? 0) - (black[channel] ?? 0)).toBeCloseTo(term / 2, 10);
    }
  });

  it('is the same on every wall at the same wall-local point', () => {
    const reference = woodLight({ x: 1, y: 2, z: 6.8 }, [0.5, 0.4, 0.3]);
    for (let side = 1; side < 4; side += 1) {
      const world = wallToWorld(1, 6.8, side);
      const result = woodLight({ x: world.x, y: 2, z: world.z }, [0.5, 0.4, 0.3]);
      result.forEach((value, channel) => expect(value).toBeCloseTo(reference[channel] ?? 0, 10));
    }
  });
});

describe('faceShade', () => {
  it('keeps faces towards the room and up at full light and darkens the others', () => {
    expect(faceShade({ x: 0, y: 0, z: -1 })).toBe(1);
    expect(faceShade({ x: 0, y: 1, z: 0 })).toBe(1);
    expect(faceShade({ x: 1, y: 0, z: 0 })).toBeLessThan(1);
    expect(faceShade({ x: 0, y: -1, z: 0 })).toBeLessThan(faceShade({ x: 1, y: 0, z: 0 }));
  });
});

describe('lanternFlicker', () => {
  it('stays within about 3 % below full light', () => {
    for (let time = 0; time < 20; time += 0.137) {
      const value = lanternFlicker(time);
      expect(value).toBeLessThanOrEqual(1);
      expect(value).toBeGreaterThanOrEqual(0.97);
    }
  });
});
