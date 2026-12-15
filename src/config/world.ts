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
  opening: { halfWidth: 1.4, sill: 1.4, top: 3.15 },
  boards: {
    z: 6.45,
    size: { width: 3.29, height: 0.162, depth: 0.105 },
    heights: [2.91, 2.36, 1.88],
    tilts: [-0.063, 0.091, -0.044],
    colors: ['#c38350', '#b47647', '#c88a53'],
  },
  sign: { color: '#ffce82' },
  lantern: { x: 2.36, y: 2.34 },
  waitZ: 7.48,
  landZ: 5.88,
  spawnBeyondContact: 6.65,
  queueSpacing: 1.18,
  insideDistance: 1.55,
} as const;

export const SPAWN_Z = WORLD.waitZ + WORLD.spawnBeyondContact;
export const QUEUE_SPACING = WORLD.queueSpacing;
