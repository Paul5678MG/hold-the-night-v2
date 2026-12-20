import {
  BOARDS_PER_WINDOW,
  MODE_TIMING,
  SCORING,
  TICK_RATE,
  UI,
  WAVE_COUNT,
  WEAPONS,
  WINDOW_LABELS,
} from '../config';
import type { FloorPoint } from '../simulation/geometry';
import { inBuildRange, windowCenter } from '../simulation/geometry';
import type {
  Enemy,
  EnemyPhase,
  GameEvent,
  GameMode,
  GameState,
  WindowId,
} from '../simulation/types';
import { formatClock } from './format';

const FULL_TURN = Math.PI * 2;
const WINDOW_IDS: readonly WindowId[] = [0, 1, 2, 3];

export type WarningKind = 'INSIDE' | 'CLIMBING' | 'AT WINDOW';

export type HudFlash = 'hit' | 'head' | 'kill' | 'damage';

/** Lower is worse. */
const SEVERITY: Partial<Record<EnemyPhase, number>> = { inside: 0, climbing: 1, attacking: 2 };
const WARNING_BY_PHASE: Partial<Record<EnemyPhase, WarningKind>> = {
  inside: 'INSIDE',
  climbing: 'CLIMBING',
  attacking: 'AT WINDOW',
};

export interface DangerArrow {
  /** Radians clockwise from straight ahead. */
  readonly angle: number;
  readonly window: WindowId;
  readonly kind: WarningKind;
}

export interface HudWarning {
  readonly kind: WarningKind;
  readonly window: WindowId;
  readonly text: string;
}

export interface WindowCard {
  readonly label: string;
  readonly boards: number;
  readonly text: string;
  readonly alert: boolean;
  readonly selected: boolean;
}

export interface AmmoView {
  /** Bullets left over the magazine size, for example `6 / 8`. */
  readonly text: string;
  /** 25 % of the magazine or less, and not reloading. */
  readonly low: boolean;
  readonly reloading: boolean;
  /** 0 to 1 while reloading, else 1. */
  readonly progress: number;
}

export interface HudView {
  readonly wave: string;
  readonly clock: string;
  readonly score: string;
  readonly hp: number;
  readonly weapon: string;
  readonly ammo: AmmoView;
  readonly cards: readonly WindowCard[];
  readonly warnings: readonly HudWarning[];
  readonly arrow: DangerArrow | null;
  readonly help: string | null;
}

export function waveAt(tick: number, mode: GameMode = 'sprint'): number {
  return Math.max(1, Math.min(WAVE_COUNT, Math.floor(tick / MODE_TIMING[mode].blockTicks) + 1));
}

export function secondsLeft(tick: number, mode: GameMode = 'sprint'): number {
  return Math.max(0, Math.ceil((MODE_TIMING[mode].runTicks - tick) / TICK_RATE));
}

export function wrapAngle(angle: number): number {
  const turn = ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return turn > Math.PI ? turn - FULL_TURN : turn;
}

function severity(phase: EnemyPhase): number {
  return SEVERITY[phase] ?? Number.POSITIVE_INFINITY;
}

/** Where an enemy is on the floor: its own spot once inside in Free Move, else its window. */
function enemyPoint(enemy: Enemy): FloorPoint {
  if (enemy.x !== undefined && enemy.z !== undefined) return { x: enemy.x, z: enemy.z };
  return windowCenter(enemy.window);
}

/**
 * The worst enemy: inside first, then climbing, then at a window, and the closest one on a tie.
 * The angle is seen from where the player stands.
 */
export function dangerArrow(state: GameState, yaw: number): DangerArrow | null {
  let worst: {
    window: WindowId;
    phase: EnemyPhase;
    distance: number;
    point: FloorPoint;
  } | null = null;
  for (const enemy of state.enemies) {
    const level = severity(enemy.phase);
    if (!Number.isFinite(level)) continue;
    const point = enemyPoint(enemy);
    // Outside enemies have a lane depth, which ignores where the player is standing.
    const distance =
      state.mode === 'freeMove'
        ? Math.hypot(point.x - state.player.x, point.z - state.player.z)
        : enemy.distance;
    if (
      !worst ||
      level < severity(worst.phase) ||
      (level === severity(worst.phase) && distance < worst.distance)
    ) {
      worst = {
        window: enemy.window,
        phase: enemy.phase,
        distance,
        point,
      };
    }
  }
  const kind = worst ? WARNING_BY_PHASE[worst.phase] : undefined;
  if (!worst || !kind) return null;
  const { player } = state;
  const bearing = Math.atan2(worst.point.x - player.x, worst.point.z - player.z);
  const angle = wrapAngle(bearing - yaw);
  if (Math.abs(angle) < UI.hud.arrowHideAngle) return null;
  return { angle, window: worst.window, kind };
}

