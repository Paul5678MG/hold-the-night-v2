import { sanitizeSettings } from '../persistence/settings';
import type { SettingsStore } from '../persistence/settings';
import type { Settings } from '../persistence/types';

/** Everything that belongs to the visitor standing at the booth right now. */
export interface VisitorSession {
  settings(): Settings;
  update(change: Partial<Settings>): Settings;
  /** Best score since the last reset, for "Personal best (this visit)". */
  personalBest(): number;
  recordScore(score: number): void;
  /** Operator defaults, no personal best. */
  reset(): void;
}

export function createVisitorSession(
  store: SettingsStore,
  apply: (settings: Settings) => void,
): VisitorSession {
  let settings = store.load();
  let best = 0;
  apply(settings);

  return {
    settings: () => settings,
    update: (change) => {
      settings = sanitizeSettings({ ...settings, ...change });
      store.save(settings);
      apply(settings);
      return settings;
    },
    personalBest: () => best,
    recordScore: (score) => {
      best = Math.max(best, score);
    },
    reset: () => {
      settings = store.reset();
      best = 0;
      apply(settings);
    },
  };
}
