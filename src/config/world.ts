export const TICK_RATE = 60;
export const RUN_SECONDS = 135;
export const RUN_TICKS = RUN_SECONDS * TICK_RATE;

export const WINDOW_COUNT = 4;
export const WINDOW_LABELS = ['A', 'B', 'C', 'D'] as const;
export const BOARDS_PER_WINDOW = 3;

export const PLAYER = {
  maxHp: 100,
  eyeHeight: 1.65,
  pitchLimit: 1,
  fov: 1.01,
  nearPlane: 0.03,
} as const;

export const WORLD = {
  cabinSize: 14,
  wallPlane: 7,
  ceilingHeight: 5.5,
  structure: {
    wallThickness: 0.22,
    plankRows: 18,
    plankGap: 0.018,
    floorThickness: 0.16,
    ceilingThickness: 0.12,
    floorPlankCount: 20,
    postSize: 0.34,
    beamHeight: 0.32,
  },
  opening: { halfWidth: 1.4, sill: 1.4, top: 3.15 },
  windowFrame: {
    width: 0.14,
    depth: 0.22,
    overhang: 0.14,
    glassInset: 0.04,
    glassAlpha: 0.48,
    signSize: 0.46,
    glassStreaks: [
      { x: -0.56, y: 0.02, width: 0.026, height: 0.88, tilt: -0.43 },
      { x: 0.12, y: -0.04, width: 0.038, height: 1.12, tilt: -0.43 },
      { x: 0.72, y: 0.08, width: 0.026, height: 0.62, tilt: -0.43 },
    ],
  },
  boards: {
    z: 6.45,
    size: { width: 3.29, height: 0.162, depth: 0.105 },
    heights: [2.91, 2.36, 1.88],
    tilts: [-0.063, 0.091, -0.044],
    colors: ['#c38350', '#b47647', '#c88a53'],
  },
  sign: { color: '#ffce82' },
  lantern: { x: 2.36, y: 2.34 },
  props: {
    crateSize: 0.9,
    crateSpacingFactor: 1.15,
    shelfWidth: 1.4,
    shelfDepth: 0.42,
    shelfHeight: 0.12,
    shelfOffset: 0.34,
    shelfLevels: [1.05, 1.75, 2.45],
    shelfSupportHeight: 1.55,
    shelfSupportCenterY: 1.78,
    shelfSupportOffset: 0.38,
    lanternWidth: 0.34,
    lanternHeight: 0.62,
    lanternDepth: 0.2,
    mapWidth: 0.78,
    mapHeight: 0.92,
    doorWidth: 2.1,
    doorHeight: 3.3,
    doorThickness: 0.14,
    doorCenterOffset: 0.29,
    flagSize: 0.36,
    flagCount: 4,
    flagSpan: 2.4,
    flagHeight: 4.35,
    flagZ: 5.2,
    flagCenterX: 3.8,
  },
  waitZ: 7.48,
  landZ: 5.88,
  spawnBeyondContact: 6.65,
  queueSpacing: 1.18,
  insideDistance: 1.55,
} as const;

export const SPAWN_Z = WORLD.waitZ + WORLD.spawnBeyondContact;
export const QUEUE_SPACING = WORLD.queueSpacing;
