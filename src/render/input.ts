import { SCENE } from '../config';
import { applyLook } from './look';
import type { LookState } from './look';

export function bindLookInput(
  canvas: HTMLCanvasElement,
  initialLook: LookState,
  setLook: (state: LookState) => void,
): () => void {
  let look = initialLook;

  const requestLock = async (): Promise<void> => {
    if (document.pointerLockElement === canvas) return;
    try {
      await canvas.requestPointerLock();
    } catch {
      return;
    }
  };
  const handleClick = (): void => {
    void requestLock();
  };
  const handleMouseMove = (event: MouseEvent): void => {
    if (document.pointerLockElement !== canvas) return;
    look = applyLook(look, event.movementX, event.movementY, SCENE.look.sensitivity);
    setLook(look);
  };

  canvas.addEventListener('click', handleClick);
  document.addEventListener('mousemove', handleMouseMove);

  return () => {
    canvas.removeEventListener('click', handleClick);
    document.removeEventListener('mousemove', handleMouseMove);
  };
}
