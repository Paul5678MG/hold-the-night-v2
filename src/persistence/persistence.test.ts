import { describe, expect, it } from 'vitest';
import { BOARD, BOOTH, boardKey } from '../config';
import {
  compareRecords,
  createBoardStore,
  parseBoard,
  serializeBoard,
  topEntries,
} from './records';
import type { RunInput } from './records';
import { createSettingsStore, defaultSettings, parseSettings, sanitizeSettings } from './settings';
import { createSafeStorage } from './storage';
import type { SafeStorage } from './storage';
import type { RunRecord } from './types';

class MemoryStorage implements Storage {
  private readonly data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function memoryStorage(): SafeStorage {
  const real = new MemoryStorage();
  return createSafeStorage(() => real);
}

function run(overrides: Partial<RunInput> = {}): RunInput {
  return {
    score: 1000,
    cleared: 2,
    damage: 30,
    accuracy: 0.5,
    status: 'overrun',
    wave: 3,
    kills: 10,
    ...overrides,
  };
}

function record(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    id: 'a',
    name: 'ABC',
    score: 1000,
    cleared: 2,
    damage: 30,
    accuracy: 0.5,
    status: 'overrun',
    wave: 3,
    kills: 10,
    savedAt: 1,
    ...overrides,
  };
}

describe('safe storage', () => {
  it('reads and writes through the real storage when it works', () => {
    const real = new MemoryStorage();
    const storage = createSafeStorage(() => real);
    expect(storage.write('k', 'v')).toBe(true);
    expect(real.getItem('k')).toBe('v');
    expect(storage.read('k')).toBe('v');
    expect(storage.healthy()).toBe(true);
  });

  it('keeps working in memory when storage is blocked', () => {
    const storage = createSafeStorage(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(storage.read('k')).toBeNull();
    expect(storage.healthy()).toBe(false);
    expect(storage.write('k', 'v')).toBe(false);
    expect(storage.read('k')).toBe('v');
  });

  it('keeps the newest value in memory when storage is full', () => {
    const real = new MemoryStorage();
    let full = false;
    real.setItem = (key: string, value: string): void => {
      if (full) throw new DOMException('full', 'QuotaExceededError');
      MemoryStorage.prototype.setItem.call(real, key, value);
    };
    const storage = createSafeStorage(() => real);
    storage.write('k', 'old');
    full = true;
    expect(storage.write('k', 'new')).toBe(false);
    expect(storage.healthy()).toBe(false);
    expect(storage.read('k')).toBe('new');
    full = false;
    expect(storage.write('k', 'newer')).toBe(true);
    expect(storage.read('k')).toBe('newer');
    expect(storage.healthy()).toBe(true);
  });
});

describe('settings', () => {
  it('uses the operator defaults for missing or damaged data', () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings('{oops')).toEqual(defaultSettings());
    expect(parseSettings('42')).toEqual(defaultSettings());
    expect(sanitizeSettings({ sensitivity: 'fast', volume: null, muted: 'yes' })).toEqual(
      defaultSettings(),
    );
  });

  it('clamps values to the spec ranges', () => {
    expect(sanitizeSettings({ sensitivity: 99, volume: 7, muted: true })).toEqual({
      sensitivity: BOOTH.limits.sensitivity.max,
      volume: BOOTH.limits.volume.max,
      muted: true,
    });
    expect(sanitizeSettings({ sensitivity: 0, volume: -3 })).toMatchObject({
      sensitivity: BOOTH.limits.sensitivity.min,
      volume: BOOTH.limits.volume.min,
    });
  });

  it('saves, loads and resets to the operator defaults', () => {
    const store = createSettingsStore(memoryStorage());
    store.save({ sensitivity: 1.8, volume: 0.1, muted: true });
    expect(store.load()).toEqual({ sensitivity: 1.8, volume: 0.1, muted: true });
    expect(store.reset()).toEqual(defaultSettings());
    expect(store.load()).toEqual(defaultSettings());
  });
});

describe('ranking', () => {
  it('orders by score, then blocks cleared, then less damage, then accuracy', () => {
    const base = record();
    const ordered = [
      record({ id: 'score', score: 2000 }),
      record({ id: 'cleared', cleared: 3 }),
      record({ id: 'damage', damage: 10 }),
      record({ id: 'accuracy', accuracy: 0.9 }),
      base,
    ];
    const shuffled = [ordered[3], ordered[0], ordered[4], ordered[2], ordered[1]] as RunRecord[];
    const sorted = [...shuffled].sort(compareRecords).map((entry) => entry.id);
    expect(sorted).toEqual(['score', 'cleared', 'damage', 'accuracy', 'a']);
  });

  it('keeps tied runs saved in the same millisecond in the order they were saved', () => {
    const store = createBoardStore(memoryStorage(), 'freeMove', () => 1000);
    const places = Array.from({ length: 12 }, () => store.saveRun(run({ score: 50 })).place);
    expect(places).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const ids = store.load().entries.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(12);
    expect(store.load().last?.id).toBe(ids[11]);
  });

  it('puts the earlier run first on a full tie', () => {
    const early = record({ id: 'early', savedAt: 1 });
    const late = record({ id: 'late', savedAt: 2 });
    expect([late, early].sort(compareRecords).map((entry) => entry.id)).toEqual(['early', 'late']);
  });
});

