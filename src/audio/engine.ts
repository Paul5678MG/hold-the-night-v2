import { AUDIO, SOUND_CUES } from '../config';
import type { CueRecipe, SoundCue } from '../config';

export type CueCounts = Readonly<Record<SoundCue, number>>;

export interface AudioEngine {
  /** Creates or resumes the audio context. Call from a click. */
  unlock(): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  /** Plays a cue. `pan` goes from -1 (left) to 1 (right). */
  play(cue: SoundCue, pan: number): void;
  /** The level the master gain is set to: volume, or 0 when muted. */
  level(): number;
  /** How many times each cue was requested, even while muted. */
  counts(): CueCounts;
  dispose(): void;
}

function emptyCounts(): Record<SoundCue, number> {
  return Object.fromEntries(SOUND_CUES.map((cue) => [cue, 0])) as Record<SoundCue, number>;
}

function makeNoise(context: AudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * AUDIO.noiseSeconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  // A small fixed-seed generator: the same noise every time the page loads.
  let seed = 0x2f6e2b1;
  for (let index = 0; index < length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[index] = (seed / 0x80000000) * 2 - 1;
  }
  return buffer;
}

function envelope(context: AudioContext, peak: number, start: number, seconds: number): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + AUDIO.attackSeconds);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  return gain;
}

export function createAudioEngine(): AudioEngine {
  const counts = emptyCounts();
  let volume = 0;
  let muted = false;
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;

  const level = (): number => (muted ? 0 : volume);
  const applyLevel = (): void => {
    if (context && master) master.gain.setTargetAtTime(level(), context.currentTime, 0.015);
  };

  const ensureContext = (): AudioContext | null => {
    if (context) return context;
    const Constructor = window.AudioContext as typeof AudioContext | undefined;
    if (!Constructor) return null;
    context = new Constructor();
    master = context.createGain();
    master.gain.value = level();
    master.connect(context.destination);
    noise = makeNoise(context);
    return context;
  };

  const voice = (recipe: CueRecipe, pan: number): void => {
    if (!context || !master) return;
    const start = context.currentTime;
    const end = start + recipe.seconds;
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(master);

    for (const tone of recipe.tones) {
      const oscillator = context.createOscillator();
      oscillator.type = tone.wave;
      oscillator.frequency.setValueAtTime(tone.from, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, tone.to), end);
      const gain = envelope(context, tone.gain, start, recipe.seconds);
      oscillator.connect(gain).connect(panner);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
      oscillator.onended = () => gain.disconnect();
    }

    if (recipe.noise && noise) {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = recipe.noise.filter;
      filter.Q.value = recipe.noise.q;
      filter.frequency.setValueAtTime(recipe.noise.from, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(1, recipe.noise.to), end);
      const gain = envelope(context, recipe.noise.gain, start, recipe.seconds);
      source.connect(filter).connect(gain).connect(panner);
      source.start(start);
      source.stop(end + 0.02);
      source.onended = () => {
        gain.disconnect();
        panner.disconnect();
      };
    }
  };

  return {
    unlock: () => {
      const created = ensureContext();
      if (created && created.state === 'suspended') void created.resume();
    },
    setVolume: (next) => {
      volume = Math.max(0, Math.min(1, next));
      applyLevel();
    },
    setMuted: (next) => {
      muted = next;
      applyLevel();
    },
    play: (cue, pan) => {
      counts[cue] += 1;
      if (!context || context.state !== 'running' || level() === 0) return;
      voice(AUDIO.cues[cue], pan);
    },
    level,
    counts: () => ({ ...counts }),
    dispose: () => {
      if (context) void context.close();
      context = null;
      master = null;
      noise = null;
    },
  };
}
