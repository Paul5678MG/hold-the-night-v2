import { PLAYER, WINDOW_LABELS } from '../config';
import { WORLD } from '../config';
import type { WindowId } from '../simulation/types';

const FULL_TURN = Math.PI * 2;
const WINDOW_IDS: readonly WindowId[] = [0, 1, 2, 3];

export interface LookState {
  yaw: number;
  pitch: number;
}

export function applyLook(
  state: LookState,
  dx: number,
  dy: number,
  sensitivity: number,
): LookState {
  const rawYaw = state.yaw + dx * sensitivity;
  const yaw = ((rawYaw % FULL_TURN) + FULL_TURN) % FULL_TURN;
  const pitch = Math.max(
    -PLAYER.pitchLimit,
    Math.min(PLAYER.pitchLimit, state.pitch + dy * sensitivity),
  );

  return { yaw, pitch };
}

export function windowYaw(index: number): number {
  return (index * Math.PI) / 2;
}

export function lookedWindow(yaw: number, pitch: number): WindowId | null {
  for (const [index, sideYaw] of WINDOW_IDS.entries()) {
    const normal =
      Math.sin(yaw) * Math.sin(sideYaw * (Math.PI / 2)) +
      Math.cos(yaw) * Math.cos(sideYaw * (Math.PI / 2));
    if (normal <= 0) continue;

    const tangent =
      Math.sin(yaw) * Math.cos(sideYaw * (Math.PI / 2)) -
      Math.cos(yaw) * Math.sin(sideYaw * (Math.PI / 2));
    const hitX = (WORLD.wallPlane * tangent) / normal;
    const hitY = PLAYER.eyeHeight - (WORLD.wallPlane * Math.tan(pitch)) / normal;
    const withinWidth = Math.abs(hitX) <= WORLD.opening.halfWidth + 1e-6;
    const withinHeight = hitY >= WORLD.opening.sill - 1e-6 && hitY <= WORLD.opening.top + 1e-6;
    if (withinWidth && withinHeight) return WINDOW_IDS[index] ?? null;
  }
  return null;
}

export function parseView(search: string): number | null {
  const view = new URLSearchParams(search).get('view')?.toUpperCase();
  const index = WINDOW_LABELS.findIndex((label) => label === view);
  return index < 0 ? null : index;
}
