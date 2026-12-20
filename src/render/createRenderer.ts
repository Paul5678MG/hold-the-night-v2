import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { PLAYER, SCENE } from '../config';
import { createCabin } from './cabin';
import { createLighting } from './lighting';
import type { LookState } from './look';
import { createMaterials } from './materials';
import { createOutside } from './outside';
import { createProps } from './props';
import { createRain } from './rain';
import { createWindows } from './windows';
import { setBoards as updateBoards } from './windows';

export interface Renderer {
  scene: Scene;
  camera: UniversalCamera;
  windowRoots: TransformNode[];
  boards: Mesh[][];
  glass: Mesh[];
  setBoards(windowIndex: number, count: number): void;
  setLook(state: LookState): void;
  /** Puts the eye at the player's floor position, `lift` metres above the eye height. */
  setPosition(x: number, z: number, lift: number): void;
  setFrameCallback(callback: ((deltaMs: number) => void) | null): void;
  dispose(): void;
}

export function createRenderer(canvas: HTMLCanvasElement, initialYaw: number): Renderer {
  const engine = new Engine(canvas, true, { stencil: true }, false);
  const updateResolution = (): void => {
    const ratio = Math.min(window.devicePixelRatio || 1, SCENE.render.maxDevicePixelRatio);
    engine.setHardwareScalingLevel(1 / ratio);
    engine.resize();
  };
  updateResolution();

  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString(`${SCENE.palette.background}ff`);
  const instrumentation = new SceneInstrumentation(scene);

  const camera = new UniversalCamera('player-camera', new Vector3(0, PLAYER.eyeHeight, 0), scene);
  camera.fov = PLAYER.fov;
  camera.minZ = PLAYER.nearPlane;
  camera.rotation = new Vector3(0, initialYaw, 0);
  scene.activeCamera = camera;

  const materials = createMaterials(scene);
  const cabin = createCabin(scene, materials);
  const windows = createWindows(scene, materials);
  createProps(scene, materials, windows.roots);
  createOutside(scene, materials);
  const rainSystems = createRain(scene, windows);
  const lighting = createLighting(scene, materials, windows.roots);
  let frameCallback: ((deltaMs: number) => void) | null = null;
  let renderSeconds = 0;

  const setLook = (state: LookState): void => {
    camera.rotation.x = state.pitch;
    camera.rotation.y = state.yaw;
  };
  const setPosition = (x: number, z: number, lift: number): void => {
    camera.position.set(x, PLAYER.eyeHeight + lift, z);
  };
  const renderFrame = (): void => {
    const deltaMs = engine.getDeltaTime();
    frameCallback?.(deltaMs);
    renderSeconds += deltaMs / 1000;
    cabin.update(renderSeconds);
    scene.render();
    canvas.dataset.drawCalls = String(instrumentation.drawCallsCounter.current);
    canvas.dataset.activeMeshes = String(scene.getActiveMeshes().length);
    canvas.dataset.rainParticles = String(
      rainSystems.reduce((count, system) => count + system.getActiveCount(), 0),
    );
    if (canvas.dataset.ready !== 'true') canvas.dataset.ready = 'true';
  };

  window.addEventListener('resize', updateResolution);
  engine.runRenderLoop(renderFrame);

  return {
    scene,
    camera,
    windowRoots: windows.roots,
    boards: windows.boards,
    glass: windows.glass,
    setBoards: (windowIndex, count) =>
      updateBoards(windowIndex, count, windows.boards, lighting.updateMoonPatch),
    setLook,
    setPosition,
    setFrameCallback: (callback) => {
      frameCallback = callback;
    },
    dispose: () => {
      window.removeEventListener('resize', updateResolution);
      engine.stopRenderLoop(renderFrame);
      instrumentation.dispose();
      scene.dispose();
      engine.dispose();
      delete canvas.dataset.ready;
      delete canvas.dataset.drawCalls;
      delete canvas.dataset.activeMeshes;
      delete canvas.dataset.rainParticles;
    },
  };
}
