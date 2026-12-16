import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { SCENE } from '../config';
import type { PelletResult, ShotResolver } from '../simulation/types';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function pelletDirections(
  pellets: number,
  spread: number,
): { yaw: number; pitch: number }[] {
  if (!Number.isInteger(pellets) || pellets < 0) {
    throw new RangeError(`Pellet count must be a non-negative integer: ${pellets}`);
  }
  if (!Number.isFinite(spread) || spread < 0) {
    throw new RangeError(`Pellet spread must be a non-negative finite number: ${spread}`);
  }
  if (pellets === 0) return [];

  return Array.from({ length: pellets }, (_, index) => {
    if (index === 0 || pellets === 1 || spread === 0) return { yaw: 0, pitch: 0 };

    const ringIndex = index - 1;
    const radius = spread * Math.sqrt((ringIndex + 1) / (pellets - 1));
    const angle = ringIndex * GOLDEN_ANGLE;
    return { yaw: Math.cos(angle) * radius, pitch: Math.sin(angle) * radius };
  });
}

export function pelletResultFromMetadata(metadata: unknown): PelletResult | null {
  if (typeof metadata !== 'object' || metadata === null) return null;
  const target = metadata as Record<string, unknown>;
  if (target.goldBox === true) return { target: 'goldBox' };
  if (typeof target.enemyId === 'number' && typeof target.head === 'boolean') {
    return { target: 'enemy', enemyId: target.enemyId, head: target.head };
  }
  return null;
}

export function createShotResolver(scene: Scene, camera: UniversalCamera): ShotResolver {
  return (request) => {
    const origin = camera.globalPosition.clone();
    return pelletDirections(request.pellets, request.spread).map(({ yaw, pitch }) => {
      const worldYaw = camera.rotation.y + yaw;
      const worldPitch = camera.rotation.x + pitch;
      const cosPitch = Math.cos(worldPitch);
      const direction = new Vector3(
        Math.sin(worldYaw) * cosPitch,
        -Math.sin(worldPitch),
        Math.cos(worldYaw) * cosPitch,
      );
      const ray = new Ray(origin, direction, SCENE.aim.maxDistance);
      const hit = scene.pickWithRay(ray, (mesh) => mesh.isEnabled() && mesh.isPickable);
      if (!hit?.hit || !hit.pickedMesh) return { target: 'miss' };
      return pelletResultFromMetadata(hit.pickedMesh.metadata) ?? { target: 'miss' };
    });
  };
}
