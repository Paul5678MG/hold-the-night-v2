import { BOARD, STORAGE_KEYS } from '../config';
import { parseBoard } from './records';
import type { SafeStorage } from './storage';
import type { BoardData } from './types';

/**
 * Calls `listener` now and again whenever the stored board changes, even from another window.
 * A `storage` event reports it at once, and a short poll covers a missed event.
 */
export function watchBoard(storage: SafeStorage, listener: (board: BoardData) => void): () => void {
  let lastRaw: string | null | undefined;

  const refresh = (): void => {
    const raw = storage.read(STORAGE_KEYS.board);
    if (raw === lastRaw) return;
    lastRaw = raw;
    listener(parseBoard(raw));
  };

  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === STORAGE_KEYS.board) refresh();
  };

  window.addEventListener('storage', onStorage);
  const timer = window.setInterval(refresh, BOARD.pollMs);
  refresh();

  return () => {
    window.removeEventListener('storage', onStorage);
    window.clearInterval(timer);
  };
}