describe('board store', () => {
  it('saves each run once with the placeholder name and reports its place', () => {
    const store = createBoardStore(memoryStorage());
    const first = store.saveRun(run({ score: 500 }));
    expect(first.place).toBe(1);
    expect(first.previousBest).toBeNull();
    expect(first.record.name).toBe('---');
    const second = store.saveRun(run({ score: 900 }));
    expect(second.place).toBe(1);
    expect(second.previousBest).toBe(500);
    const third = store.saveRun(run({ score: 100 }));
    expect(third.place).toBe(3);
    expect(store.load().entries.map((entry) => entry.score)).toEqual([900, 500, 100]);
    expect(store.load().last?.id).toBe(third.record.id);
  });

  it('sets the nickname on the saved run only, and rejects an invalid one', () => {
    const store = createBoardStore(memoryStorage());
    const saved = store.saveRun(run());
    store.saveRun(run({ score: 5 }));
    expect(store.setName(saved.record.id, '  Zed 9 ').entries[0]?.name).toBe('Zed 9');
    expect(store.load().entries.filter((entry) => entry.name === 'Zed 9')).toHaveLength(1);
    expect(store.load().last?.name).toBe('---');
    store.setName(saved.record.id, '<b>');
    expect(store.load().entries[0]?.name).toBe('---');
  });

  it('keeps a separate board for each mode', () => {
    const storage = memoryStorage();
    const free = createBoardStore(storage, 'freeMove');
    const sprint = createBoardStore(storage, 'sprint');
    free.saveRun(run({ score: 900 }));
    expect(sprint.load().entries).toEqual([]);
    sprint.saveRun(run({ score: 100 }));
    sprint.saveRun(run({ score: 50 }));
    expect(free.load().entries.map((entry) => entry.score)).toEqual([900]);
    expect(sprint.load().entries.map((entry) => entry.score)).toEqual([100, 50]);
    expect(boardKey('freeMove')).not.toBe(boardKey('sprint'));
  });

  it('keeps only the stored count and shows the top ten', () => {
    const store = createBoardStore(memoryStorage());
    for (let index = 0; index < BOARD.storedCount + 5; index += 1) {
      store.saveRun(run({ score: index }));
    }
    const board = store.load();
    expect(board.entries).toHaveLength(BOARD.storedCount);
    expect(topEntries(board)).toHaveLength(BOARD.topCount);
    expect(board.entries[0]?.score).toBe(BOARD.storedCount + 4);
    const lowest = store.saveRun(run({ score: 0 }));
    expect(lowest.place).toBeNull();
  });

  it('still saves and reads back in memory when storage is blocked', () => {
    const storage = createSafeStorage(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const store = createBoardStore(storage);
    store.saveRun(run({ score: 70 }));
    expect(store.load().entries[0]?.score).toBe(70);
    expect(store.healthy()).toBe(false);
  });
});

describe('stored data validation', () => {
  it('returns an empty board for missing, damaged or foreign data', () => {
    expect(parseBoard(null).entries).toEqual([]);
    expect(parseBoard('not json').entries).toEqual([]);
    expect(parseBoard('[]').entries).toEqual([]);
    expect(parseBoard('null').entries).toEqual([]);
    expect(parseBoard(JSON.stringify({ version: 99, entries: [record()] })).entries).toEqual([]);
  });

  it('drops invalid entries and keeps the valid ones, sorted and without duplicates', () => {
    const raw = JSON.stringify({
      version: BOARD.version,
      entries: [
        record({ id: 'low', score: 10 }),
        { ...record({ id: 'neg' }), score: -5 },
        { ...record({ id: 'nan' }), accuracy: 'high' },
        { ...record({ id: 'letters' }), name: '<i>' },
        { ...record({ id: 'blocks' }), cleared: 9 },
        { ...record({ id: 'status' }), status: 'won' },
        record({ id: 'high', score: 90 }),
        record({ id: 'high', score: 95 }),
        'junk',
        null,
      ],
      last: { nonsense: true },
    });
    const board = parseBoard(raw);
    expect(board.entries.map((entry) => entry.id)).toEqual(['high', 'low']);
    expect(board.last).toBeNull();
  });

  it('survives a round trip and ignores extra fields', () => {
    const entry = { ...record({ id: 'x', score: 7 }), extra: 'ignored' };
    const raw = JSON.stringify({ version: BOARD.version, entries: [entry], last: entry });
    const board = parseBoard(raw);
    expect(board.entries[0]).toEqual(record({ id: 'x', score: 7 }));
    expect(parseBoard(serializeBoard(board))).toEqual(board);
  });

  it('is read from the board storage key', () => {
    const real = new MemoryStorage();
    real.setItem(boardKey('sprint'), serializeBoard({ entries: [record()], last: null }));
    const sprint = createBoardStore(
      createSafeStorage(() => real),
      'sprint',
    );
    expect(sprint.load().entries).toHaveLength(1);
    const free = createBoardStore(
      createSafeStorage(() => real),
      'freeMove',
    );
    expect(free.load().entries).toHaveLength(0);
  });

  it('still loads older records that only have initials', () => {
    const rest = {
      id: 'old',
      score: 1000,
      cleared: 2,
      damage: 30,
      accuracy: 0.5,
      status: 'overrun',
      wave: 3,
      kills: 10,
      savedAt: 1,
    };
    const legacy = { ...rest, initials: 'XYZ' };
    const skipped = { ...rest, id: 'skipped', score: 5, initials: '---' };
    const broken = { ...rest, id: 'broken', initials: '<b>' };
    const raw = JSON.stringify({
      version: BOARD.version,
      entries: [legacy, skipped, broken],
      last: legacy,
    });
    const board = parseBoard(raw);
    expect(board.entries.map((entry) => entry.name)).toEqual(['XYZ', '---']);
    expect(board.last?.name).toBe('XYZ');
    expect(board.entries[0]).not.toHaveProperty('initials');
    expect(parseBoard(serializeBoard(board))).toEqual(board);
  });
});
