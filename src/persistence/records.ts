import { BOARD, STORAGE_KEYS, UI, WAVE_COUNT } from '../config';
import type { SafeStorage } from './storage';
import type { BoardData, RunOutcome, RunRecord } from './types';

export interface RunInput {
  readonly score: number;
  readonly cleared: number;
  readonly damage: number;
  readonly accuracy: number;
  readonly status: RunOutcome;
  readonly wave: number;
  readonly kills: number;
}

export interface SavedRun {
  readonly record: RunRecord;
  /** 1-based place among the stored runs, or null when it fell outside them. */
  readonly place: number | null;
  /** Best score on the board before this run, or null when it was empty. */
  readonly previousBest: number | null;
  readonly board: BoardData;
}

const INITIALS_PATTERN = /^[A-Z]{3}$/;
const MAX_COUNT = 1_000_000_000;

export function emptyBoard(): BoardData {
  return { entries: [], last: null };
}

/** Three capital letters, or the placeholder. */
export function sanitizeInitials(value: unknown): string {
  if (typeof value !== 'string') return UI.initials.placeholder;
  const upper = value.toUpperCase();
  return INITIALS_PATTERN.test(upper) ? upper : UI.initials.placeholder;
}

/** Score, then blocks cleared, then less damage, then accuracy, then the earlier run. */
export function compareRecords(a: RunRecord, b: RunRecord): number {
  return (
    b.score - a.score ||
    b.cleared - a.cleared ||
    a.damage - b.damage ||
    b.accuracy - a.accuracy ||
    a.savedAt - b.savedAt ||
    a.id.localeCompare(b.id)
  );
}

function isCount(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}

export function isRunRecord(value: unknown): value is RunRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const { id, initials, accuracy, damage, status, wave, savedAt } = record;
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    id.length <= 64 &&
    typeof initials === 'string' &&
    (INITIALS_PATTERN.test(initials) || initials === UI.initials.placeholder) &&
    isCount(record['score'], MAX_COUNT) &&
    isCount(record['cleared'], WAVE_COUNT) &&
    typeof damage === 'number' &&
    Number.isFinite(damage) &&
    damage >= 0 &&
    damage <= MAX_COUNT &&
    typeof accuracy === 'number' &&
    Number.isFinite(accuracy) &&
    accuracy >= 0 &&
    accuracy <= 1 &&
    (status === 'survived' || status === 'overrun') &&
    typeof wave === 'number' &&
    Number.isInteger(wave) &&
    wave >= 1 &&
    wave <= WAVE_COUNT &&
    isCount(record['kills'], MAX_COUNT) &&
    typeof savedAt === 'number' &&
    Number.isFinite(savedAt) &&
    savedAt >= 0
  );
}

function pick(record: RunRecord): RunRecord {
  return {
    id: record.id,
    initials: record.initials,
    score: record.score,
    cleared: record.cleared,
    damage: record.damage,
    accuracy: record.accuracy,
    status: record.status,
    wave: record.wave,
    kills: record.kills,
    savedAt: record.savedAt,
  };
}

function normalize(records: readonly RunRecord[]): RunRecord[] {
  const seen = new Set<string>();
  const unique: RunRecord[] = [];
  for (const record of records) {
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    unique.push(record);
  }
  return unique.sort(compareRecords).slice(0, BOARD.storedCount);
}

/** Reads what is stored. Damaged, foreign or edited data is dropped, and this never throws. */
export function parseBoard(raw: string | null): BoardData {
  if (raw === null) return emptyBoard();
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return emptyBoard();
    const source = data as Record<string, unknown>;
    if (source['version'] !== BOARD.version) return emptyBoard();
    const list = Array.isArray(source['entries']) ? (source['entries'] as unknown[]) : [];
    const entries = normalize(list.filter(isRunRecord).map(pick));
    const last = isRunRecord(source['last']) ? pick(source['last']) : null;
    return { entries, last };
  } catch {
    return emptyBoard();
  }
}

export function serializeBoard(board: BoardData): string {
  return JSON.stringify({ version: BOARD.version, entries: board.entries, last: board.last });
}

/** The same top ten the lobby and the live board show. */
export function topEntries(board: BoardData): readonly RunRecord[] {
  return board.entries.slice(0, BOARD.topCount);
}

export interface BoardStore {
  load(): BoardData;
  /** Saves a finished run once, with placeholder initials. */
  saveRun(run: RunInput): SavedRun;
  /** Gives a saved run its initials. */
  setInitials(id: string, initials: string): BoardData;
  healthy(): boolean;
}

export function createBoardStore(
  storage: SafeStorage,
  now: () => number = () => Date.now(),
): BoardStore {
  let sequence = 0;
  const load = (): BoardData => parseBoard(storage.read(STORAGE_KEYS.board));
  const write = (board: BoardData): void => {
    storage.write(STORAGE_KEYS.board, serializeBoard(board));
  };

  return {
    load,
    healthy: () => storage.healthy(),
    saveRun: (run) => {
      const before = load();
      sequence += 1;
      const latest = before.entries.reduce((max, entry) => Math.max(max, entry.savedAt), 0);
      const savedAt = Math.max(now(), latest + 1, before.last ? before.last.savedAt + 1 : 0);
      const record: RunRecord = {
        id: `${savedAt.toString(36)}-${sequence}`,
        initials: UI.initials.placeholder,
        score: Math.max(0, Math.round(run.score)),
        cleared: Math.min(WAVE_COUNT, Math.max(0, Math.round(run.cleared))),
        damage: Math.max(0, run.damage),
        accuracy: Math.min(1, Math.max(0, run.accuracy)),
        status: run.status,
        wave: Math.min(WAVE_COUNT, Math.max(1, Math.round(run.wave))),
        kills: Math.max(0, Math.round(run.kills)),
        savedAt,
      };
      const board: BoardData = {
        entries: normalize([...before.entries, record]),
        last: record,
      };
      write(board);
      const index = board.entries.findIndex((entry) => entry.id === record.id);
      return {
        record,
        place: index < 0 ? null : index + 1,
        previousBest: before.entries[0]?.score ?? null,
        board,
      };
    },
    setInitials: (id, initials) => {
      const clean = sanitizeInitials(initials);
      const before = load();
      const update = (record: RunRecord): RunRecord =>
        record.id === id ? { ...record, initials: clean } : record;
      const board: BoardData = {
        entries: before.entries.map(update),
        last: before.last ? update(before.last) : null,
      };
      write(board);
      return board;
    },
  };
}
