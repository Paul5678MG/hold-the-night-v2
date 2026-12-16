import { BOOTH, STORAGE_KEYS } from '../config';
import type { SafeStorage } from './storage';
import type { Settings } from './types';

export function defaultSettings(): Settings {
  return { ...BOOTH.defaults };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Anything that is not valid becomes the operator's default. Never throws. */
export function sanitizeSettings(value: unknown): Settings {
  const defaults = defaultSettings();
  if (typeof value !== 'object' || value === null) return defaults;
  const source = value as Record<string, unknown>;
  const { sensitivity, volume } = BOOTH.limits;
  return {
    sensitivity: clampNumber(
      source['sensitivity'],
      sensitivity.min,
      sensitivity.max,
      defaults.sensitivity,
    ),
    volume: clampNumber(source['volume'], volume.min, volume.max, defaults.volume),
    muted: typeof source['muted'] === 'boolean' ? source['muted'] : defaults.muted,
  };
}

export function parseSettings(raw: string | null): Settings {
  if (raw === null) return defaultSettings();
  try {
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return defaultSettings();
  }
}

export interface SettingsStore {
  load(): Settings;
  save(settings: Settings): void;
  /** Writes the operator's defaults back, so the next visitor starts clean. */
  reset(): Settings;
}

export function createSettingsStore(storage: SafeStorage): SettingsStore {
  const save = (settings: Settings): void => {
    storage.write(STORAGE_KEYS.settings, JSON.stringify(sanitizeSettings(settings)));
  };
  return {
    load: () => parseSettings(storage.read(STORAGE_KEYS.settings)),
    save,
    reset: () => {
      const defaults = defaultSettings();
      save(defaults);
      return defaults;
    },
  };
}
