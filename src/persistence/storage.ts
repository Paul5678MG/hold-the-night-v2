export interface SafeStorage {
  read(key: string): string | null;
  /** True when the value reached the real storage. It always stays readable from memory. */
  write(key: string, value: string): boolean;
  /** False while the last operation failed because storage is blocked or full. */
  healthy(): boolean;
}

/**
 * localStorage can be blocked (the getter throws) or full (setItem throws).
 * The game must keep working, so values are mirrored in memory and a failure only marks it unhealthy.
 */
export function createSafeStorage(open: () => Storage): SafeStorage {
  const memory = new Map<string, string>();
  const unsynced = new Set<string>();
  let lastOk = true;

  return {
    read: (key) => {
      if (unsynced.has(key)) return memory.get(key) ?? null;
      try {
        const value = open().getItem(key);
        lastOk = true;
        return value;
      } catch {
        lastOk = false;
        return memory.get(key) ?? null;
      }
    },
    write: (key, value) => {
      memory.set(key, value);
      try {
        open().setItem(key, value);
        unsynced.delete(key);
        lastOk = true;
        return true;
      } catch {
        unsynced.add(key);
        lastOk = false;
        return false;
      }
    },
    healthy: () => lastOk,
  };
}

export function createBrowserStorage(): SafeStorage {
  return createSafeStorage(() => window.localStorage);
}
