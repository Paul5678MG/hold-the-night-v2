import './ui.css';
import { cuesForTick, panFor } from '../audio/cues';
import { createAudioEngine } from '../audio/engine';
import type { CueCounts } from '../audio/engine';
import { AUDIO, BOOTH, UI } from '../config';
import type { GameMode } from '../config';
import { suggestNickname } from '../persistence/nickname';
import { createBoardStore } from '../persistence/records';
import type { BoardStore } from '../persistence/records';
import { createSettingsStore } from '../persistence/settings';
import { createBrowserStorage } from '../persistence/storage';
import type { Settings } from '../persistence/types';
import { createRenderer } from '../render/createRenderer';
import { bindInput } from '../render/input';
import { lookedWindow, parseView, windowYaw } from '../render/look';
import { combineSceneViews, createRunLoop } from '../render/runLoop';
import { createWeapon } from '../render/weapon';
import { createWindowEffects } from '../render/windowEffects';
import { createZombies } from '../render/zombies';
import type { GameEvent, GameState } from '../simulation/types';
import { el } from './dom';
import { createBoothFlow } from './flow';
import type { Phase } from './flow';
import { buildHudView, flashesForTick } from './hudModel';
import { createHud } from './hud';
import { createLobby } from './lobby';
import { createPause } from './pause';
import { buildResultsView, recordLine, summarizeRun } from './resultsModel';
import { createResults } from './results';
import { createSettingsPanel } from './settingsPanel';
import { applyTheme } from './theme';
import { createVisitorSession } from './visitor';

export interface BoothDebug {
  /** Moves the booth clock forward, for the idle and resume timers. */
  skipTime(ms: number): void;
  snapshot(): {
    phase: Phase;
    /** The mode whose local top 10 the lobby shows. */
    selectedMode: GameMode;
    settings: Settings;
    sensitivity: number;
    level: number;
    cues: CueCounts;
    storageHealthy: boolean;
  };
}

declare global {
  interface Window {
    __htnBooth?: BoothDebug;
  }
}

