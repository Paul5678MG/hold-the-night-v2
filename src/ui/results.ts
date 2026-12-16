import { UI } from '../config';
import { button, el, setHidden, setText } from './dom';
import type { ResultsView } from './resultsModel';

export interface ResultsHandlers {
  onSaveInitials(initials: string): void;
  onPlayAgain(): void;
  onLobby(): void;
}

export interface ResultsScreen {
  readonly root: HTMLElement;
  show(view: ResultsView, recordLine: string): void;
  hide(): void;
  /** Shown once the initials are saved or skipped. */
  setSaved(message: string): void;
}

export type ResultsStage = 'summary' | 'initials' | 'done';

const { alphabet, length, firstLetter } = UI.initials;

function nextLetter(letter: string, step: 1 | -1): string {
  const index = alphabet.indexOf(letter);
  const next = (index + step + alphabet.length) % alphabet.length;
  return alphabet.charAt(next);
}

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

  const summaryRow = el('div', 'actions');
  const enter = button('ENTER INITIALS', 'primary', 'enter-initials');
  const skip = button('SKIP', 'ghost', 'skip-initials');
  summaryRow.append(enter, skip);

  const picker = el('div', 'picker');
  picker.id = 'initials-picker';
  const letters: string[] = Array.from({ length }, (): string => firstLetter);
  const letterNodes: HTMLElement[] = [];
  letters.forEach((_, column) => {
    const holder = el('div', 'letter-col');
    const up = button('▲', 'ghost small', `initial-up-${column}`);
    const letter = el('span', 'letter', firstLetter);
    letter.id = `initial-letter-${column}`;
    const down = button('▼', 'ghost small', `initial-down-${column}`);
    const turn = (step: 1 | -1): void => {
      letters[column] = nextLetter(letters[column] ?? firstLetter, step);
      setText(letter, letters[column] ?? firstLetter);
    };
    up.addEventListener('click', () => turn(1));
    down.addEventListener('click', () => turn(-1));
    letter.addEventListener('click', () => turn(1));
    holder.append(up, letter, down);
    picker.append(holder);
    letterNodes.push(letter);
  });
  const save = button('SAVE', 'primary', 'save-initials');
  picker.append(save);

  const doneRow = el('div', 'done');
  const saved = el('p', 'saved-line label');
  saved.id = 'results-saved';
  const doneActions = el('div', 'actions');
  const again = button('PLAY AGAIN', 'primary', 'play-again');
  const lobby = button('LOBBY', 'ghost', 'back-to-lobby');
  doneActions.append(again, lobby);
  doneRow.append(saved, doneActions);

  panel.append(heading, score, grid, record, summaryRow, picker, doneRow);
  root.append(panel);

  const setStage = (stage: ResultsStage): void => {
    setHidden(summaryRow, stage !== 'summary');
    setHidden(picker, stage !== 'initials');
    setHidden(doneRow, stage !== 'done');
    root.dataset['stage'] = stage;
  };

  enter.addEventListener('click', () => setStage('initials'));
  skip.addEventListener('click', () => {
    setSavedMessage('Initials skipped');
    setStage('done');
  });
  save.addEventListener('click', () => {
    handlers.onSaveInitials(letters.join(''));
  });
  again.addEventListener('click', handlers.onPlayAgain);
  lobby.addEventListener('click', handlers.onLobby);

  const setSavedMessage = (message: string): void => setText(saved, message);

  return {
    root,
    show: (view, recordLine) => {
      letters.fill(firstLetter);
      letterNodes.forEach((node) => setText(node, firstLetter));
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
    hide: () => setHidden(root, true),
    setSaved: (message) => {
      setSavedMessage(message);
      setStage('done');
    },
  };
}
