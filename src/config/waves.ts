import { RUN_SECONDS, TICK_RATE } from './world';

export interface WaveComposition {
  readonly walker: number;
  readonly runner: number;
  readonly brute: number;
}

export const WAVE_COUNT = 5;
export const BLOCK_SECONDS = RUN_SECONDS / WAVE_COUNT;
export const BLOCK_TICKS = BLOCK_SECONDS * TICK_RATE;
export const PREP_SECONDS = 5;
export const PREP_TICKS = PREP_SECONDS * TICK_RATE;

/** Spawns are spread over (27 - 8) seconds after the preparation, as written in the spec. */
export const SPAWN_SPAN_TICKS = (BLOCK_SECONDS - 8) * TICK_RATE;

export const MAX_ALIVE = 24;

export const WAVES = {
  composition: [
    { walker: 8, runner: 0, brute: 0 },
    { walker: 8, runner: 4, brute: 0 },
    { walker: 9, runner: 5, brute: 2 },
    { walker: 10, runner: 7, brute: 3 },
    { walker: 10, runner: 9, brute: 5 },
  ] as readonly WaveComposition[],
  windowStep: 2,
  windowGroup: 4,
} as const;
