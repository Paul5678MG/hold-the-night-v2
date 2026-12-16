import { ACTORS, TICK_RATE, WINDOW_COUNT } from '../config';
import { createGameState } from '../simulation/state';
import { step } from '../simulation/step';
import type { GameEvent, GameState, TickInput, WindowId } from '../simulation/types';
import { createShotResolver } from './aim';
import type { InputBinding, MouseState } from './input';
import type { LookState } from './look';
import { lookedWindow, windowYaw } from './look';
import type { Renderer } from './createRenderer';

const TICK_MS = 1000 / TICK_RATE;
const WINDOW_IDS: readonly WindowId[] = [0, 1, 2, 3];

export interface FrameAdvance {
  ticks: number;
  accumulatorMs: number;
}

export interface SceneViews {
  beforeStep(state: GameState): void;
  sync(state: GameState, interpolation: number): void;
  handleEvents(events: readonly GameEvent[], state: GameState): void;
  reset(state: GameState): void;
  aimAt?(state: GameState, window: WindowId, part: DebugAimPart): LookState | null;
  dispose?(): void;
}

export function combineSceneViews(views: readonly SceneViews[]): SceneViews {
  return {
    beforeStep: (state) => views.forEach((view) => view.beforeStep(state)),
    sync: (state, interpolation) => views.forEach((view) => view.sync(state, interpolation)),
    handleEvents: (events, state) => views.forEach((view) => view.handleEvents(events, state)),
    reset: (state) => views.forEach((view) => view.reset(state)),
    aimAt: (state, window, part) => {
      for (const view of views) {
        const look = view.aimAt?.(state, window, part);
        if (look) return look;
      }
      return null;
    },
    dispose: () => views.forEach((view) => view.dispose?.()),
  };
}

export type DebugAimPart = 'head' | 'body' | 'goldBox';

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
  aimAt(window: WindowId, part: DebugAimPart): void;
}

export interface RunLoopHooks {
  /** Events of one tick, right after the simulation stepped. */
  onEvents?(events: readonly GameEvent[], state: GameState): void;
  /** Once per frame while a run is loaded. */
  onFrame?(state: GameState): void;
  /** Once, on the tick the run ends. */
  onRunEnd?(state: GameState): void;
}

export interface RunLoop {
  start(): void;
  startRun(): void;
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

export function tickInputsForFrame(
  mouse: MouseState,
  ticks: number,
  repairWindow: WindowId | null,
): TickInput[] {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new RangeError(`Tick count must be a non-negative integer: ${ticks}`);
  }
  return Array.from({ length: ticks }, (_, index) => {
    const active = mouse.captured;
    const fireEdge = active && mouse.leftEdge && index === 0;
    return {
      fire: active && (mouse.left || fireEdge),
      fireEdge,
      repairWindow: active && mouse.right ? repairWindow : null,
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
  let lastBoards: number[] = [];
  let eventsSeen: GameEvent[] = [];
  const resolve = createShotResolver(renderer.scene, renderer.camera);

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
    hooks.onFrame?.(state);
  };

  const startRun = (): void => {
    state = createGameState();
    accumulatorMs = 0;
    lastBoards = [];
    eventsSeen = [];
    views.reset(state);
    syncState(0);
  };

  const clear = (): void => {
    state = createGameState();
    accumulatorMs = 0;
    lastBoards = [];
    eventsSeen = [];
    views.reset(state);
    syncBoards();
    views.sync(state, 0);
    state = null;
  };

  const tick = (tickInput: TickInput): void => {
    if (!state || state.status !== 'running') return;
    views.beforeStep(state);
    step(state, tickInput, resolve);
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
    const mouse = input.read();
    const look = input.getLook();
    const repairWindow = mouse.right ? lookedWindow(look.yaw, look.pitch) : null;
    const tickInputs = tickInputsForFrame(mouse, ticks, repairWindow);
    for (const tickInput of tickInputs) tick(tickInput);
    if (tickInputs.length > 0) input.consumeEdge();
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
    aimAt: (window, part) => {
      if (!WINDOW_IDS.includes(window)) throw new RangeError(`Unknown window index: ${window}`);
      const look = state ? views.aimAt?.(state, window, part) : null;
      input.setLook(look ?? { yaw: windowYaw(window), pitch: 0 });
    },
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
    const mouse = input.read();
    if (!state) return;

    const advanceTime = advanceFrameTime(accumulatorMs, deltaMs);
    accumulatorMs = advanceTime.accumulatorMs;
    const look = input.getLook();
    const window = mouse.right ? lookedWindow(look.yaw, look.pitch) : null;
    const tickInputs = tickInputsForFrame(mouse, advanceTime.ticks, window);
    for (const tickInput of tickInputs) tick(tickInput);
    if (tickInputs.length > 0) input.consumeEdge();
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
