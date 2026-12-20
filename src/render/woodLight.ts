import { CABIN, WINDOW_COUNT } from '../config';

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export type Rgb = readonly [number, number, number];

const LIGHT = CABIN.light;

/** World point to the wall-local frame of `side` (inverse of `wallToWorld`). */
export function worldToWall(point: Point3, side: number): Point3 {
  const yaw = (side * Math.PI) / 2;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: point.x * cos - point.z * sin, y: point.y, z: point.x * sin + point.z * cos };
}

function distanceSquared(a: Point3, b: Point3): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

/** G = 1 / (0.42 + 0.45 d²), d measured from the lantern glow point of one wall. */
export function lanternFalloff(local: Point3): number {
  const d2 = distanceSquared(local, LIGHT.lanternPoint);
  return 1 / (LIGHT.falloff.constant + LIGHT.falloff.quadratic * d2);
}

/**
 * The LOOK.md wood light, summed over the four walls:
 * colour x (base + lantern x G + moon / (1 + m²)) x shade + warm x G².
 */
export function woodLight(world: Point3, color: Rgb, shade = 1): Rgb {
  let lanternSum = 0;
  let moonSum = 0;
  let warmSum = 0;
  for (let side = 0; side < WINDOW_COUNT; side += 1) {
    const local = worldToWall(world, side);
    const g = lanternFalloff(local);
    lanternSum += g;
    warmSum += g * g;
    moonSum += 1 / (1 + distanceSquared(local, LIGHT.moonPoint));
  }
  const channel = (index: 0 | 1 | 2): number =>
    color[index] *
      (LIGHT.base[index] + LIGHT.lantern[index] * lanternSum + LIGHT.moon[index] * moonSum) *
      shade +
    LIGHT.warm[index] * warmSum;
  return [channel(0), channel(1), channel(2)];
}

/** Darkening by face direction, from a normal in the wall-local frame. */
export function faceShade(normal: Point3): number {
  const shades = CABIN.faceShade;
  if (normal.y > 0.7) return shades.up;
  if (normal.y < -0.7) return shades.down;
  if (normal.z < -0.7) return shades.room;
  if (normal.z > 0.7) return shades.back;
  return shades.side;
}

/** Light multiplier between 1 - flicker and 1, from the render time in seconds. */
export function lanternFlicker(seconds: number): number {
  const wave = Math.sin(seconds * 13.1) * 0.5 + Math.sin(seconds * 7.7 + 1.3) * 0.3;
  const noise = Math.sin(seconds * 23.3 + 0.4) * 0.2;
  const amount = (wave + noise + 1) / 2;
  return 1 - LIGHT.flicker * Math.max(0, Math.min(1, amount));
}

export function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}
