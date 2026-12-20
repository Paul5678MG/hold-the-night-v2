/** Spec section 4: flat dark panels, a 3 px accent line on top, bold monospace capitals. */
export const UI_PALETTE = {
  background: '#09121c',
  text: '#fcf4df',
  accent: '#ffb350',
  danger: '#ff6540',
  hp: '#89ecca',
  ammo: '#67d7ee',
  panel: '#0b1624',
  panelBorder: '#46607a',
  muted: '#b9c4cc',
  sign: '#ffce82',
} as const;

export const UI = {
  palette: UI_PALETTE,
  fonts: {
    title: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
    label: "ui-monospace, 'Cascadia Mono', Consolas, 'Courier New', monospace",
    body: "'Segoe UI', system-ui, -apple-system, Arial, sans-serif",
  },
  titleSkewDegrees: -6,
  weaponLabels: { sentinel: 'SENTINEL', arc: 'ARC RIFLE', breaker: 'BREAKER' },
  lobby: {
    look: { yaw: -0.3, pitch: 0.06 },
    topCount: 10,
    sprintSeconds: 135,
  },
  hud: {
    hitFlashMs: 140,
    headFlashMs: 220,
    killFlashMs: 320,
    damageFlashMs: 280,
    /** Arrow stays hidden while the danger is within this many radians of the view centre. */
    arrowHideAngle: 0.28,
    arrowRadiusPx: 38,
    maxWarnings: 3,
    helpReloadDecimals: 1,
    /** The ammo counter turns to the danger colour at this share of the magazine or less. */
    lowAmmoFraction: 0.25,
  },
  pause: {
    countdownRefreshMs: 250,
  },
  settings: {
    sensitivityStep: 0.05,
    volumeStep: 0.05,
  },
  nickname: {
    minLength: 2,
    maxLength: 12,
    /** Shown for a run whose visitor did not save a name, and for older skipped records. */
    placeholder: '---',
    guestPrefix: 'GUEST-',
    guestDigits: 3,
    /** A short built-in list, matched without case, spaces, dashes, underscores or digit look-alikes. */
    blockedWords: [
      'fuck',
      'shit',
      'bitch',
      'cunt',
      'slut',
      'whore',
      'nazi',
      'rape',
      'dick',
      'cock',
      'pussy',
      'asshole',
    ],
  },
} as const;
