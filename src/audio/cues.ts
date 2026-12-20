import { AUDIO } from '../config';
import type { SoundCue } from '../config';
import { windowYaw } from '../render/look';
import { windowCenter } from '../simulation/geometry';
import type { GameEvent, WindowId } from '../simulation/types';

interface FloorPosition {
  readonly x: number;
  readonly z: number;
}

function bearingToWindow(window: WindowId, from: FloorPosition): number {
  const centre = windowCenter(window);
  return Math.atan2(centre.x - from.x, centre.z - from.z);
}

export interface CueRequest {
  readonly cue: SoundCue;
  /** Where the sound comes from, or null for a sound at the player. */
  readonly window: WindowId | null;
}

/**
 * -maxPan (left) to +maxPan (right) for a sound at a window, seen from where the player stands
 * (the centre unless a position is given) and looks.
 */
export function panFor(
  window: WindowId | null,
  lookYaw: number,
  position: FloorPosition | null = null,
): number {
  if (window === null) return 0;
  const bearing =
    position === null || (position.x === 0 && position.z === 0)
      ? windowYaw(window)
      : bearingToWindow(window, position);
  return Math.sin(bearing - lookYaw) * AUDIO.maxPan;
}

/**
 * Sounds for the events of one tick. `hitsGained` is how many shots hit this tick:
 * a hit that kills is covered by the kill sound.
 */
export function cuesForTick(events: readonly GameEvent[], hitsGained: number): CueRequest[] {
  const cues: CueRequest[] = [];
  let killed = false;
  for (const event of events) {
    switch (event.type) {
      case 'Shot':
        cues.push({ cue: 'fire', window: null });
        break;
      case 'Kill':
        killed = true;
        cues.push({ cue: 'kill', window: event.window });
        break;
      case 'BoardBroken':
        cues.push({ cue: 'boardBreak', window: event.window });
        break;
      case 'BoardPlaced':
        cues.push({ cue: 'repair', window: event.window });
        break;
      case 'PlayerHit':
        cues.push({ cue: 'damage', window: null });
        break;
      case 'GoldBoxCollected':
        cues.push({ cue: 'pickup', window: null });
        break;
      default:
        break;
    }
  }
  if (hitsGained > 0 && !killed) cues.push({ cue: 'hit', window: null });
  return cues;
}
