import { describe, expect, it } from 'vitest';
import { applyLook, parseView, windowYaw } from './look';

describe('applyLook', () => {
  it('wraps yaw in either direction without changing the prior state', () => {
    const state = { yaw: Math.PI * 2 - 0.1, pitch: 0.2 };
    const turnedRight = applyLook(state, 1, 0, 0.2);
    const turnedLeft = applyLook({ yaw: 0.1, pitch: 0.2 }, -1, 0, 0.2);

    expect(turnedRight.yaw).toBeCloseTo(0.1);
    expect(turnedRight.pitch).toBe(0.2);
    expect(turnedLeft.yaw).toBeCloseTo(Math.PI * 2 - 0.1);
    expect(turnedLeft.pitch).toBe(0.2);
    expect(state).toEqual({ yaw: Math.PI * 2 - 0.1, pitch: 0.2 });
  });

  it('clamps pitch to the player limit', () => {
    expect(applyLook({ yaw: 0, pitch: 0.8 }, 0, 100, 0.1).pitch).toBe(1);
    expect(applyLook({ yaw: 0, pitch: -0.8 }, 0, -100, 0.1).pitch).toBe(-1);
  });
});

describe('window view helpers', () => {
  it('maps four window indexes to quarter turns', () => {
    expect([0, 1, 2, 3].map(windowYaw)).toEqual([0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]);
  });

  it('parses valid views and rejects missing or invalid values', () => {
    expect(parseView('?view=A')).toBe(0);
    expect(parseView('?other=x&view=B')).toBe(1);
    expect(parseView('?view=c')).toBe(2);
    expect(parseView('')).toBeNull();
    expect(parseView('?view=E')).toBeNull();
  });
});
