import { UI } from '../config';
import { validateNickname } from '../persistence/nickname';
import { button, el, setHidden, setText } from './dom';
import type { ResultsView } from './resultsModel';

export interface ResultsHandlers {
  /** Called with a nickname that already passed the checks. */
  onSaveNickname(name: string): void;
  onPlayAgain(): void;
  onLobby(): void;
}

export interface ResultsScreen {
  readonly root: HTMLElement;
  /** `suggestion` is the ready-made nickname put in the field. */
  show(view: ResultsView, recordLine: string, suggestion: string): void;
  hide(): void;
  /** Shown once the nickname is saved or skipped. */
  setSaved(message: string): void;
}

export type ResultsStage = 'summary' | 'done';

export function createResults(handlers: ResultsHandlers): ResultsScreen {
  const root = el('section', 'screen results');
  root.id = 'results';
  const panel = el('div', 'panel results-panel');

  const heading = el('p', 'label accent', '');
  heading.id = 'results-heading';
  const score = el('h2', 'title score-title', '');
  score.id = 'results-score';
  const grid = el('dl', 'stats');
  const cells = Array.from({ length: 12 }, () => {
    const cell = el('div', 'stat');
    const label = el('dt');
    const value = el('dd');
    cell.append(label, value);
    grid.append(cell);
    return { label, value };
  });
  const record = el('p', 'record-line');
  record.id = 'results-record';

  const nickname = el('div', 'nickname');
  nickname.id = 'nickname-form';
  const field = el('label', 'label nickname-label', 'NICKNAME');
  const input = el('input', 'nickname-input');
  input.id = 'nickname-input';
  input.type = 'text';
  input.maxLength = UI.nickname.maxLength;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Nickname');
  field.append(input);
  const error = el('p', 'label nickname-error');
  error.id = 'nickname-error';
  error.hidden = true;
  const nicknameActions = el('div', 'actions');
  const save = button('SAVE', 'primary', 'save-nickname');
  const skip = button('SKIP', 'ghost', 'skip-nickname');
  nicknameActions.append(save, skip);
  nickname.append(field, error, nicknameActions);

  const doneRow = el('div', 'done');
  const saved = el('p', 'saved-line label');
  saved.id = 'results-saved';
  const doneActions = el('div', 'actions');
  const again = button('PLAY AGAIN', 'primary', 'play-again');
  const lobby = button('LOBBY', 'ghost', 'back-to-lobby');
  doneActions.append(again, lobby);
  doneRow.append(saved, doneActions);

  panel.append(heading, score, grid, record, nickname, doneRow);
  root.append(panel);

  const setStage = (stage: ResultsStage): void => {
    setHidden(nickname, stage !== 'summary');
    setHidden(doneRow, stage !== 'done');
    root.dataset['stage'] = stage;
  };

  const trySave = (): void => {
    const check = validateNickname(input.value);
    if (!check.ok) {
      setText(error, check.reason);
      setHidden(error, false);
      return;
    }
    setHidden(error, true);
    handlers.onSaveNickname(check.name);
  };
  // Typing never reaches the game keys, and Enter saves.
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      trySave();
    }
  });
  input.addEventListener('keyup', (event) => event.stopPropagation());
  input.addEventListener('input', () => setHidden(error, true));
  skip.addEventListener('click', () => {
    setSavedMessage('Nickname skipped');
    setStage('done');
  });
  save.addEventListener('click', trySave);
  again.addEventListener('click', handlers.onPlayAgain);
  lobby.addEventListener('click', handlers.onLobby);

  const setSavedMessage = (message: string): void => setText(saved, message);

  return {
    root,
    show: (view, recordLine, suggestion) => {
      input.value = suggestion;
      setHidden(error, true);
      setText(heading, view.heading);
      setText(score, view.score);
      cells.forEach((cell, index) => {
        const row = view.rows[index];
        setText(cell.label, row?.label ?? '');
        setText(cell.value, row?.value ?? '');
      });
      setText(record, recordLine);
      setSavedMessage('');
      setStage('summary');
      setHidden(root, false);
    },
    hide: () => {
      input.value = '';
      setHidden(root, true);
    },
    setSaved: (message) => {
      setSavedMessage(message);
      setStage('done');
    },
  };
}
