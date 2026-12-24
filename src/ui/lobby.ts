import { BOARD, MODE_TIMING } from '../config';
import type { GameMode } from '../config';
import { topEntries } from '../persistence/records';
import type { BoardData } from '../persistence/types';
import { button, el, setHidden, setText } from './dom';
import { formatScore } from './format';

export interface LobbyHandlers {
  onStart(mode: GameMode): void;
  onSettings(): void;
  /** The visitor picked which mode's local top 10 to look at. */
  onSelectMode(mode: GameMode): void;
}

export interface LobbyScreen {
  readonly root: HTMLElement;
  show(): void;
  hide(): void;
  setBoard(board: BoardData): void;
  /** Marks the selected mode: its tab, board title and live board link. */
  setMode(mode: GameMode): void;
  setStorageWarning(warning: boolean): void;
}

interface BoardRow {
  readonly item: HTMLLIElement;
  readonly rank: HTMLElement;
  readonly name: HTMLElement;
  readonly score: HTMLElement;
}

const MODE_LABELS: Readonly<Record<GameMode, string>> = {
  freeMove: 'FREE MOVE',
  sprint: 'SPRINT',
};

const CONTROLS: readonly (readonly [string, string])[] = [
  ['WASD', 'Move'],
  ['MOUSE', 'Aim'],
  ['LEFT CLICK', 'Fire'],
  ['E / RIGHT CLICK', 'Place board'],
  ['R', 'Reload'],
];

export function createLobby(handlers: LobbyHandlers): LobbyScreen {
  const root = el('section', 'screen lobby');
  root.id = 'lobby';

  const brand = el('div', 'brand label');
  brand.append(el('span', 'diamond', '◆'), el('span', '', 'HTN'), el('span', 'slash', '/'));
  brand.append(el('span', '', 'ARCADE'));

  const eyebrow = el('p', 'eyebrow label', '◆ NIGHT WATCH  /  EVENT BOOTH');
  const title = el('h1', 'title');
  title.append(el('span', 'title-top', 'HOLD THE'), el('span', 'title-bottom', 'NIGHT'));
  const tagline = el(
    'p',
    'tagline',
    `${MODE_TIMING.freeMove.runSeconds} seconds. Four windows. One record.`,
  );

  const startFree = button('START  ▶', 'primary large start-main', 'start-free');
  startFree.addEventListener('click', () => handlers.onStart('freeMove'));
  const start = button(
    `MOUSE ONLY · ${MODE_TIMING.sprint.runSeconds} S`,
    'ghost small',
    'start-sprint',
  );
  start.addEventListener('click', () => handlers.onStart('sprint'));

  const controls = el('ul', 'controls');
  controls.id = 'lobby-controls';
  for (const [key, action] of CONTROLS) {
    const item = el('li', 'control');
    item.append(el('b', 'key', key), el('span', '', action));
    controls.append(item);
  }

  const actions = el('div', 'actions');
  actions.append(startFree, start);
  const main = el('div', 'lobby-main');
  main.append(eyebrow, title, tagline, actions, controls);

  const board = el('aside', 'panel board');
  board.id = 'lobby-board';
  const tabs = el('div', 'board-tabs');
  const tabButtons = new Map<GameMode, HTMLButtonElement>();
  for (const mode of ['freeMove', 'sprint'] as const) {
    const tab = button(MODE_LABELS[mode], 'ghost small tab', `board-tab-${mode}`);
    tab.addEventListener('click', () => handlers.onSelectMode(mode));
    tabButtons.set(mode, tab);
    tabs.append(tab);
  }
  const boardTitle = el('h2', 'label');
  boardTitle.id = 'lobby-board-title';
  const empty = el('p', 'board-empty', 'Set the first record');
  const list = el('ol', 'board-list');
  const rows: BoardRow[] = Array.from({ length: BOARD.topCount }, (_, index) => {
    const item = el('li', 'board-row');
    const rank = el('span', 'rank', String(index + 1));
    const name = el('span', 'name');
    const score = el('span', 'score');
    item.append(rank, name, score);
    list.append(item);
    return { item, rank, name, score };
  });
  board.append(tabs, boardTitle, empty, list);

  const live = el('a', 'btn ghost live-link', '↗ LIVE BOARD');
  live.target = '_blank';
  live.rel = 'noopener';
  live.id = 'live-board-link';

  const settings = button('SETTINGS', 'primary small settings-button', 'open-settings');
  settings.addEventListener('click', handlers.onSettings);

  const notice = el('p', 'notice label', 'Scores cannot be saved on this device');
  notice.id = 'storage-notice';
  notice.hidden = true;

  root.append(brand, main, board, live, settings, notice);

  const setMode = (mode: GameMode): void => {
    root.dataset['mode'] = mode;
    tabButtons.forEach((tab, tabMode) => {
      tab.setAttribute('aria-pressed', String(tabMode === mode));
      tab.classList.toggle('selected', tabMode === mode);
    });
    setText(
      boardTitle,
      `LOCAL TOP ${BOARD.topCount} · ${MODE_LABELS[mode]} ${MODE_TIMING[mode].runSeconds}S`,
    );
    const base = `${import.meta.env.BASE_URL}leaderboard/`;
    live.href = mode === 'sprint' ? `${base}?sprint` : base;
  };
  setMode('freeMove');

  return {
    root,
    show: () => setHidden(root, false),
    hide: () => setHidden(root, true),
    setMode,
    setBoard: (data) => {
      const top = topEntries(data);
      setHidden(empty, top.length > 0);
      setHidden(list, top.length === 0);
      rows.forEach((row, index) => {
        const entry = top[index];
        setHidden(row.item, entry === undefined);
        if (!entry) return;
        setText(row.rank, String(index + 1));
        setText(row.name, entry.name);
        setText(row.score, formatScore(entry.score));
      });
    },
    setStorageWarning: (warning) => setHidden(notice, !warning),
  };
}