/** Wires the scene, the screens, the sound, the storage and the booth rules together. */
export function startBooth(app: HTMLElement): void {
  const params = new URLSearchParams(window.location.search);
  applyTheme(document.documentElement);

  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  canvas.setAttribute('aria-label', 'Hold the Night game scene');
  const uiRoot = el('div');
  uiRoot.id = 'ui-root';
  uiRoot.hidden = params.get('ui') === '0';
  app.replaceChildren(canvas, uiRoot);

  const view = parseView(window.location.search);
  const runLook = { yaw: windowYaw(view ?? 0), pitch: 0 };
  const lobbyLook = view === null ? { ...UI.lobby.look } : runLook;

  let clockOffset = 0;
  const now = (): number => performance.now() + clockOffset;

  const storage = createBrowserStorage();
  const settingsStore = createSettingsStore(storage);
  const boards: Readonly<Record<GameMode, BoardStore>> = {
    freeMove: createBoardStore(storage, 'freeMove'),
    sprint: createBoardStore(storage, 'sprint'),
  };
  const audio = createAudioEngine();

  const renderer = createRenderer(canvas, lobbyLook.yaw);
  const weapon = createWeapon(renderer.scene, renderer.camera);
  const views = combineSceneViews([
    createZombies(renderer.scene),
    weapon,
    createWindowEffects(renderer.scene, renderer.windowRoots, renderer.boards, renderer.glass),
  ]);

  let currentMode: GameMode = 'freeMove';
  let selectedMode: GameMode = 'freeMove';
  const lobby = createLobby({
    onStart: beginRun,
    onSettings: openSettings,
    onSelectMode: (mode) => {
      selectedMode = mode;
      showBoard();
    },
  });
  const hud = createHud();
  const results = createResults({
    onSaveNickname: saveNickname,
    onPlayAgain: () => beginRun(currentMode),
    onLobby: backToLobby,
  });
  const settingsPanel = createSettingsPanel({
    onChange: (change) => void visitor.update(change),
    onVolumeCommit: () => {
      audio.unlock();
      audio.play(AUDIO.previewCue, 0);
    },
    onClose: () => {
      settingsPanel.hide();
    },
  });
  const pause = createPause(resumeRun);
  uiRoot.append(lobby.root, hud.root, results.root, settingsPanel.root, pause.root);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const input = bindInput(canvas, lobbyLook, renderer.setLook, onFocusLoss);
  let lastHits = 0;
  let currentRunId = '';
  const runLoop = createRunLoop(renderer, input, views, {
    onEvents: (events: readonly GameEvent[], state: GameState) => {
      const gained = state.stats.hits - lastHits;
      lastHits = state.stats.hits;
      const { yaw } = input.getLook();
      const position = { x: state.player.x, z: state.player.z };
      for (const request of cuesForTick(events, gained)) {
        audio.play(request.cue, panFor(request.window, yaw, position));
      }
      for (const flash of flashesForTick(events, gained)) hud.flash(flash);
    },
    onFrame: (state) => {
      const phase = flow.phase();
      if (phase !== 'playing' && phase !== 'focusLost') return;
      const look = input.getLook();
      const { x, z } = state.player;
      hud.update(buildHudView(state, look, lookedWindow(look.yaw, look.pitch, x, z)));
    },
    onFootstep: () => audio.play('step', 0),
    reducedMotion: () => reducedMotion.matches,
    onRunEnd: (state) => endRun(state),
  });

  const visitor = createVisitorSession(settingsStore, (settings) => {
    audio.setVolume(settings.volume);
    audio.setMuted(settings.muted);
    input.setSensitivity(settings.sensitivity);
    settingsPanel.sync(settings);
  });

  const flow = createBoothFlow(
    {
      onAbandon: () => {
        input.release();
        runLoop.clear();
      },
      onIdleReset: () => {
        input.release();
        runLoop.clear();
        visitor.reset();
        currentMode = 'freeMove';
        selectedMode = 'freeMove';
        showLobby();
      },
    },
    now(),
  );

  function showBoard(): void {
    lobby.setMode(selectedMode);
    lobby.setBoard(boards[selectedMode].load());
    lobby.setStorageWarning(!boards[selectedMode].healthy());
  }

  function showLobby(): void {
    weapon.setVisible(false);
    hud.hide();
    results.hide();
    pause.hide();
    settingsPanel.hide();
    lobby.show();
    showBoard();
    input.setLook(lobbyLook);
  }

  function beginRun(mode: GameMode): void {
    if (!flow.start(now())) return;
    currentMode = mode;
    selectedMode = mode;
    audio.unlock();
    lobby.hide();
    results.hide();
    settingsPanel.hide();
    pause.hide();
    input.setLook(runLook);
    lastHits = 0;
    weapon.setVisible(true);
    runLoop.startRun(mode);
    hud.show();
    input.capture();
  }

  function endRun(state: GameState): void {
    flow.runEnded(now());
    input.release();
    weapon.setVisible(false);
    hud.hide();
    pause.hide();
    const store = boards[currentMode];
    const saved = store.saveRun(summarizeRun(state));
    currentRunId = saved.record.id;
    visitor.recordScore(state.score, currentMode);
    results.show(
      buildResultsView(state),
      recordLine({
        score: state.score,
        personalBest: visitor.personalBest(currentMode),
        previousBest: saved.previousBest,
        place: saved.place,
        saved: store.healthy(),
      }),
      suggestNickname(saved.record.savedAt),
    );
  }

  function saveNickname(name: string): void {
    const board = boards[currentMode].setName(currentRunId, name);
    const entry = board.last?.id === currentRunId ? board.last : null;
    results.setSaved(`Saved as ${entry?.name ?? name}`);
  }

  function backToLobby(): void {
    flow.toLobby(now());
    runLoop.clear();
    showLobby();
  }

  function openSettings(): void {
    settingsPanel.show(visitor.settings());
  }

  function onFocusLoss(): void {
    if (flow.phase() !== 'playing') return;
    flow.focusLost(now());
    pause.setSeconds(flow.resumeSecondsLeft(now()));
    pause.show();
  }

  function resumeRun(): void {
    if (!flow.resume(now())) return;
    pause.hide();
    audio.unlock();
    input.capture();
  }

  const markActivity = (): void => flow.activity(now());
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const) {
    document.addEventListener(type, markActivity, { passive: true });
  }

  const watcher = window.setInterval(() => {
    flow.tick(now());
    if (flow.phase() === 'focusLost') pause.setSeconds(flow.resumeSecondsLeft(now()));
  }, BOOTH.watchIntervalMs);

  showLobby();
  runLoop.start();

  if (params.get('debug') === '1') {
    window.__htnBooth = {
      skipTime: (ms) => {
        clockOffset += ms;
        flow.tick(now());
      },
      snapshot: () => ({
        phase: flow.phase(),
        selectedMode,
        settings: visitor.settings(),
        sensitivity: input.getSensitivity(),
        level: audio.level(),
        cues: audio.counts(),
        storageHealthy: boards[selectedMode].healthy(),
      }),
    };
  }

  window.addEventListener(
    'pagehide',
    () => {
      window.clearInterval(watcher);
      input.dispose();
      runLoop.dispose();
      views.dispose?.();
      audio.dispose();
      renderer.dispose();
    },
    { once: true },
  );
}
