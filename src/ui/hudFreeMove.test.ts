import { describe, expect, it } from 'vitest';
import { AUDIO, MODE_TIMING } from '../config';
import { panFor } from '../audio/cues';
import { createGameState } from '../simulation/state';
import { buildHudView, dangerArrow, helpText, secondsLeft, waveAt } from './hudModel';

describe('Free Move help text', () => {
  it('asks to hold E when in range of a window that is missing boards', () => {
    const state = createGameState('freeMove');
    state.player.z = 4;
    expect(helpText(state, 0)).toBe('HOLD E · PLACE BOARD');
  });

  it('asks to get closer when out of range', () => {
    const state = createGameState('freeMove');
    expect(helpText(state, 0)).toBe('GET CLOSER');
    state.player.z = 3.4;
    expect(helpText(state, 0)).toBe('GET CLOSER');
    state.player.z = 3.6;
    expect(helpText(state, 0)).toBe('HOLD E · PLACE BOARD');
  });

  it('shows nothing for a full window or when looking at a wall', () => {
    const state = createGameState('freeMove');
    state.player.z = 4;
    const window = state.windows[0];
    if (window) window.boards = 3;
    expect(helpText(state, 0)).toBeNull();
    expect(helpText(state, null)).toBeNull();
  });

  it('keeps the Sprint text', () => {
    const state = createGameState();
    const window = state.windows[0];
    if (window) window.boards = 1;
    expect(helpText(state, 0)).toBe('WINDOW A · HOLD RIGHT TO PLACE WOOD');
  });
});

describe('clock and blocks per mode', () => {
  it('counts 170 s and 34 s blocks in Free Move', () => {
    expect(secondsLeft(0, 'freeMove')).toBe(170);
    expect(secondsLeft(0)).toBe(135);
    expect(waveAt(MODE_TIMING.freeMove.blockTicks - 1, 'freeMove')).toBe(1);
    expect(waveAt(MODE_TIMING.freeMove.blockTicks, 'freeMove')).toBe(2);
    expect(waveAt(MODE_TIMING.sprint.blockTicks)).toBe(2);
  });

  it('builds the HUD clock from the mode of the run', () => {
    const state = createGameState('freeMove');
    expect(buildHudView(state, { yaw: 0 }, null).clock).toBe('2:50');
  });
});

describe('danger arrow from the player position', () => {
  it('points at the enemy inside, from where the player stands', () => {
    const state = createGameState('freeMove');
    state.player.x = 4;
    state.player.z = 0;
    state.enemies.push({
      id: 1,
      kind: 'walker',
      window: 1,
      wave: 1,
      phase: 'inside',
      hp: 80,
      distance: 3,
      timer: 0,
      x: 4,
      z: 3,
    });
    // Straight ahead: no arrow. Looking the other way: it points behind.
    expect(dangerArrow(state, 0)).toBeNull();
    expect(Math.abs(dangerArrow(state, Math.PI)?.angle ?? 0)).toBeCloseTo(Math.PI, 6);
  });

  it('points at the window of an enemy that is outside', () => {
    const state = createGameState('freeMove');
    state.player.x = 0;
    state.player.z = 4;
    state.enemies.push({
      id: 1,
      kind: 'walker',
      window: 2,
      wave: 1,
      phase: 'attacking',
      hp: 80,
      distance: 7.48,
      timer: 0,
    });
    expect(Math.abs(dangerArrow(state, 0)?.angle ?? 0)).toBeCloseTo(Math.PI, 6);
  });

  it('selects the closer of two attacked windows after walking across the cabin', () => {
    const state = createGameState('freeMove');
    for (const window of [0, 2] as const)
      state.enemies.push({
        id: window + 1,
        kind: 'walker',
        window,
        wave: 1,
        phase: 'attacking',
        hp: 80,
        distance: 7.48,
        timer: 0,
      });
    state.player.z = -5;
    expect(dangerArrow(state, Math.PI / 2)?.window).toBe(2);
    state.player.z = 5;
    expect(dangerArrow(state, Math.PI / 2)?.window).toBe(0);
  });
  it('is unchanged in Sprint', () => {
    const state = createGameState();
    state.enemies.push({
      id: 1,
      kind: 'walker',
      window: 1,
      wave: 1,
      phase: 'attacking',
      hp: 80,
      distance: 7.48,
      timer: 0,
    });
    expect(dangerArrow(state, 0)?.angle).toBeCloseTo(Math.PI / 2, 9);
  });
});

describe('sound panning from the player position', () => {
  it('is unchanged from the centre', () => {
    expect(panFor(1, 0)).toBeCloseTo(AUDIO.maxPan);
    expect(panFor(1, 0, { x: 0, z: 0 })).toBeCloseTo(AUDIO.maxPan);
    expect(panFor(null, 1, { x: 3, z: 3 })).toBe(0);
  });

  it('pans toward the window as seen from where the player stands', () => {
    // Standing in front of window B, window B is to the right while looking ahead.
    expect(panFor(1, 0, { x: 5, z: 0 })).toBeCloseTo(AUDIO.maxPan);
    // From the right side of the cabin window A is far to the left.
    expect(panFor(0, 0, { x: 5, z: 0 })).toBeLessThan(-0.5);
    // Looking straight at window A from in front of it, the sound is centred.
    expect(panFor(0, 0, { x: 0, z: 4 })).toBeCloseTo(0);
  });
});
