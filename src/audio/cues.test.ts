import { describe, expect, it } from 'vitest';
import { AUDIO, SOUND_CUES } from '../config';
import type { GameEvent } from '../simulation/types';
import { windowYaw } from '../render/look';
import { cuesForTick, panFor } from './cues';

describe('panFor', () => {
  it('is centred for a sound at the player or straight ahead', () => {
    expect(panFor(null, 1.2)).toBe(0);
    expect(panFor(0, 0)).toBeCloseTo(0);
    expect(panFor(2, 0)).toBeCloseTo(0);
  });

  it('pans toward the window: right window to the right, left window to the left', () => {
    expect(panFor(1, 0)).toBeCloseTo(AUDIO.maxPan);
    expect(panFor(3, 0)).toBeCloseTo(-AUDIO.maxPan);
  });

  it('follows where the player looks', () => {
    expect(panFor(1, windowYaw(1))).toBeCloseTo(0);
    expect(panFor(0, windowYaw(1))).toBeCloseTo(-AUDIO.maxPan);
    expect(panFor(2, windowYaw(1))).toBeCloseTo(AUDIO.maxPan);
  });
});

describe('cuesForTick', () => {
  const kill: GameEvent = { type: 'Kill', enemyId: 1, window: 2, points: 100, head: false };

  it('maps every event to its own sound', () => {
    const events: GameEvent[] = [
      { type: 'Shot', weapon: 'sentinel' },
      kill,
      { type: 'BoardBroken', window: 1, boards: 2, enemyId: 3 },
      { type: 'BoardPlaced', window: 3, boards: 3 },
      { type: 'PlayerHit', enemyId: 3, damage: 10, hp: 90 },
      { type: 'GoldBoxCollected', reward: { kind: 'health', amount: 25 } },
    ];
    expect(cuesForTick(events, 1)).toEqual([
      { cue: 'fire', window: null },
      { cue: 'kill', window: 2 },
      { cue: 'boardBreak', window: 1 },
      { cue: 'repair', window: 3 },
      { cue: 'damage', window: null },
      { cue: 'pickup', window: null },
    ]);
  });

  it('plays a hit only when a shot hit and nothing was killed', () => {
    const shot: GameEvent = { type: 'Shot', weapon: 'sentinel' };
    expect(cuesForTick([shot], 1).map((request) => request.cue)).toEqual(['fire', 'hit']);
    expect(cuesForTick([shot], 0).map((request) => request.cue)).toEqual(['fire']);
    expect(cuesForTick([shot, kill], 1).map((request) => request.cue)).toEqual(['fire', 'kill']);
  });

  it('is silent for events without a sound', () => {
    expect(cuesForTick([{ type: 'WaveStart', wave: 2 }], 0)).toEqual([]);
  });

  it('has a recipe for every cue', () => {
    for (const cue of SOUND_CUES) {
      expect(AUDIO.cues[cue].seconds).toBeGreaterThan(0);
      expect(AUDIO.cues[cue].tones.length + (AUDIO.cues[cue].noise ? 1 : 0)).toBeGreaterThan(0);
    }
  });
});
