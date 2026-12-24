import { ACTORS, ENEMIES, SCENE, TICK_RATE, WEAPONS, WINDOW_COUNT, WORLD } from '../config';
import { createGameState } from '../simulation/state';
import { step } from '../simulation/step';
import type {
  Enemy,
  EnemyKind,
  EnemyPhase,
  GameEvent,
  GameMode,
  GameState,
  TickInput,
  WeaponId,
  WindowId,
} from '../simulation/types';
import { createShotResolver } from './aim';
import type { InputBinding, MouseState } from './input';
import type { LookState } from './look';
import { lookedWindow, windowYaw } from './look';
import type { Renderer } from './createRenderer';
import { footstepsBetween, headBobOffset } from './walk';

const TICK_MS = 1000 / TICK_RATE;
const WINDOW_IDS: readonly WindowId[] = [0, 1, 2, 3];

export interface FrameAdvance {
  ticks: number;
  accumulatorMs: number;
}

export interface StageOffset {
  y: number;
  z: number;
}

export interface SceneViews {
  beforeStep(state: GameState): void;
  sync(state: GameState, interpolation: number): void;
  handleEvents(events: readonly GameEvent[], state: GameState): void;
  reset(state: GameState): void;
  aimAt?(
    state: GameState,
    window: WindowId,
    part: DebugAimPart,
    enemyId?: number,
  ): LookState | null;
  setVisible?(visible: boolean): void;
  setStageOffset?(offsetY: number): void;
  setStageDepthOffset?(offsetZ: number): void;
  setStageEnemyOffsets?(offsets: ReadonlyMap<number, StageOffset>): void;
  dispose?(): void;
}

export function combineSceneViews(views: readonly SceneViews[]): SceneViews {
  return {
    beforeStep: (state) => views.forEach((view) => view.beforeStep(state)),
    sync: (state, interpolation) => views.forEach((view) => view.sync(state, interpolation)),
    handleEvents: (events, state) => views.forEach((view) => view.handleEvents(events, state)),
    reset: (state) => views.forEach((view) => view.reset(state)),
    aimAt: (state, window, part, enemyId) => {
      for (const view of views) {
        const look = view.aimAt?.(state, window, part, enemyId);
        if (look) return look;
      }
      return null;
    },
    setVisible: (visible) => views.forEach((view) => view.setVisible?.(visible)),
    setStageOffset: (offsetY) => views.forEach((view) => view.setStageOffset?.(offsetY)),
    setStageDepthOffset: (offsetZ) => views.forEach((view) => view.setStageDepthOffset?.(offsetZ)),
    setStageEnemyOffsets: (offsets) =>
      views.forEach((view) => view.setStageEnemyOffsets?.(offsets)),
    dispose: () => views.forEach((view) => view.dispose?.()),
  };
}

export type DebugAimPart = 'head' | 'body' | 'goldBox';

export type DebugScenario =
  | 'zombie-walker'
  | 'zombie-runner'
  | 'zombie-brute'
  | 'zombie-at-boards'
  | 'zombie-climbing'
  | 'weapon-sentinel'
  | 'weapon-sentinel-firing'
  | 'weapon-reloading'
  | 'weapon-arc-rifle'
  | 'weapon-arc-rifle-firing'
  | 'weapon-breaker'
  | 'weapon-breaker-firing'
  | 'window-board-fall'
  | 'window-shards'
  | 'window-repair-preview'
  | 'window-glass'
  | 'gold-box'
  | 'draw-call-stress';

export interface DebugSnapshot {
  captured: boolean;
  buttons: Pick<MouseState, 'left' | 'leftEdge' | 'right'>;
  tick: number;
  status: GameState['status'];
  boards: number[];
  enemies: GameState['enemies'];
  stats: GameState['stats'];
  player: GameState['player'];
  eventsSeen: GameEvent[];
}

export interface DebugHook {
  advance(ticks: number): void;
  snapshot(): DebugSnapshot | null;
  aimAt(window: WindowId, part: DebugAimPart, enemyId?: number): void;
  stage(scenario: DebugScenario): void;
}

