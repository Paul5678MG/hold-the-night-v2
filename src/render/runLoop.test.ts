import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../config';
import type { MouseState } from './input';
import { advanceFrameTime, frameDeltaForRun, tickInputsForFrame } from './runLoop';

describe('advanceFrameTime', () => {
  it('converts elapsed frame time into whole 60 Hz ticks', () => {
    expect(advanceFrameTime(0, 1000 / TICK_RATE).ticks).toBe(1);
    expect(advanceFrameTime(0, 1000 / 15).ticks).toBe(4);
  });

  it('caps slow frames and drops excess whole ticks while retaining the fractional remainder', () => {
    const result = advanceFrameTime(0, 1000);

    expect(result.ticks).toBe(8);
    expect(result.accumulatorMs).toBeLessThan(1000 / TICK_RATE);
  });
});

describe('frameDeltaForRun', () => {
  it('does not charge a pre-start frame interval to a fresh run', () => {
    expect(frameDeltaForRun(280, true)).toBe(0);
    expect(frameDeltaForRun(17, false)).toBe(17);
  });
});

describe('tickInputsForFrame', () => {
  it('does not fire on the capture click and uses a fire edge only on the first tick', () => {
    const firstCapture: MouseState = {
      captured: true,
      left: false,
      leftEdge: false,
      right: false,
    };
    expect(tickInputsForFrame(firstCapture, 1, 0)).toEqual([
      { fire: false, fireEdge: false, repairWindow: null },
    ]);

    const held: MouseState = { captured: true, left: true, leftEdge: true, right: true };
    expect(tickInputsForFrame(held, 3, 2)).toEqual([
      { fire: true, fireEdge: true, repairWindow: 2 },
      { fire: true, fireEdge: false, repairWindow: 2 },
      { fire: true, fireEdge: false, repairWindow: 2 },
    ]);
  });

  it('ignores held buttons before the first capture', () => {
    const uncaptured: MouseState = { captured: false, left: true, leftEdge: true, right: true };
    expect(tickInputsForFrame(uncaptured, 1, 1)).toEqual([
      { fire: false, fireEdge: false, repairWindow: null },
    ]);
  });
});
