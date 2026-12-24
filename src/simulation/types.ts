import type { EnemyKind, GameMode, WeaponId } from '../config';
import type { GameEvent } from './events';

export type { EnemyKind, GameMode, WeaponId };
export type { GameEvent };

/** Window letters A, B, C, D. */
export type WindowId = 0 | 1 | 2 | 3;

/** Enemies that are still held back by the 24 alive cap are not enemies yet: see `pending`. */
export type EnemyPhase = 'walking' | 'queued' | 'attacking' | 'climbing' | 'inside' | 'dead';

export type RunStatus = 'running' | 'survived' | 'overrun';

export interface TickInput {
  /** Left button is held. */
  readonly fire: boolean;
  /** Left button went down this tick. */
  readonly fireEdge: boolean;
  /** Right button or E is held and the player looks at this window. */
  readonly repairWindow: WindowId | null;
  /** Free Move: walking, relative to the view. Each axis from -1 to 1. */
  readonly move?: { readonly forward: number; readonly right: number; readonly yaw: number };
  /** Free Move: R went down this tick. */
  readonly reload?: boolean;
}

export interface FireRequest {
  readonly weapon: WeaponId;
  readonly pellets: number;
  readonly spread: number;
}

export type PelletResult =
  | { readonly target: 'miss' }
  | { readonly target: 'goldBox' }
  | { readonly target: 'enemy'; readonly enemyId: number; readonly head: boolean };

/** Implemented by render with ray casting. One result per pellet. */
export type ShotResolver = (request: FireRequest) => readonly PelletResult[];

export interface Enemy {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly window: WindowId;
  readonly wave: number;
  phase: EnemyPhase;
  hp: number;
  /** Distance from the player along the window axis, in metres. */
  distance: number;
  /** Ticks spent on the current action: boards, climbing or hitting the player. */
  timer: number;
  /** Free Move, once inside: position on the floor, and the direction it faces. */
  x?: number;
  z?: number;
  heading?: number;
}

export interface ScheduledSpawn {
  readonly tick: number;
  readonly window: WindowId;
  readonly kind: EnemyKind;
  readonly wave: number;
}

export type IncidentOutcome = 'open' | 'answered' | 'missed';

export interface Incident {
  readonly window: WindowId;
  readonly startTick: number;
  endTick: number | null;
  outcome: IncidentOutcome;
}

export interface WindowState {
  boards: number;
  /** Enemy ids in order. Index 0 holds the front slot until that enemy is inside or dead. */
  queue: number[];
  incident: Incident | null;
}

export interface PlayerState {
  hp: number;
  /** Position on the floor in metres, from the centre of the cabin. Fixed at 0 in Sprint. */
  x: number;
  z: number;
  weapon: WeaponId;
  ammo: number;
  /** First tick at which the weapon may fire again. Can be fractional (Arc Rifle). */
  nextShotTick: number;
  /** Ticks of reload left, or null. */
  reload: number | null;
  repair: { window: WindowId; progress: number } | null;
}

export interface GoldBox {
  readonly window: WindowId;
  readonly expiresTick: number;
  /** Index of the reward in the config table (block that just ended, minus 1). */
  readonly rewardIndex: number;
}

export interface Stats {
  kills: number;
  headshots: number;
  shots: number;
  hits: number;
  /** Health the player lost. */
  damageTaken: number;
  repairs: number;
  /** Blocks that ended with none of their enemies left. */
  cleared: number;
  /** Highest combo reached in the run. */
  bestCombo: number;
}

export interface GameState {
  readonly mode: GameMode;
  tick: number;
  status: RunStatus;
  player: PlayerState;
  windows: WindowState[];
  enemies: Enemy[];
  nextEnemyId: number;
  schedule: readonly ScheduledSpawn[];
  scheduleIndex: number;
  /** Due spawns waiting for the alive cap, in order. */
  pending: ScheduledSpawn[];
  score: number;
  combo: number;
  lastKillTick: number | null;
  goldBox: GoldBox | null;
  stats: Stats;
  incidents: Incident[];
  events: GameEvent[];
}