function stagedEnemy(
  state: GameState,
  kind: EnemyKind,
  phase: EnemyPhase,
  distance: number,
  timer: number,
  laneIndex?: number,
): Enemy {
  const id = state.nextEnemyId;
  state.nextEnemyId += 1;
  const enemy: Enemy = {
    id,
    kind,
    window: 0,
    wave: 1,
    phase,
    hp: ENEMIES[kind].hp,
    distance,
    timer,
  };
  state.enemies.push(enemy);
  const window = state.windows[0];
  if (!window) throw new RangeError('Window A is not available');
  const targetLane = laneIndex ?? window.queue.length;
  while (window.queue.length < targetLane) {
    window.queue.push(-id - window.queue.length - 1);
  }
  window.queue.push(id);
  return enemy;
}

export interface RunLoopHooks {
  /** Events of one tick, right after the simulation stepped. */
  onEvents?(events: readonly GameEvent[], state: GameState): void;
  /** Once per frame while a run is loaded. */
  onFrame?(state: GameState): void;
  /** Once, on the tick the run ends. */
  onRunEnd?(state: GameState): void;
  /** One call per footstep while the player walks. */
  onFootstep?(): void;
  /** Reduced motion turns the head bob off. */
  reducedMotion?(): boolean;
}

export interface RunLoop {
  start(): void;
  startRun(mode?: GameMode): void;
  /** Drops the run and shows the empty cabin again. */
  clear(): void;
  frame(deltaMs: number): void;
  dispose(): void;
}

export function advanceFrameTime(accumulatorMs: number, deltaMs: number): FrameAdvance {
  const pending = Math.max(0, Number.isFinite(accumulatorMs) ? accumulatorMs : 0);
  const elapsed = Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0);
  const total = pending + elapsed;
  const availableTicks = Math.floor((total + Number.EPSILON) / TICK_MS);
  return {
    ticks: Math.min(availableTicks, ACTORS.loop.maxTicksPerFrame),
    accumulatorMs: Math.max(0, total - availableTicks * TICK_MS),
  };
}

export function frameDeltaForRun(deltaMs: number, ignoreFrameDelta: boolean): number {
  return ignoreFrameDelta ? 0 : deltaMs;
}

/** What the keyboard adds in Free Move: walking, hold E, and the R press of this frame. */
export interface WalkInput {
  readonly move: { readonly forward: number; readonly right: number; readonly yaw: number };
  readonly reload: boolean;
  readonly build: boolean;
}

export function tickInputsForFrame(
  mouse: MouseState,
  ticks: number,
  repairWindow: WindowId | null,
  walk?: WalkInput,
): TickInput[] {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new RangeError(`Tick count must be a non-negative integer: ${ticks}`);
  }
  return Array.from({ length: ticks }, (_, index) => {
    const active = mouse.captured;
    const fireEdge = active && mouse.leftEdge && index === 0;
    const base: TickInput = {
      fire: active && (mouse.left || fireEdge),
      fireEdge,
      repairWindow: active && (mouse.right || walk?.build === true) ? repairWindow : null,
    };
    if (!walk) return base;
    return {
      ...base,
      move: active ? walk.move : { forward: 0, right: 0, yaw: walk.move.yaw },
      reload: active && walk.reload && index === 0,
    };
  });
}

