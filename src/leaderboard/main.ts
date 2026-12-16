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
  const view = createBoardView(root);
  watchBoard(storage, (board) => view.render(board, storage.healthy()));
}
registerOffline();
