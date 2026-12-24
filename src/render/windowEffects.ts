import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { ACTORS, SCENE, SCORING, WINDOW_LABELS, WORLD } from '../config';
import type { GameEvent, GameState, WindowId } from '../simulation/types';
import type { SceneViews } from './runLoop';

interface BoardFlight {
  startTick: number;
  origin: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
}

interface ShardMotion {
  origin: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
}

export interface WindowEffectsView extends SceneViews {
  dispose(): void;
}

const INNER_FACE = WORLD.wallPlane - WORLD.structure.wallThickness / 2;
const GLASS_Z = INNER_FACE + WORLD.windowFrame.glassInset;
const WINDOW_IDS: readonly WindowId[] = [0, 1, 2, 3];

function transparentMaterial(
  scene: Scene,
  name: string,
  color: string,
  alpha: number,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.emissiveColor = Color3.FromHexString(color);
  material.specularColor = Color3.Black();
  material.disableLighting = true;
  material.alpha = alpha;
  material.alphaMode = Constants.ALPHA_COMBINE;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}

function boardMaterial(boards: Mesh[][], window: WindowId, index: number): Mesh['material'] {
  return boards[window]?.[index]?.material ?? boards[window]?.[0]?.material ?? null;
}

export function createWindowEffects(
  scene: Scene,
  roots: TransformNode[],
  boards: Mesh[][],
  glass: Mesh[],
): WindowEffectsView {
  const boardCopies = WINDOW_IDS.map((window) => {
    const board = CreateBox(`window-effect-board-${window}`, WORLD.boards.size, scene);
    board.parent = roots[window] ?? null;
    board.isPickable = false;
    board.setEnabled(false);
    return board;
  });
  const boardFlights: Array<BoardFlight | null> = WINDOW_IDS.map(() => null);
  const glassStreaks = WINDOW_LABELS.map((label) =>
    scene.getMeshByName(`window-${label}-glass-streaks`),
  );

  const shardMaterial = transparentMaterial(
    scene,
    'window-shard-material',
    SCENE.palette.glass,
    0.72,
  );
  const shardSource = CreateBox('window-shard-source', { size: 1 }, scene);
  shardSource.material = shardMaterial;
  shardSource.isPickable = false;
  shardSource.isVisible = false;
  const shardPools: InstancedMesh[][] = WINDOW_IDS.map((window) =>
    Array.from({ length: ACTORS.effects.shards.count }, (_, index) => {
      const shard = shardSource.createInstance(`window-shard-${window}-${index}`);
      shard.parent = roots[window] ?? null;
      shard.scaling.set(
        ACTORS.effects.shards.size.width,
        ACTORS.effects.shards.size.height,
        ACTORS.effects.shards.size.depth,
      );
      shard.isPickable = false;
      shard.setEnabled(false);
      return shard;
    }),
  );
  const centerY = (WORLD.opening.sill + WORLD.opening.top) / 2;
  const shardMotions = shardPools.map((pool, window) =>
    pool.map((_, index): ShardMotion => {
      const angle = (index / pool.length) * Math.PI * 2 + window * 0.31;
      return {
        origin: { x: 0, y: centerY, z: GLASS_Z },
        velocity: {
          x: Math.cos(angle) * ACTORS.effects.shards.speedX,
          y: ACTORS.effects.shards.speedY * (0.72 + (index % 3) * 0.14),
          z: Math.sin(angle) * ACTORS.effects.shards.speedZ,
        },
        rotation: { x: angle * 0.3, y: angle * 0.5, z: angle },
      };
    }),
  );
  const shardStartTicks = WINDOW_IDS.map(() => -1);

  const previewMaterial = transparentMaterial(
    scene,
    'repair-board-preview-material',
    ACTORS.effects.previewColor,
    0,
  );
  const preview = CreateBox('repair-board-preview', WORLD.boards.size, scene);
  preview.parent = roots[0] ?? null;
  preview.material = previewMaterial;
  preview.isPickable = false;
  preview.setEnabled(false);

  const goldBoxRoot = new TransformNode('active-gold-box-root', scene);
  goldBoxRoot.parent = roots[0] ?? null;
  goldBoxRoot.setEnabled(false);
  const goldMaterial = new StandardMaterial('active-gold-box-material', scene);
  goldMaterial.diffuseColor = Color3.FromHexString(ACTORS.effects.goldBox.color);
  goldMaterial.emissiveColor = Color3.FromHexString(ACTORS.effects.goldBox.emissive);
  goldMaterial.specularColor = Color3.Black();
  goldMaterial.disableLighting = true;
  const goldBox = CreateBox('active-gold-box', ACTORS.effects.goldBox.size, scene);
  goldBox.parent = goldBoxRoot;
  goldBox.material = goldMaterial;
  goldBox.metadata = { goldBox: true };
  goldBox.isPickable = true;
  const goldStrapMaterial = new StandardMaterial('active-gold-box-strap-material', scene);
  goldStrapMaterial.diffuseColor = Color3.FromHexString(ACTORS.effects.goldBox.strapColor);
  goldStrapMaterial.emissiveColor = Color3.FromHexString(ACTORS.effects.goldBox.strapColor);
  goldStrapMaterial.specularColor = Color3.Black();
  goldStrapMaterial.disableLighting = true;
  for (const [index, strap] of ACTORS.effects.goldBox.straps.entries()) {
    const mesh = CreateBox(`active-gold-box-strap-${index}`, strap.size, scene);
    mesh.parent = goldBoxRoot;
    mesh.position.set(strap.position.x, strap.position.y, strap.position.z);
    mesh.material = goldStrapMaterial;
    mesh.isPickable = false;
  }

  const stopShards = (window: WindowId): void => {
    shardStartTicks[window] = -1;
    shardPools[window]?.forEach((shard) => shard.setEnabled(false));
  };

  const syncBoardFlight = (window: WindowId, tick: number): void => {
    const flight = boardFlights[window];
    const board = boardCopies[window];
    if (!flight || !board) return;
    const age = tick - flight.startTick;
    if (age < 0 || age > ACTORS.effects.boardFly.durationTicks) {
      if (age > ACTORS.effects.boardFly.durationTicks) {
        board.setEnabled(false);
        boardFlights[window] = null;
      }
      return;
    }
    const drift = ACTORS.effects.boardFly.drift;
    const spin = ACTORS.effects.boardFly.spin;
    board.position.set(
      flight.origin.x + drift.x * age,
      flight.origin.y + drift.y * age - ACTORS.effects.boardFly.gravity * age * age,
      flight.origin.z + drift.z * age,
    );
    board.rotation.set(
      flight.rotation.x + spin.x * age,
      flight.rotation.y + spin.y * age,
      flight.rotation.z + spin.z * age,
    );
  };

  const syncShards = (window: WindowId, tick: number): void => {
    const startTick = shardStartTicks[window];
    const pool = shardPools[window];
    const motions = shardMotions[window];
    if (!pool || !motions || startTick === undefined || startTick < 0) return;
    const age = tick - startTick;
    if (age < 0) return;
    if (age > ACTORS.effects.shards.durationTicks) {
      stopShards(window);
      return;
    }
    pool.forEach((shard, index) => {
      const motion = motions[index];
      if (!motion) return;
      const velocity = motion.velocity;
      shard.position.set(
        motion.origin.x + velocity.x * age,
        motion.origin.y + velocity.y * age - ACTORS.effects.shards.gravity * age * age,
        motion.origin.z + velocity.z * age,
      );
      shard.rotation.set(
        motion.rotation.x + ACTORS.effects.shards.spin * age,
        motion.rotation.y + ACTORS.effects.shards.spin * age * 0.7,
        motion.rotation.z + ACTORS.effects.shards.spin * age,
      );
    });
  };

  const setBoardFlight = (
    event: Extract<GameEvent, { type: 'BoardBroken' }>,
    state: GameState,
  ): void => {
    const window = event.window;
    const board = boards[window]?.[event.boards];
    const copy = boardCopies[window];
    if (!board || !copy) return;
    copy.position.copyFrom(board.position);
    copy.rotation.copyFrom(board.rotation);
    copy.scaling.copyFrom(board.scaling);
    copy.material = boardMaterial(boards, window, event.boards);
    copy.setEnabled(true);
    boardFlights[window] = {
      startTick: Math.max(0, state.tick - 1),
      origin: { x: board.position.x, y: board.position.y, z: board.position.z },
      rotation: { x: board.rotation.x, y: board.rotation.y, z: board.rotation.z },
    };
    if (event.boards === 0) {
      shardStartTicks[window] = Math.max(0, state.tick - 1);
      shardPools[window]?.forEach((shard) => shard.setEnabled(true));
    }
  };

  return {
    beforeStep: () => {},
    sync: (state, interpolation) => {
      const tick = Math.max(0, state.tick - 1 + interpolation);
      for (const window of WINDOW_IDS) {
        const windowState = state.windows[window];
        const glazed = (windowState?.boards ?? 0) > 0;
        glass[window]?.setEnabled(glazed);
        glassStreaks[window]?.setEnabled(glazed);
        syncBoardFlight(window, tick);
        syncShards(window, tick);
      }

      const repair = state.player.repair;
      const repairWindow = repair ? state.windows[repair.window] : undefined;
      const repairBoard = repair ? boards[repair.window]?.[repairWindow?.boards ?? -1] : undefined;
      if (repair && repairBoard && (repairWindow?.boards ?? 0) < WORLD.boards.heights.length) {
        preview.parent = roots[repair.window] ?? null;
        preview.position.copyFrom(repairBoard.position);
        preview.rotation.copyFrom(repairBoard.rotation);
        const repairProgress = Math.max(0, repair.progress - 1 + interpolation);
        const progress = Math.min(1, repairProgress / SCORING.repairTicks);
        preview.position.y += ACTORS.effects.previewOffsetY * (1 - progress);
        previewMaterial.alpha = ACTORS.effects.previewAlpha * progress;
        preview.setEnabled(true);
      } else {
        preview.setEnabled(false);
      }

      const activeGoldBox = state.goldBox;
      if (activeGoldBox) {
        const config = ACTORS.effects.goldBox;
        goldBoxRoot.parent = roots[activeGoldBox.window] ?? null;
        goldBoxRoot.position.set(
          config.x,
          config.y + Math.sin((tick / config.bobPeriod) * Math.PI * 2) * config.bob,
          config.z,
        );
        goldBoxRoot.rotation.y = tick * config.turnSpeed;
        goldBoxRoot.setEnabled(true);
      } else {
        goldBoxRoot.setEnabled(false);
      }
    },
    handleEvents: (events, state) => {
      for (const event of events) {
        if (event.type === 'BoardBroken') setBoardFlight(event, state);
        if (event.type === 'BoardPlaced') stopShards(event.window);
      }
    },
    reset: (state) => {
      boardFlights.fill(null);
      boardCopies.forEach((board) => board.setEnabled(false));
      for (const window of WINDOW_IDS) stopShards(window);
      preview.setEnabled(false);
      goldBoxRoot.setEnabled(false);
      for (const window of WINDOW_IDS) {
        const glazed = (state.windows[window]?.boards ?? 0) > 0;
        glass[window]?.setEnabled(glazed);
        glassStreaks[window]?.setEnabled(glazed);
      }
    },
    dispose: () => {
      boardCopies.forEach((board) => board.dispose(false, false));
      shardPools.forEach((pool) => pool.forEach((shard) => shard.dispose(false, false)));
      shardSource.dispose(false, false);
      preview.dispose(false, false);
      goldBoxRoot.dispose(false, false);
      shardMaterial.dispose(false, false);
      previewMaterial.dispose(false, false);
      goldMaterial.dispose(false, false);
      goldStrapMaterial.dispose(false, false);
    },
  };
}