export function createRunLoop(
  renderer: Renderer,
  input: InputBinding,
  views: SceneViews,
  hooks: RunLoopHooks = {},
): RunLoop {
  let state: GameState | null = null;
  let accumulatorMs = 0;
  let ignoreNextFrameDelta = false;
  let lastBoards: number[] = [];
  let eventsSeen: GameEvent[] = [];
  let walked = 0;
  let previousPlayer = { x: 0, z: 0 };
  const resolve = createShotResolver(renderer.scene, renderer.camera);

  /** The camera sits on the player's position, with a light bob that follows the steps. */
  const placeCamera = (current: GameState, interpolation: number): void => {
    const alpha = Math.max(0, Math.min(1, interpolation));
    const { player } = current;
    renderer.setPosition(
      previousPlayer.x + (player.x - previousPlayer.x) * alpha,
      previousPlayer.z + (player.z - previousPlayer.z) * alpha,
      headBobOffset(walked, hooks.reducedMotion?.() ?? false),
    );
  };

  /** Keys and view for the ticks of one frame. E builds in both modes; the rest is Free Move. */
  const inputsForFrame = (ticks: number): TickInput[] => {
    const keys = input.keys();
    const read = input.read();
    const mouse = { ...read, right: read.right || keys.build };
    const look = input.getLook();
    const walk: WalkInput | undefined =
      state?.mode === 'freeMove'
        ? {
            move: { forward: keys.forward, right: keys.right, yaw: look.yaw },
            reload: keys.reload,
            build: keys.build,
          }
        : undefined;
    const window = mouse.right
      ? lookedWindow(look.yaw, look.pitch, state?.player.x ?? 0, state?.player.z ?? 0)
      : null;
    return tickInputsForFrame(mouse, ticks, window, walk);
  };

  const syncBoards = (): void => {
    if (!state) return;
    for (let index = 0; index < WINDOW_COUNT; index += 1) {
      const windowState = state.windows[index];
      if (!windowState) continue;
      if (lastBoards[index] !== windowState.boards) {
        renderer.setBoards(index, windowState.boards);
        lastBoards[index] = windowState.boards;
      }
    }
  };

  const syncState = (interpolation: number): void => {
    if (!state) return;
    syncBoards();
    views.sync(state, interpolation);
    placeCamera(state, interpolation);
    hooks.onFrame?.(state);
  };

  const startRun = (mode: GameMode = 'sprint'): void => {
    state = createGameState(mode);
    walked = 0;
    previousPlayer = { x: 0, z: 0 };
    accumulatorMs = 0;
    ignoreNextFrameDelta = true;
    lastBoards = [];
    eventsSeen = [];
    views.setStageOffset?.(0);
    views.setStageDepthOffset?.(0);
    views.setStageEnemyOffsets?.(new Map());
    views.reset(state);
    syncState(0);
  };

  const clear = (): void => {
    state = createGameState();
    walked = 0;
    previousPlayer = { x: 0, z: 0 };
    renderer.setPosition(0, 0, 0);
    accumulatorMs = 0;
    ignoreNextFrameDelta = false;
    lastBoards = [];
    eventsSeen = [];
    views.reset(state);
    syncBoards();
    views.sync(state, 0);
    state = null;
  };

  const tick = (tickInput: TickInput): void => {
    if (!state || state.status !== 'running') return;
    const before = { x: state.player.x, z: state.player.z };
    views.beforeStep(state);
    step(state, tickInput, resolve);
    previousPlayer = before;
    const moved = Math.hypot(state.player.x - before.x, state.player.z - before.z);
    if (moved > 0) {
      const next = walked + moved;
      for (
        let index = footstepsBetween(walked, next, hooks.reducedMotion?.() ?? false);
        index > 0;
        index -= 1
      ) {
        hooks.onFootstep?.();
      }
      walked = next;
    }
    const events = [...state.events];
    eventsSeen.push(...events);
    views.handleEvents(events, state);
    syncBoards();
    hooks.onEvents?.(events, state);
    if (events.some((event) => event.type === 'RunEnd')) hooks.onRunEnd?.(state);
  };

  const advance = (ticks: number): void => {
    if (!Number.isInteger(ticks) || ticks < 0) {
      throw new RangeError(`Tick count must be a non-negative integer: ${ticks}`);
    }
    if (!state) startRun();
    const tickInputs = inputsForFrame(ticks);
    for (const tickInput of tickInputs) tick(tickInput);
    if (tickInputs.length > 0) {
      input.consumeEdge();
      input.consumeReload();
    }
    syncState(0);
    if (state) placeCamera(state, 1);
  };

  const stage = (scenario: DebugScenario): void => {
    const staged = createGameState();
    staged.tick = 300;
    if (scenario === 'zombie-walker') staged.tick = SCENE.staging.walkerTick;
    if (scenario === 'zombie-runner') staged.tick = SCENE.staging.runnerTick;
    if (scenario === 'zombie-brute') staged.tick = SCENE.staging.bruteTick;
    staged.status = 'survived';
    staged.schedule = [];
    staged.scheduleIndex = 0;
    staged.pending = [];
    for (const window of staged.windows) {
      window.boards = 3;
      window.queue = [];
      window.incident = null;
    }
    const windowA = staged.windows[0];
    if (!windowA) throw new RangeError('Window A is not available');

    let shot: WeaponId | null = null;
    let windowEvent: GameEvent | null = null;
    let advanceTicks = 0;
    const selectWeapon = (weapon: WeaponId): void => {
      staged.player.weapon = weapon;
      staged.player.ammo = WEAPONS[weapon].magazine;
    };

    switch (scenario) {
      case 'zombie-walker':
        windowA.boards = 0;
        stagedEnemy(
          staged,
          'walker',
          'inside',
          SCENE.staging.walkerDistance,
          26,
          SCENE.staging.centerLane,
        );
        break;
      case 'zombie-runner':
        windowA.boards = 0;
        stagedEnemy(
          staged,
          'runner',
          'walking',
          SCENE.staging.runnerDistance,
          26,
          SCENE.staging.centerLane,
        );
        break;
      case 'zombie-brute':
        windowA.boards = 0;
        stagedEnemy(
          staged,
          'brute',
          'inside',
          SCENE.staging.bruteDistance,
          26,
          SCENE.staging.centerLane,
        );
        break;
      case 'zombie-at-boards': {
        windowA.boards = 2;
        stagedEnemy(
          staged,
          'walker',
          'attacking',
          SCENE.staging.boardDistance,
          SCENE.staging.boardTimer,
          SCENE.staging.centerLane,
        );
        stagedEnemy(staged, 'runner', 'inside', SCENE.staging.boardSecondaryDistance, 0);
        break;
      }
      case 'zombie-climbing':
        windowA.boards = 0;
        stagedEnemy(
          staged,
          'walker',
          'climbing',
          WORLD.waitZ,
          SCENE.staging.climbTimer,
          SCENE.staging.centerLane,
        );
        break;
      case 'weapon-sentinel':
        selectWeapon('sentinel');
        break;
      case 'weapon-sentinel-firing':
        selectWeapon('sentinel');
        shot = 'sentinel';
        break;
      case 'weapon-reloading':
        selectWeapon('sentinel');
        staged.player.reload = 32;
        break;
      case 'weapon-arc-rifle':
        selectWeapon('arc');
        break;
      case 'weapon-arc-rifle-firing':
        selectWeapon('arc');
        shot = 'arc';
        break;
      case 'weapon-breaker':
        selectWeapon('breaker');
        break;
      case 'weapon-breaker-firing':
        selectWeapon('breaker');
        shot = 'breaker';
        break;
      case 'window-board-fall': {
        windowA.boards = 2;
        const enemy = stagedEnemy(
          staged,
          'walker',
          'attacking',
          WORLD.waitZ,
          45,
          SCENE.staging.centerLane,
        );
        windowEvent = { type: 'BoardBroken', window: 0, boards: 2, enemyId: enemy.id };
        advanceTicks = 16;
        break;
      }
      case 'window-shards': {
        windowA.boards = 0;
        const enemy = stagedEnemy(
          staged,
          'walker',
          'climbing',
          WORLD.waitZ,
          39,
          SCENE.staging.centerLane,
        );
        windowEvent = { type: 'BoardBroken', window: 0, boards: 0, enemyId: enemy.id };
        advanceTicks = 16;
        break;
      }
      case 'window-repair-preview':
        windowA.boards = 2;
        staged.player.repair = { window: 0, progress: 36 };
        break;
      case 'window-glass':
        break;
      case 'gold-box':
        staged.goldBox = { window: 0, expiresTick: staged.tick + 720, rewardIndex: 0 };
        break;
      case 'draw-call-stress':
        for (let index = 0; index < 8; index += 1) {
          stagedEnemy(staged, 'walker', 'inside', 2.8 + (index % 3) * 0.12, index * 9);
        }
        break;
      default: {
        const neverScenario: never = scenario;
        throw new RangeError(`Unknown debug scenario: ${neverScenario}`);
      }
    }

    state = staged;
    accumulatorMs = 0;
    lastBoards = [];
    eventsSeen = [];
    views.setVisible?.(!scenario.startsWith('zombie-'));
    views.reset(staged);
    const centeredPose =
      scenario === 'zombie-walker' || scenario === 'zombie-runner' || scenario === 'zombie-brute';
    const climbingPose = scenario === 'zombie-climbing';
    const boardPose = scenario === 'zombie-at-boards';
    const centeredOffsetY =
      scenario === 'zombie-walker'
        ? SCENE.staging.walkerOffsetY
        : scenario === 'zombie-runner'
          ? SCENE.staging.runnerOffsetY
          : scenario === 'zombie-brute'
            ? SCENE.staging.bruteOffsetY
            : 0;
    views.setStageOffset?.(
      centeredPose ? centeredOffsetY : climbingPose ? SCENE.staging.climbOffsetY : 0,
    );
    views.setStageDepthOffset?.(climbingPose ? SCENE.staging.climbOffsetZ : 0);
    const enemyOffsets = new Map<number, StageOffset>();
    if (boardPose) {
      const attacker = staged.enemies[0];
      if (attacker) {
        enemyOffsets.set(attacker.id, {
          y: SCENE.staging.boardOffsetY,
          z: SCENE.staging.boardDepthOffset,
        });
      }
    }
    views.setStageEnemyOffsets?.(enemyOffsets);
    const combatReference = scenario === 'zombie-at-boards' || scenario === 'zombie-climbing';
    const weaponReference =
      scenario.startsWith('weapon-') || scenario.startsWith('window-') || scenario === 'gold-box';
    input.setLook({
      yaw: windowYaw(0),
      pitch: weaponReference
        ? SCENE.staging.weaponPitch
        : combatReference
          ? SCENE.staging.combatPitch
          : SCENE.staging.cameraPitch,
    });
    syncBoards();
    if (scenario === 'window-glass') renderer.setBoards(0, 0);
    if (shot) views.handleEvents([{ type: 'Shot', weapon: shot }], staged);
    if (windowEvent) views.handleEvents([windowEvent], staged);
    staged.tick += advanceTicks;
    syncState(0);
  };

  const debugHook: DebugHook = {
    advance,
    snapshot: () => {
      if (!state) return null;
      return {
        captured: input.read().captured,
        buttons: {
          left: input.read().left,
          leftEdge: input.read().leftEdge,
          right: input.read().right,
        },
        tick: state.tick,
        status: state.status,
        boards: state.windows.map((window) => window.boards),
        enemies: state.enemies.map((enemy) => ({ ...enemy })),
        stats: { ...state.stats },
        player: {
          ...state.player,
          repair: state.player.repair ? { ...state.player.repair } : null,
        },
        eventsSeen: eventsSeen.map((event) => ({ ...event })),
      };
    },
    aimAt: (window, part, enemyId) => {
      if (!WINDOW_IDS.includes(window)) throw new RangeError(`Unknown window index: ${window}`);
      const look = state ? views.aimAt?.(state, window, part, enemyId) : null;
      input.setLook(look ?? { yaw: windowYaw(window), pitch: 0 });
    },
    stage,
  };

  const installDebugHook = (): void => {
    if (new URLSearchParams(window.location.search).get('debug') === '1') {
      window.__htn = debugHook;
    }
  };

  const removeDebugHook = (): void => {
    if (window.__htn === debugHook) delete window.__htn;
  };

  const frame = (deltaMs: number): void => {
    if (!state) return;

    const advanceTime = advanceFrameTime(
      accumulatorMs,
      frameDeltaForRun(deltaMs, ignoreNextFrameDelta),
    );
    ignoreNextFrameDelta = false;
    accumulatorMs = advanceTime.accumulatorMs;
    const tickInputs = inputsForFrame(advanceTime.ticks);
    for (const tickInput of tickInputs) tick(tickInput);
    if (tickInputs.length > 0) {
      input.consumeEdge();
      input.consumeReload();
    }
    syncState(accumulatorMs / TICK_MS);
  };

  return {
    start: () => {
      renderer.setFrameCallback(frame);
      installDebugHook();
    },
    startRun,
    clear,
    frame,
    dispose: () => {
      renderer.setFrameCallback(null);
      removeDebugHook();
    },
  };
}

declare global {
  interface Window {
    __htn?: DebugHook;
  }
}
