import type { GameMode } from '../simulation/types';
import { sanitizeSettings } from '../persistence/settings';
import type { SettingsStore } from '../persistence/settings';
import type { Settings } from '../persistence/types';

/** Everything that belongs to the visitor standing at the booth right now. */
export interface VisitorSession {
  settings(): Settings;
  update(change: Partial<Settings>): Settings;
  /** Best score since the last reset, for "Personal best (this visit)". */
  personalBest(mode: GameMode): number;
  recordScore(score: number, mode: GameMode): void;
  /** Operator defaults, no personal best. */
  reset(): void;
}

export function createVisitorSession(
  store: SettingsStore,
  apply: (settings: Settings) => void,
): VisitorSession {
  let settings = store.load();
  const best = { freeMove: 0, sprint: 0 };
  apply(settings);

  return {
    settings: () => settings,
    update: (change) => {
      settings = sanitizeSettings({ ...settings, ...change });
      store.save(settings);
      apply(settings);
      return settings;
    },
    personalBest: (mode) => best[mode],
    recordScore: (score, mode) => {
      best[mode] = Math.max(best[mode], score);
    },
    reset: () => {
      settings = store.reset();
      best.freeMove = 0;
      best.sprint = 0;
      apply(settings);
    },
  };
}
