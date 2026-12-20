export type SoundCue =
  'fire' | 'hit' | 'kill' | 'boardBreak' | 'repair' | 'damage' | 'pickup' | 'step';

export const SOUND_CUES: readonly SoundCue[] = [
  'fire',
  'hit',
  'kill',
  'boardBreak',
  'repair',
  'damage',
  'pickup',
  'step',
];

export interface ToneLayer {
  readonly wave: OscillatorType;
  readonly from: number;
  readonly to: number;
  readonly gain: number;
}

export interface NoiseLayer {
  readonly filter: BiquadFilterType;
  readonly from: number;
  readonly to: number;
  readonly gain: number;
  readonly q: number;
}

export interface CueRecipe {
  readonly seconds: number;
  readonly tones: readonly ToneLayer[];
  readonly noise: NoiseLayer | null;
}

/** Original effects, synthesised in code. Frequencies in Hz, times in seconds. */
export const AUDIO = {
  /** How far a sound can swing left or right. */
  maxPan: 0.9,
  noiseSeconds: 0.6,
  attackSeconds: 0.004,
  /** Short bleep that confirms a new volume. */
  previewCue: 'pickup' as SoundCue,
  cues: {
    fire: {
      seconds: 0.16,
      tones: [{ wave: 'square', from: 520, to: 90, gain: 0.32 }],
      noise: { filter: 'highpass', from: 2200, to: 1200, gain: 0.34, q: 0.7 },
    },
    hit: {
      seconds: 0.09,
      tones: [{ wave: 'triangle', from: 240, to: 120, gain: 0.34 }],
      noise: { filter: 'bandpass', from: 1500, to: 900, gain: 0.16, q: 1.2 },
    },
    kill: {
      seconds: 0.34,
      tones: [
        { wave: 'sawtooth', from: 220, to: 55, gain: 0.3 },
        { wave: 'square', from: 660, to: 330, gain: 0.12 },
      ],
      noise: { filter: 'lowpass', from: 1400, to: 300, gain: 0.22, q: 0.8 },
    },
    boardBreak: {
      seconds: 0.42,
      tones: [{ wave: 'sawtooth', from: 150, to: 60, gain: 0.26 }],
      noise: { filter: 'bandpass', from: 900, to: 380, gain: 0.5, q: 0.9 },
    },
    repair: {
      seconds: 0.22,
      tones: [
        { wave: 'square', from: 180, to: 140, gain: 0.26 },
        { wave: 'triangle', from: 360, to: 300, gain: 0.18 },
      ],
      noise: { filter: 'bandpass', from: 2400, to: 1800, gain: 0.14, q: 1.4 },
    },
    damage: {
      seconds: 0.4,
      tones: [{ wave: 'sine', from: 130, to: 48, gain: 0.5 }],
      noise: { filter: 'lowpass', from: 800, to: 200, gain: 0.3, q: 0.7 },
    },
    step: {
      seconds: 0.11,
      tones: [{ wave: 'sine', from: 95, to: 52, gain: 0.16 }],
      noise: { filter: 'lowpass', from: 700, to: 240, gain: 0.14, q: 0.7 },
    },
    pickup: {
      seconds: 0.36,
      tones: [
        { wave: 'triangle', from: 523, to: 784, gain: 0.26 },
        { wave: 'sine', from: 1046, to: 1568, gain: 0.14 },
      ],
      noise: null,
    },
  } satisfies Record<SoundCue, CueRecipe>,
} as const;
