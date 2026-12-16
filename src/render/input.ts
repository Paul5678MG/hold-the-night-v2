import { SCENE } from '../config';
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
  consumeEdge(): void;
  getLook(): LookState;
  setLook(state: LookState): void;
  dispose(): void;
}

export function bindInput(
  canvas: HTMLCanvasElement,
  initialLook: LookState,
  onLook: (state: LookState) => void,
  onFirstCapture: () => void,
): InputBinding {
  let look = { ...initialLook };
  let captured = false;
  let pointerLocked = document.pointerLockElement === canvas;
  let left = false;
  let leftEdge = false;
  let right = false;

  const clearButtons = (): void => {
    left = false;
    leftEdge = false;
    right = false;
  };

  const requestLock = async (): Promise<void> => {
    if (document.pointerLockElement === canvas) return;
    try {
      await canvas.requestPointerLock();
    } catch {
      return;
    }
  };

  const handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.button !== 2) return;
    if (!captured) {
      captured = true;
      clearButtons();
      onFirstCapture();
      void requestLock();
      return;
    }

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

  const handleMouseMove = (event: MouseEvent): void => {
    if (document.pointerLockElement !== canvas) return;
    look = applyLook(look, event.movementX, event.movementY, SCENE.look.sensitivity);
    onLook({ ...look });
  };

  const handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === canvas;
    if (pointerLocked && !locked) clearButtons();
    pointerLocked = locked;
  };
  const handleContextMenu = (event: MouseEvent): void => event.preventDefault();

  canvas.addEventListener('pointerdown', handlePointerDown);
  document.addEventListener('pointerup', handlePointerUp);
  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('pointerlockchange', handlePointerLockChange);
  canvas.addEventListener('contextmenu', handleContextMenu);
  document.addEventListener('contextmenu', handleContextMenu);

  return {
    read: () => ({ captured, left, leftEdge, right }),
    consumeEdge: () => {
      leftEdge = false;
    },
    getLook: () => ({ ...look }),
    setLook: (state) => {
      look = { ...state };
      onLook({ ...look });
    },
    dispose: () => {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      canvas.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('contextmenu', handleContextMenu);
      clearButtons();
    },
  };
}
