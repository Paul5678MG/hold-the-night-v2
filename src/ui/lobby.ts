import { BOARD, MODE_TIMING, UI } from '../config';
import type { GameMode } from '../config';
import { topEntries } from '../persistence/records';
import type { BoardData } from '../persistence/types';
import { button, el, setHidden, setText } from './dom';
import { formatScore } from './format';

export interface LobbyHandlers {
  onStart(mode: GameMode): void;
  onSettings(): void;
}

export interface LobbyScreen {
  readonly root: HTMLElement;
  show(): void;
  hide(): void;
  setBoard(board: BoardData): void;
  setStorageWarning(warning: boolean): void;
}

interface BoardRow {
  readonly item: HTMLLIElement;
  readonly rank: HTMLElement;
  readonly initials: HTMLElement;
  readonly score: HTMLElement;
}

function mouseHint(side: 'left' | 'right', text: string): HTMLElement {
  const item = el('li', 'control');
  item.append(el('i', `mouse ${side}`), el('span', '', text));
  return item;
}

export function createLobby(handlers: LobbyHandlers): LobbyScreen {
  const root = el('section', 'screen lobby');
  root.id = 'lobby';

  const brand = el('div', 'brand label');
  brand.append(el('span', 'diamond', '◆'), el('span', '', 'HTN'), el('span', 'slash', '/'));
  brand.append(el('span', '', 'ARCADE'));

  const eyebrow = el('p', 'eyebrow label', '◆ NIGHT WATCH  /  EVENT SPRINT');
  const title = el('h1', 'title');
  title.append(el('span', 'title-top', 'HOLD THE'), el('span', 'title-bottom', 'NIGHT'));
  const tagline = el(
    'p',
    'tagline',
    `${UI.lobby.sprintSeconds} seconds. Four windows. One record.`,
  );

  const start = button('START SPRINT  ▶', 'primary large', 'start-sprint');
  start.addEventListener('click', () => handlers.onStart('sprint'));
  const startFree = button('START FREE MOVE  ▶', 'primary large', 'start-free');
  startFree.addEventListener('click', () => handlers.onStart('freeMove'));
  const freeHint = el(
    'p',
    'label',
    `FREE MOVE · ${MODE_TIMING.freeMove.runSeconds} S · WASD MOVE · HOLD E PLACE BOARD · R RELOAD`,
  );

  const controls = el('ul', 'controls');
  controls.append(
    mouseHint('left', 'Left click · Fire'),
    mouseHint('right', 'Hold right · Place wood'),
  );

  const main = el('div', 'lobby-main');
  main.append(eyebrow, title, tagline, el('div', 'actions'), controls);
  main.querySelector('.actions')?.append(startFree, start, freeHint);

  const board = el('aside', 'panel board');
  board.id = 'lobby-board';
  const boardTitle = el(
    'h2',
    'label',
    `LOCAL TOP ${BOARD.topCount} · SPRINT ${UI.lobby.sprintSeconds}S`,
  );
  const empty = el('p', 'board-empty', 'Set the first record');
  const list = el('ol', 'board-list');
  const rows: BoardRow[] = Array.from({ length: UI.lobby.topCount }, (_, index) => {
    const item = el('li', 'board-row');
    const rank = el('span', 'rank', String(index + 1));
    const initials = el('span', 'initials');
    const score = el('span', 'score');
    item.append(rank, initials, score);
    list.append(item);
    return { item, rank, initials, score };
  });
  board.append(boardTitle, empty, list);

  const live = el('a', 'btn ghost live-link', '↗ LIVE BOARD');
  live.href = `${import.meta.env.BASE_URL}leaderboard/`;
  live.target = '_blank';
  live.rel = 'noopener';
  live.id = 'live-board-link';

  const settings = button('SETTINGS', 'primary small settings-button', 'open-settings');
  settings.addEventListener('click', handlers.onSettings);

  const notice = el('p', 'notice label', 'Scores cannot be saved on this device');
  notice.id = 'storage-notice';
  notice.hidden = true;

  root.append(brand, main, board, live, settings, notice);

  return {
    root,
    show: () => setHidden(root, false),
    hide: () => setHidden(root, true),
    setBoard: (data) => {
      const top = topEntries(data);
      setHidden(empty, top.length > 0);
      setHidden(list, top.length === 0);
      rows.forEach((row, index) => {
        const entry = top[index];
        setHidden(row.item, entry === undefined);
        if (!entry) return;
        setText(row.rank, String(index + 1));
        setText(row.initials, entry.initials);
        setText(row.score, formatScore(entry.score));
      });
    },
    setStorageWarning: (warning) => setHidden(notice, !warning),
  };
}
