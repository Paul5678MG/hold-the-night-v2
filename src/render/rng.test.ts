import { describe, expect, it } from 'vitest';
import { createRng } from './rng';

describe('createRng', () => {
  it('returns a reproducible sequence for a seed', () => {
    const first = createRng(42);
    const second = createRng(42);

    expect(Array.from({ length: 8 }, first)).toEqual(Array.from({ length: 8 }, second));
  });

  it('returns values in [0, 1) and differs for distinct seeds', () => {
    const first = createRng(42);
    const second = createRng(43);
    const values = Array.from({ length: 8 }, first);

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(values).not.toEqual(Array.from({ length: 8 }, second));
  });
});
