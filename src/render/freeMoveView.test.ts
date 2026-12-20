import { describe, expect, it } from 'vitest';
import { FREE_MOVE } from '../config';
import { createKeyTracker } from './keys';
import { lookedWindow, windowYaw } from './look';
import type { MouseState } from './input';
import { tickInputsForFrame } from './runLoop';
import { footstepsBetween, headBobOffset } from './walk';

describe('lookedWindow from the player position', () => {
  it('keeps the centre results when no position is given', () => {
    expect(lookedWindow(windowYaw(0), 0)).toBe(0);
    expect(lookedWindow(windowYaw(1), 0)).toBe(1);
    expect(lookedWindow(windowYaw(2), 0)).toBe(2);
    expect(lookedWindow(windowYaw(3), 0)).toBe(3);
    expect(lookedWindow(0, 0, 0, 0)).toBe(0);
  });

  it('sees the window straight ahead from anywhere on the floor', () => {
    expect(lookedWindow(0, 0, 0, 4)).toBe(0);
    expect(lookedWindow(windowYaw(1), 0, 4, 0)).toBe(1);
  });

  it('loses the window when the player has walked sideways past its edge', () => {
    // Window A is 2.8 m wide. From x = 4 a straight look ahead hits the wall beside it.
    expect(lookedWindow(0, 0, 4, 0)).toBeNull();
    expect(lookedWindow(0, 0, 1, 0)).toBe(0);
  });

  it('aims across the room at an off-axis window', () => {
    // From (-4, 0) the middle of window A is at atan2(4, 7) to the right of straight ahead.
    expect(lookedWindow(Math.atan2(4, 7), 0, -4, 0)).toBe(0);
  });

  it('accounts for the shorter distance to the wall when pitching', () => {
    // Close to the wall a small downward pitch already drops below the sill.
    expect(lookedWindow(0, 0.4, 0, 0)).toBeNull();
    expect(lookedWindow(0, 0.4, 0, 4.8)).toBeNull();
    expect(lookedWindow(0, -0.2, 0, 4.8)).toBe(0);
  });
});

describe('key tracker', () => {
  it('maps WASD and the arrow keys to walking axes', () => {
    const keys = createKeyTracker();
    keys.down('KeyW');
    expect(keys.read()).toMatchObject({ forward: 1, right: 0 });
    keys.down('ArrowRight');
    expect(keys.read()).toMatchObject({ forward: 1, right: 1 });
    keys.up('KeyW');
    keys.down('ArrowDown');
    expect(keys.read()).toMatchObject({ forward: -1, right: 1 });
    keys.down('KeyA');
    expect(keys.read()).toMatchObject({ right: 0 });
  });

  it('cancels opposite keys', () => {
    const keys = createKeyTracker();
    keys.down('KeyW');
    keys.down('ArrowDown');
    expect(keys.read().forward).toBe(0);
  });

  it('holds E to build', () => {
    const keys = createKeyTracker();
    keys.down('KeyE');
    expect(keys.read().build).toBe(true);
    keys.up('KeyE');
    expect(keys.read().build).toBe(false);
  });

  it('turns R into one reload press, not a repeat', () => {
    const keys = createKeyTracker();
    keys.down('KeyR');
    keys.down('KeyR');
    expect(keys.read().reload).toBe(true);
    keys.consumeReload();
    expect(keys.read().reload).toBe(false);
    keys.down('KeyR');
    expect(keys.read().reload).toBe(false);
    keys.up('KeyR');
    keys.down('KeyR');
    expect(keys.read().reload).toBe(true);
  });

  it('clears every key at once, held ones and pending presses included', () => {
    const keys = createKeyTracker();
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyR', 'ArrowUp']) keys.down(code);
    keys.clear();
    expect(keys.read()).toEqual({ forward: 0, right: 0, build: false, reload: false });
    keys.up('KeyW');
    expect(keys.read().forward).toBe(0);
  });

  it('ignores other keys', () => {
    const keys = createKeyTracker();
    keys.down('KeyQ');
    keys.down('Space');
    expect(keys.read()).toEqual({ forward: 0, right: 0, build: false, reload: false });
  });
});

describe('tickInputsForFrame with the keyboard', () => {
  const captured: MouseState = { captured: true, left: false, leftEdge: false, right: false };

  it('adds walking to every tick and R to the first one only', () => {
    const move = { forward: 1, right: -1, yaw: 0.5 };
    expect(tickInputsForFrame(captured, 2, null, { move, reload: true, build: false })).toEqual([
      { fire: false, fireEdge: false, repairWindow: null, move, reload: true },
      { fire: false, fireEdge: false, repairWindow: null, move, reload: false },
    ]);
  });

  it('builds with E as well as with the right button', () => {
    const [withKey] = tickInputsForFrame(captured, 1, 2, {
      move: { forward: 0, right: 0, yaw: 0 },
      reload: false,
      build: true,
    });
    expect(withKey?.repairWindow).toBe(2);
    const [withMouse] = tickInputsForFrame({ ...captured, right: true }, 1, 3, {
      move: { forward: 0, right: 0, yaw: 0 },
      reload: false,
      build: false,
    });
    expect(withMouse?.repairWindow).toBe(3);
  });

  it('ignores the keys before the mouse is captured', () => {
    const [tick] = tickInputsForFrame({ ...captured, captured: false }, 1, 1, {
      move: { forward: 1, right: 1, yaw: 0 },
      reload: true,
      build: true,
    });
    expect(tick?.repairWindow).toBeNull();
    expect(tick?.reload).toBe(false);
    expect(tick?.move).toEqual({ forward: 0, right: 0, yaw: 0 });
  });
});

describe('head bob and footsteps', () => {
  const { amplitude, stepLength } = FREE_MOVE.bob;

  it('is still at rest and light while walking', () => {
    expect(headBobOffset(0, false)).toBe(0);
    expect(headBobOffset(stepLength / 2, false)).toBeCloseTo(amplitude, 9);
    for (let walked = 0; walked < 20; walked += 0.37) {
      const offset = headBobOffset(walked, false);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThanOrEqual(amplitude + 1e-12);
    }
    expect(amplitude).toBeLessThan(0.05);
  });

  it('is off with reduced motion', () => {
    expect(headBobOffset(stepLength / 2, true)).toBe(0);
    expect(headBobOffset(7.3, true)).toBe(0);
  });

  it('counts one footstep per step length walked', () => {
    expect(footstepsBetween(0, stepLength - 0.01)).toBe(0);
    expect(footstepsBetween(stepLength - 0.01, stepLength + 0.01)).toBe(1);
    expect(footstepsBetween(0, stepLength * 2 + 0.1)).toBe(2);
    expect(footstepsBetween(5, 4)).toBe(0);
    expect(footstepsBetween(0, 2 * stepLength, true)).toBe(0);
  });
});
