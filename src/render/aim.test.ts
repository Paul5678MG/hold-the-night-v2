import { describe, expect, it } from 'vitest';
import { pelletDirections, pelletResultFromMetadata } from './aim';

describe('pelletDirections', () => {
  it('returns the requested count with all directions inside the spread radius', () => {
    const directions = pelletDirections(6, 0.24);

    expect(directions).toHaveLength(6);
    expect(directions[0]).toEqual({ yaw: 0, pitch: 0 });
    expect(
      directions.every(({ yaw, pitch }) => Math.hypot(yaw, pitch) <= 0.24 + Number.EPSILON),
    ).toBe(true);
  });

  it('is deterministic and centres a single pellet', () => {
    expect(pelletDirections(6, 0.24)).toEqual(pelletDirections(6, 0.24));
    expect(pelletDirections(1, 0.24)).toEqual([{ yaw: 0, pitch: 0 }]);
  });

  it('returns no directions for a zero-pellet request', () => {
    expect(pelletDirections(0, 0.24)).toEqual([]);
  });

  it('maps picked metadata to head, body, and gold-box targets', () => {
    expect(pelletResultFromMetadata({ enemyId: 7, head: true })).toEqual({
      target: 'enemy',
      enemyId: 7,
      head: true,
    });
    expect(pelletResultFromMetadata({ enemyId: 8, head: false })).toEqual({
      target: 'enemy',
      enemyId: 8,
      head: false,
    });
    expect(pelletResultFromMetadata({ goldBox: true })).toEqual({ target: 'goldBox' });
    expect(pelletResultFromMetadata({ decoration: true })).toBeNull();
  });
});
