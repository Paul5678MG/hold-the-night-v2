import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import { SCENE, WINDOW_COUNT, WORLD } from '../config';
import type { WindowAssemblies } from './windows';

function createRainTexture(scene: Scene): DynamicTexture {
  const texture = new DynamicTexture(
    'rain-streak-texture',
    { width: 32, height: 128 },
    scene,
    false,
  );
  const context = texture.getContext();
  context.strokeStyle = SCENE.palette.rain;
  context.lineWidth = 8;
  context.beginPath();
  context.moveTo(15, 2);
  context.lineTo(17, 2 + 124 * SCENE.rain.streakLength);
  context.stroke();
  texture.hasAlpha = true;
  texture.update();
  return texture;
}

export function createRain(scene: Scene, windows: WindowAssemblies): ParticleSystem[] {
  const texture = createRainTexture(scene);
  const emitterY = (WORLD.opening.sill + WORLD.opening.top) / 2;
  const systems: ParticleSystem[] = [];

  for (let windowIndex = 0; windowIndex < WINDOW_COUNT; windowIndex += 1) {
    const root = windows.roots[windowIndex];
    if (!root) throw new RangeError(`Unknown window index: ${windowIndex}`);

    const emitter = CreateBox(`rain-emitter-${windowIndex}`, { size: 0.1 }, scene);
    const emitterPosition = Vector3.TransformCoordinates(
      new Vector3(0, emitterY, WORLD.wallPlane + SCENE.rain.outsideOffset),
      root.computeWorldMatrix(true),
    );
    emitter.position.copyFrom(emitterPosition);
    emitter.rotation.y = root.rotation.y;
    emitter.visibility = 0;
    emitter.isVisible = true;
    emitter.isPickable = false;

    const particles = new ParticleSystem(`rain-${windowIndex}`, SCENE.rain.perWindow * 2, scene);
    particles.particleTexture = texture;
    particles.emitter = emitter;
    particles.minEmitBox = new Vector3(
      -SCENE.rain.spawnHalfWidth,
      -SCENE.rain.spawnHalfHeight,
      -SCENE.rain.spawnDepth,
    );
    particles.maxEmitBox = new Vector3(
      SCENE.rain.spawnHalfWidth,
      SCENE.rain.spawnHalfHeight,
      SCENE.rain.spawnDepth,
    );
    particles.direction1 = new Vector3(0, -1, 0);
    particles.direction2 = new Vector3(0, -0.75, 0.15);
    particles.minEmitPower = SCENE.rain.speed * 0.7;
    particles.maxEmitPower = SCENE.rain.speed;
    particles.minLifeTime = SCENE.rain.minLifeTime;
    particles.maxLifeTime = SCENE.rain.maxLifeTime;
    particles.minSize = SCENE.rain.minSize;
    particles.maxSize = SCENE.rain.maxSize;
    particles.emitRate = SCENE.rain.perWindow;
    particles.gravity = new Vector3(0, -SCENE.rain.speed * 0.2, 0);
    particles.color1 = new Color4(0.58, 0.76, 0.88, 0.56);
    particles.color2 = new Color4(0.76, 0.88, 0.96, 0.72);
    particles.colorDead = new Color4(0.3, 0.45, 0.55, 0);
    particles.updateSpeed = 0.01;
    particles.start();
    systems.push(particles);
  }

  return systems;
}
