import { BOARD, boardKey } from '../config';
import type { GameMode } from '../config';
import { parseBoard } from './records';
import type { SafeStorage } from './storage';
import type { BoardData } from './types';

/**
 * Calls `listener` now and again whenever the stored board of `mode` changes, even from another
 * window. A `storage` event reports it at once, and a short poll covers a missed event.
 */
export function watchBoard(
  storage: SafeStorage,
  mode: GameMode,
  listener: (board: BoardData) => void,
): () => void {
  let lastRaw: string | null | undefined;
  const key = boardKey(mode);

  const refresh = (): void => {
    const raw = storage.read(key);
    if (raw === lastRaw) return;
    lastRaw = raw;
    listener(parseBoard(raw));
  };

  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === key) refresh();
  };

  window.addEventListener('storage', onStorage);
  const timer = window.setInterval(refresh, BOARD.pollMs);
  refresh();

  return () => {
    window.removeEventListener('storage', onStorage);
    window.clearInterval(timer);
  };
}
