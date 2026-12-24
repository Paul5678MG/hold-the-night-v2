import { WAVE_COUNT } from './waves';
import { RUN_SECONDS, TICK_RATE } from './world';

export type GameMode = 'sprint' | 'freeMove';

/** The only names a visitor sees for the two modes, on every screen. */
export const MODE_LABELS: Readonly<Record<GameMode, string>> = {
  freeMove: 'FREE MOVE',
  sprint: 'MOUSE ONLY',
};

export interface ModeTiming {
  readonly runSeconds: number;
  readonly runTicks: number;
  readonly blockSeconds: number;
  readonly blockTicks: number;
  /** Spawns are spread over (block - 8) seconds after the preparation. */
  readonly spawnSpanTicks: number;
  readonly startBoards: number;
}

function timing(runSeconds: number, startBoards: number): ModeTiming {
  const blockSeconds = runSeconds / WAVE_COUNT;
  return {
    runSeconds,
    runTicks: runSeconds * TICK_RATE,
    blockSeconds,
    blockTicks: blockSeconds * TICK_RATE,
    spawnSpanTicks: (blockSeconds - 8) * TICK_RATE,
    startBoards,
  };
}

export const MODE_TIMING: Readonly<Record<GameMode, ModeTiming>> = {
  sprint: timing(RUN_SECONDS, 3),
  freeMove: timing(170, 2),
};

export const FREE_MOVE = {
  /** Metres per second, relative to the view. */
  walkSpeed: 3.55,
  /** Largest distance from the centre on each axis. */
  limit: 5.04,
  /** Distance on the floor to the window centre within which boards can be placed. */
  buildRange: 3.5,
  /** Enemies inside stop this far from the player. */
  chaseStop: 1.36,
  /** Enemies inside can hit up to this distance, so moving next to one is not safe. */
  attackReach: 1.65,
  /** A rested enemy hits after this long within reach. */
  windupTicks: 24,
  /** The player cannot get closer than this to an enemy inside. Below the landing gap of 0.84. */
  bodyGap: 0.8,
  /** Light head bob: height in metres and walked metres per footstep. */
  bob: { amplitude: 0.028, stepLength: 1.9 },
} as const;
