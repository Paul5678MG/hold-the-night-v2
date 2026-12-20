/** Spec section 5: booth behaviour. */
export const BOOTH = {
  /** Losing focus during a run: Resume is offered for this long, then the run is abandoned. */
  resumeLimitMs: 20_000,
  /** No activity on a screen outside a run for this long: back to the lobby with defaults. */
  idleResetMs: 25_000,
  /** Poll for activity and limits at this interval. */
  watchIntervalMs: 250,
  /** The operator's defaults. Nothing a visitor changes may outlive the idle reset. */
  defaults: {
    sensitivity: 1,
    volume: 0.7,
    muted: false,
  },
  limits: {
    sensitivity: { min: 0.25, max: 2 },
    volume: { min: 0, max: 1 },
  },
} as const;

export const STORAGE_KEYS = {
  settings: 'htn.settings.v1',
  /** Sprint keeps the original key, so older records still load. */
  boardSprint: 'htn.board.v1',
  boardFreeMove: 'htn.board.freeMove.v1',
} as const;

/** Each mode has its own records and its own live board. */
export function boardKey(mode: 'freeMove' | 'sprint'): string {
  return mode === 'sprint' ? STORAGE_KEYS.boardSprint : STORAGE_KEYS.boardFreeMove;
}

export const BOARD = {
  /** Rows shown on the lobby and on the live board. */
  topCount: 10,
  /** Rows kept on disk, so a place beyond the top ten can still be reported. */
  storedCount: 100,
  /** The live board looks for changes at least this often, besides storage events. */
  pollMs: 400,
  version: 1,
} as const;
