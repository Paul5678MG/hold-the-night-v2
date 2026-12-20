export type RunOutcome = 'survived' | 'overrun';

/** One finished run, as kept on disk. */
export interface RunRecord {
  readonly id: string;
  /** The nickname, or `---` when the visitor skipped. Older records held three initials. */
  readonly name: string;
  readonly score: number;
  /** Blocks cleared, 0 to 5. */
  readonly cleared: number;
  readonly damage: number;
  /** Shots that hit over shots fired, 0 to 1. 0 when nothing was fired. */
  readonly accuracy: number;
  readonly status: RunOutcome;
  readonly wave: number;
  readonly kills: number;
  readonly savedAt: number;
}

export interface BoardData {
  /** Best runs first, at most `BOARD.storedCount`. */
  readonly entries: readonly RunRecord[];
  readonly last: RunRecord | null;
}

export interface Settings {
  readonly sensitivity: number;
  readonly volume: number;
  readonly muted: boolean;
}
