import { ENEMIES, QUEUE_SPACING, SPAWN_Z, WORLD } from '../config';
import { makeEnemy } from './enemies';
import { createGameState } from './state';
import { step } from './step';
import type {
  Enemy,
  EnemyKind,
  EnemyPhase,
  FireRequest,
  GameEvent,
  GameMode,
  GameState,
  PelletResult,
  ShotResolver,
  TickInput,
  WindowId,
} from './types';
import { getWindow } from './windows';

export const IDLE: TickInput = { fire: false, fireEdge: false, repairWindow: null };

export function input(overrides: Partial<TickInput> = {}): TickInput {
  return { ...IDLE, ...overrides };
}

/** A new game with no scheduled spawns, so tests control every enemy. */
export function emptyState(mode: GameMode = 'sprint'): GameState {
  const state = createGameState(mode);
  state.schedule = [];
  return state;
}

export interface AddEnemyOptions {
  readonly window: WindowId;
  readonly phase?: EnemyPhase;
  readonly kind?: EnemyKind;
  readonly distance?: number;
  readonly wave?: number;
  readonly timer?: number;
}

function defaultDistance(phase: EnemyPhase, queueIndex: number): number {
  switch (phase) {
    case 'attacking':
    case 'climbing':
      return WORLD.waitZ;
    case 'queued':
      return WORLD.waitZ + queueIndex * QUEUE_SPACING;
    case 'inside':
      return WORLD.landZ;
    default:
      return SPAWN_Z;
  }
}

/** Test helper: puts an enemy straight into a phase, at the end of its window queue. */
export function addEnemy(state: GameState, options: AddEnemyOptions): Enemy {
  const kind = options.kind ?? 'walker';
  const window = getWindow(state, options.window);
  const enemy = makeEnemy(state, options.window, kind, options.wave ?? 1);
  enemy.phase = options.phase ?? 'walking';
  enemy.hp = enemy.phase === 'dead' ? 0 : ENEMIES[kind].hp;
  enemy.distance = options.distance ?? defaultDistance(enemy.phase, window.queue.length);
  enemy.timer = options.timer ?? 0;
  state.enemies.push(enemy);
  if (enemy.phase !== 'dead' && enemy.phase !== 'inside') window.queue.push(enemy.id);
  return enemy;
}

export function pellets(request: FireRequest, result: PelletResult): PelletResult[] {
  return Array.from({ length: request.pellets }, () => result);
}

export const missAll: ShotResolver = (request) => pellets(request, { target: 'miss' });

export function hitAll(enemyId: number, head = false): ShotResolver {
  return (request) => pellets(request, { target: 'enemy', enemyId, head });
}

/** Records every request the simulation sends to the resolver. */
export function recordingResolver(inner: ShotResolver = missAll): {
  resolver: ShotResolver;
  requests: FireRequest[];
} {
  const requests: FireRequest[] = [];
  return {
    requests,
    resolver: (request) => {
      requests.push(request);
      return inner(request);
    },
  };
}

/** Runs `count` ticks and returns the events of each tick. */
export function runTicks(
  state: GameState,
  count: number,
  tickInput: TickInput = IDLE,
  resolver: ShotResolver = missAll,
): GameEvent[][] {
  const perTick: GameEvent[][] = [];
  for (let i = 0; i < count; i += 1) {
    step(state, tickInput, resolver);
    perTick.push([...state.events]);
  }
  return perTick;
}

export function setBoards(state: GameState, window: WindowId, boards: number): void {
  getWindow(state, window).boards = boards;
}
