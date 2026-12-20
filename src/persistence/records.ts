import { BOARD, UI, WAVE_COUNT, boardKey } from '../config';
import type { GameMode } from '../config';
import { sanitizeName } from './nickname';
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

const MAX_COUNT = 1_000_000_000;

export function emptyBoard(): BoardData {
  return { entries: [], last: null };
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

/** The stored name: `name`, or the three initials of an older record. */
function storedName(record: Record<string, unknown>): string | null {
  const name = record['name'] ?? record['initials'];
  if (typeof name !== 'string') return null;
  if (name === UI.nickname.placeholder) return name;
  const legacy = record['name'] === undefined;
  if (legacy) return /^[A-Z]{3}$/.test(name) ? name : null;
  return sanitizeName(name) === name ? name : null;
}

/** Checks the shape of a stored record, new or older. */
export function isStoredRecord(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  return isRunRecordShape(value as Record<string, unknown>);
}

function isRunRecordShape(record: Record<string, unknown>): boolean {
  const { id, accuracy, damage, status, wave, savedAt } = record;
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    id.length <= 64 &&
    storedName(record) !== null &&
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

function pick(value: unknown): RunRecord | null {
  if (!isStoredRecord(value)) return null;
  const record = value as Record<string, unknown> & RunRecord;
  return {
    id: record.id,
    name: storedName(record) ?? UI.nickname.placeholder,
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

function isRecord(value: RunRecord | null): value is RunRecord {
  return value !== null;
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
    const entries = normalize(list.map(pick).filter(isRecord));
    const last = pick(source['last']);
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
  /** Saves a finished run once, with the placeholder name. */
  saveRun(run: RunInput): SavedRun;
  /** Gives a saved run its nickname. */
  setName(id: string, name: string): BoardData;
  healthy(): boolean;
}

export function createBoardStore(
  storage: SafeStorage,
  mode: GameMode = 'freeMove',
  now: () => number = () => Date.now(),
): BoardStore {
  let sequence = 0;
  const key = boardKey(mode);
  const load = (): BoardData => parseBoard(storage.read(key));
  const write = (board: BoardData): void => {
    storage.write(key, serializeBoard(board));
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
        name: UI.nickname.placeholder,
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
    setName: (id, name) => {
      const clean = sanitizeName(name);
      const before = load();
      const update = (record: RunRecord): RunRecord =>
        record.id === id ? { ...record, name: clean } : record;
      const board: BoardData = {
        entries: before.entries.map(update),
        last: before.last ? update(before.last) : null,
      };
      write(board);
      return board;
    },
  };
}
