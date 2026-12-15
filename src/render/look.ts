import { PLAYER, WINDOW_LABELS } from '../config';

const FULL_TURN = Math.PI * 2;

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

export function parseView(search: string): number | null {
  const view = new URLSearchParams(search).get('view')?.toUpperCase();
  const index = WINDOW_LABELS.findIndex((label) => label === view);
  return index < 0 ? null : index;
}
