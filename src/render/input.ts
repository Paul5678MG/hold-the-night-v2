import { SCENE } from '../config';
import { GAME_KEYS, createKeyTracker } from './keys';
import type { KeyState } from './keys';
import { applyLook } from './look';
import type { LookState } from './look';

export interface MouseState {
  captured: boolean;
  left: boolean;
  leftEdge: boolean;
  right: boolean;
}

export interface InputBinding {
  read(): MouseState;
  /** Free Move keys: WASD, arrows, hold E and the R press. Empty when not captured. */
  keys(): KeyState;
  consumeEdge(): void;
  /** The R press of this frame has been sent to the simulation. */
  consumeReload(): void;
  getLook(): LookState;
  setLook(state: LookState): void;
  /** Takes the mouse. Call from the click on a button, so the click itself never fires. */
  capture(): void;
  /** Gives the mouse back and clears every button. Does not call `onFocusLoss`. */
  release(): void;
  /** Multiplier on the base look sensitivity. */
  setSensitivity(multiplier: number): void;
  getSensitivity(): number;
  dispose(): void;
}

export function bindInput(
  canvas: HTMLCanvasElement,
  initialLook: LookState,
  onLook: (state: LookState) => void,
  onFocusLoss: () => void,
): InputBinding {
  let look = { ...initialLook };
  let captured = false;
  let pointerLocked = document.pointerLockElement === canvas;
  let left = false;
  let leftEdge = false;
  let right = false;
  let sensitivity = 1;
  const keyTracker = createKeyTracker();

  /** Mouse buttons and keyboard keys: losing focus must clear all of them at once. */
  const clearButtons = (): void => {
    left = false;
    leftEdge = false;
    right = false;
    keyTracker.clear();
  };

  const requestLock = async (): Promise<void> => {
    if (document.pointerLockElement === canvas) return;
    try {
      await canvas.requestPointerLock();
    } catch {
      return;
    }
  };

  const capture = (): void => {
    captured = true;
    clearButtons();
    void requestLock();
  };

  const release = (): void => {
    captured = false;
    clearButtons();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };

  /** Focus left the page, the tab or the pointer lock: clear all input at once. */
  const loseFocus = (): void => {
    if (!captured) return;
    release();
    onFocusLoss();
  };

  const handlePointerDown = (event: PointerEvent): void => {
    if (!captured || (event.button !== 0 && event.button !== 2)) return;
    if (document.pointerLockElement !== canvas) void requestLock();
    if (event.button === 0) {
      if (!left) leftEdge = true;
      left = true;
    } else {
      right = true;
    }
  };

  const handlePointerUp = (event: PointerEvent): void => {
    if (event.button === 0) left = false;
    if (event.button === 2) right = false;
  };

  const isTyping = (target: EventTarget | null): boolean =>
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable);

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (!captured || isTyping(event.target) || !GAME_KEYS.includes(event.code)) return;
    event.preventDefault();
    // Repeats from a key held through blur must not restart movement after Resume.
    if (!event.repeat) keyTracker.down(event.code);
  };

  const handleKeyUp = (event: KeyboardEvent): void => {
    keyTracker.up(event.code);
  };

  const handleMouseMove = (event: MouseEvent): void => {
    if (!captured || document.pointerLockElement !== canvas) return;
    look = applyLook(look, event.movementX, event.movementY, SCENE.look.sensitivity * sensitivity);
    onLook({ ...look });
  };

  const handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === canvas;
    const lost = pointerLocked && !locked;
    pointerLocked = locked;
    if (lost) loseFocus();
  };
  const handleVisibility = (): void => {
    if (document.visibilityState === 'hidden') loseFocus();
  };
  const handleContextMenu = (event: MouseEvent): void => event.preventDefault();

  canvas.addEventListener('pointerdown', handlePointerDown);
  document.addEventListener('pointerup', handlePointerUp);
  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('keydown', handleKeyDown);
  document.addEventListener('keyup', handleKeyUp);
  document.addEventListener('pointerlockchange', handlePointerLockChange);
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('blur', loseFocus);
  canvas.addEventListener('contextmenu', handleContextMenu);
  document.addEventListener('contextmenu', handleContextMenu);

  return {
    read: () => ({ captured, left, leftEdge, right }),
    keys: () => keyTracker.read(),
    consumeEdge: () => {
      leftEdge = false;
    },
    consumeReload: () => keyTracker.consumeReload(),
    getLook: () => ({ ...look }),
    setLook: (state) => {
      look = { ...state };
      onLook({ ...look });
    },
    capture,
    release,
    setSensitivity: (multiplier) => {
      sensitivity = multiplier;
    },
    getSensitivity: () => sensitivity,
    dispose: () => {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', loseFocus);
      canvas.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('contextmenu', handleContextMenu);
      clearButtons();
    },
  };
}
