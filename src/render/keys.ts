export interface KeyState {
  /** -1 to 1: S or down arrow, W or up arrow. */
  readonly forward: number;
  /** -1 to 1: A or left arrow, D or right arrow. */
  readonly right: number;
  /** E is held. */
  readonly build: boolean;
  /** R went down and has not been used yet. */
  readonly reload: boolean;
}

export interface KeyTracker {
  down(code: string): void;
  up(code: string): void;
  /** Forgets every key and any pending R press. */
  clear(): void;
  read(): KeyState;
  /** The pending R press has been sent to the simulation. */
  consumeReload(): void;
}

const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const BUILD = 'KeyE';
const RELOAD = 'KeyR';

export const GAME_KEYS: readonly string[] = [...FORWARD, ...BACK, ...LEFT, ...RIGHT, BUILD, RELOAD];

export function createKeyTracker(): KeyTracker {
  const held = new Set<string>();
  let reloadPending = false;

  const any = (codes: readonly string[]): number => (codes.some((c) => held.has(c)) ? 1 : 0);

  return {
    down: (code) => {
      if (!GAME_KEYS.includes(code)) return;
      if (code === RELOAD && !held.has(code)) reloadPending = true;
      held.add(code);
    },
    up: (code) => {
      held.delete(code);
    },
    clear: () => {
      held.clear();
      reloadPending = false;
    },
    read: () => ({
      forward: any(FORWARD) - any(BACK),
      right: any(RIGHT) - any(LEFT),
      build: held.has(BUILD),
      reload: reloadPending,
    }),
    consumeReload: () => {
      reloadPending = false;
    },
  };
}
