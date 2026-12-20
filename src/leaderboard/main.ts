import './leaderboard.css';
import { registerOffline } from '../offline';
import { createBrowserStorage } from '../persistence/storage';
import { watchBoard } from '../persistence/watch';
import { applyTheme } from '../ui/theme';
import { createBoardView } from './view';

const root = document.getElementById('board');
if (root instanceof HTMLElement) {
  applyTheme(document.documentElement);
  const storage = createBrowserStorage();
  const mode = new URLSearchParams(window.location.search).has('sprint') ? 'sprint' : 'freeMove';
  const view = createBoardView(root, mode);
  watchBoard(storage, mode, (board) => view.render(board, storage.healthy()));
}
registerOffline();