export function hudWarnings(state: GameState): HudWarning[] {
  const seen = new Map<string, { kind: WarningKind; window: WindowId; level: number }>();
  for (const enemy of state.enemies) {
    const kind = WARNING_BY_PHASE[enemy.phase];
    if (!kind) continue;
    seen.set(`${kind}:${enemy.window}`, {
      kind,
      window: enemy.window,
      level: severity(enemy.phase),
    });
  }
  return [...seen.values()]
    .sort((a, b) => a.level - b.level || a.window - b.window)
    .slice(0, UI.hud.maxWarnings)
    .map(({ kind, window }) => ({
      kind,
      window,
      text: `${kind} · ${WINDOW_LABELS[window]}`,
    }));
}

export function windowCards(state: GameState, looked: WindowId | null): WindowCard[] {
  return WINDOW_IDS.map((window) => {
    const boards = state.windows[window]?.boards ?? 0;
    const label = WINDOW_LABELS[window];
    const bar =
      boards === 0
        ? 'OPEN'
        : '█'.repeat(boards) + '·'.repeat(Math.max(0, BOARDS_PER_WINDOW - boards));
    const alert = state.enemies.some(
      (enemy) => enemy.window === window && severity(enemy.phase) < Number.POSITIVE_INFINITY,
    );
    return {
      label,
      boards,
      text: `${label} ${bar}${alert ? ' !' : ''}`,
      alert,
      selected: looked === window,
    };
  });
}

export function helpText(state: GameState, looked: WindowId | null): string | null {
  const { player } = state;
  if (player.reload !== null) {
    const seconds = (player.reload / TICK_RATE).toFixed(UI.hud.helpReloadDecimals);
    return `RELOADING · ${seconds} S`;
  }
  if (player.repair) {
    const percent = Math.round((player.repair.progress / SCORING.repairTicks) * 100);
    return `PLACING WOOD · ${Math.min(100, percent)}%`;
  }
  if (state.goldBox) {
    return `GOLD BOX AT WINDOW ${WINDOW_LABELS[state.goldBox.window]} · SHOOT IT`;
  }
  if (looked !== null && (state.windows[looked]?.boards ?? BOARDS_PER_WINDOW) < BOARDS_PER_WINDOW) {
    if (state.mode === 'freeMove') {
      return inBuildRange(state, looked) ? 'HOLD E · PLACE BOARD' : 'GET CLOSER';
    }
    return `WINDOW ${WINDOW_LABELS[looked]} · HOLD RIGHT TO PLACE WOOD`;
  }
  return null;
}

/** Crosshair and screen feedback for the events of one tick. */
export function flashesForTick(events: readonly GameEvent[], hitsGained: number): HudFlash[] {
  const flashes: HudFlash[] = [];
  let killed = false;
  for (const event of events) {
    if (event.type === 'Kill') {
      killed = true;
      flashes.push(event.head ? 'head' : 'kill');
    } else if (event.type === 'PlayerHit') {
      flashes.push('damage');
    }
  }
  if (hitsGained > 0 && !killed) flashes.push('hit');
  return flashes;
}

export function weaponText(state: GameState): string {
  return UI.weaponLabels[state.player.weapon];
}

/** The ammo counter, the same in both modes. */
export function ammoView(state: GameState): AmmoView {
  const { player } = state;
  const { magazine, reloadTicks } = WEAPONS[player.weapon];
  const reloading = player.reload !== null;
  const progress =
    player.reload === null ? 1 : Math.min(1, Math.max(0, 1 - player.reload / reloadTicks));
  return {
    text: `${player.ammo} / ${magazine}`,
    low: !reloading && player.ammo <= magazine * UI.hud.lowAmmoFraction,
    reloading,
    progress,
  };
}

export function buildHudView(
  state: GameState,
  look: { yaw: number },
  looked: WindowId | null,
): HudView {
  return {
    wave: `WAVE ${waveAt(state.tick, state.mode)}`,
    clock: formatClock(secondsLeft(state.tick, state.mode)),
    score: `${Math.round(state.score)} PTS`,
    hp: Math.max(0, Math.round(state.player.hp)),
    weapon: weaponText(state),
    ammo: ammoView(state),
    cards: windowCards(state, looked),
    warnings: hudWarnings(state),
    arrow: dangerArrow(state, look.yaw),
    help: helpText(state, looked),
  };
}
