export interface Direction3 {
  x: number;
  y: number;
  z: number;
}

export interface FloorPoint {
  x: number;
  y: 0;
  z: number;
}

export interface FloorQuad {
  vertices: readonly [FloorPoint, FloorPoint, FloorPoint, FloorPoint];
}

interface Opening {
  halfWidth: number;
  sill: number;
  top: number;
}

interface BoardLayout {
  heights: readonly number[];
  tilts: readonly number[];
  size: { width: number; height: number };
}

interface VerticalInterval {
  low: number;
  high: number;
}

export function moonPatchQuads(
  direction: Direction3,
  opening: Opening,
  boards: BoardLayout,
  count: number,
  wallZ: number,
): FloorQuad[] {
  if (
    !Number.isFinite(direction.x) ||
    !Number.isFinite(direction.y) ||
    !Number.isFinite(direction.z) ||
    direction.y >= 0 ||
    Math.abs(direction.y) < Number.EPSILON ||
    direction.z >= 0
  ) {
    return [];
  }

  const visibleCount = Number.isFinite(count)
    ? Math.max(0, Math.min(boards.heights.length, Math.trunc(count)))
    : 0;
  const blockers: VerticalInterval[] = [];

  for (let index = 0; index < visibleCount; index += 1) {
    const height = boards.heights[index];
    const tilt = boards.tilts[index];
    if (height === undefined || tilt === undefined) continue;

    const halfExtent =
      Math.abs(Math.sin(tilt)) * opening.halfWidth +
      (Math.abs(Math.cos(tilt)) * boards.size.height) / 2;
    const low = Math.max(opening.sill, height - halfExtent);
    const high = Math.min(opening.top, height + halfExtent);
    if (high > low) blockers.push({ low, high });
  }

  blockers.sort((first, second) => first.low - second.low);
  const clearIntervals: VerticalInterval[] = [];
  let cursor = opening.sill;
  for (const blocker of blockers) {
    if (blocker.high <= cursor) continue;
    if (blocker.low > cursor) clearIntervals.push({ low: cursor, high: blocker.low });
    cursor = Math.max(cursor, blocker.high);
    if (cursor >= opening.top) break;
  }
  if (cursor < opening.top) clearIntervals.push({ low: cursor, high: opening.top });

  const projectToFloor = (x: number, height: number): FloorPoint => {
    const distance = -height / direction.y;
    return {
      x: x + direction.x * distance,
      y: 0,
      z: wallZ + direction.z * distance,
    };
  };

  return clearIntervals.map(({ low, high }) => ({
    vertices: [
      projectToFloor(-opening.halfWidth, low),
      projectToFloor(opening.halfWidth, low),
      projectToFloor(opening.halfWidth, high),
      projectToFloor(-opening.halfWidth, high),
    ],
  }));
}
