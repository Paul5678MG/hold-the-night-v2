import { parseView, windowYaw } from './render/look';
import { createRenderer } from './render/createRenderer';
import { bindInput } from './render/input';
import { combineSceneViews, createRunLoop } from './render/runLoop';
import type { RunLoop } from './render/runLoop';
import { createZombies } from './render/zombies';
import { createWeapon } from './render/weapon';
import { createWindowEffects } from './render/windowEffects';

const app = document.getElementById('app');
if (app instanceof HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  canvas.setAttribute('aria-label', 'Hold the Night game scene');
  app.replaceChildren(canvas);

  const windowIndex = parseView(window.location.search) ?? 0;
  const initialLook = { yaw: windowYaw(windowIndex), pitch: 0 };
  const renderer = createRenderer(canvas, initialLook.yaw);
  let runLoop: RunLoop | null = null;
  const views = combineSceneViews([
    createZombies(renderer.scene),
    createWeapon(renderer.scene, renderer.camera),
    createWindowEffects(renderer.scene, renderer.windowRoots, renderer.boards, renderer.glass),
  ]);
  const input = bindInput(canvas, initialLook, renderer.setLook, () => runLoop?.startRun());
  runLoop = createRunLoop(renderer, input, views);
  runLoop.start();

  window.addEventListener(
    'pagehide',
    () => {
      input.dispose();
      runLoop?.dispose();
      views.dispose?.();
      renderer.dispose();
    },
    { once: true },
  );
}
