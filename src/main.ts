import { parseView, windowYaw } from './render/look';
import { createRenderer } from './render/createRenderer';
import { bindLookInput } from './render/input';

const app = document.getElementById('app');
if (app instanceof HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  canvas.setAttribute('aria-label', 'Hold the Night game scene');
  app.replaceChildren(canvas);

  const windowIndex = parseView(window.location.search) ?? 0;
  const initialLook = { yaw: windowYaw(windowIndex), pitch: 0 };
  const renderer = createRenderer(canvas, initialLook.yaw);
  const disposeInput = bindLookInput(canvas, initialLook, renderer.setLook);

  window.addEventListener(
    'pagehide',
    () => {
      disposeInput();
      renderer.dispose();
    },
    { once: true },
  );
}
