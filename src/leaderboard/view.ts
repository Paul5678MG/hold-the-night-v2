import { BOARD, MODE_TIMING, WAVE_COUNT } from '../config';
import type { GameMode } from '../config';
import type { BoardData, RunRecord } from '../persistence/types';
import { el, setClass, setHidden, setText } from '../ui/dom';
import { formatScore } from '../ui/format';

export interface BoardView {
  render(board: BoardData, storageHealthy: boolean): void;
}

interface Row {
  readonly item: HTMLLIElement;
  readonly rank: HTMLElement;
  readonly name: HTMLElement;
  readonly score: HTMLElement;
  readonly blocks: HTMLElement;
}

interface Card {
  readonly root: HTMLElement;
  readonly score: HTMLElement;
  readonly detail: HTMLElement;
}

function card(title: string, id: string): Card {
  const root = el('section', 'lb-card');
  root.id = id;
  const score = el('p', 'lb-big');
  const detail = el('p', 'lb-detail');
  root.append(el('h2', 'lb-label', title), score, detail);
  return { root, score, detail };
}

function blocksText(record: RunRecord): string {
  return `${record.cleared}/${WAVE_COUNT}`;
}

/** Builds the page once. `render` only changes text and classes. */
export function createBoardView(root: HTMLElement, mode: GameMode): BoardView {
  const header = el('header', 'lb-header');
  const title = el('h1', 'lb-title');
  title.append(el('span', '', 'HOLD THE '), el('span', 'lb-accent', 'NIGHT'));
  const side = el('div', 'lb-side');
  const modeName = mode === 'sprint' ? 'SPRINT' : 'FREE MOVE';
  const tag = el('p', 'lb-label lb-accent', 'LIVE BOARD · ' + modeName);
  tag.append(' ' + String(MODE_TIMING[mode].runSeconds) + 'S');
  tag.id = 'lb-mode';
  root.dataset['mode'] = mode;
  const notice = el('p', 'lb-label lb-notice', 'Storage is blocked: scores cannot be shown');
  notice.id = 'lb-notice';
  notice.hidden = true;
  side.append(tag, notice);
  header.append(title, side);

  const main = el('div', 'lb-main');
  const top = el('section', 'lb-top');
  top.id = 'lb-top';
  const head = el('div', 'lb-head lb-label');
  head.append(
    el('span', '', 'TOP 10'),
    el('span', 'lb-right', 'SCORE'),
    el('span', 'lb-right', 'BLOCKS'),
  );
  const list = el('ol', 'lb-list');
  const rows: Row[] = Array.from({ length: BOARD.topCount }, (_, index) => {
    const item = el('li', 'lb-row');
    const rank = el('span', 'lb-rank', String(index + 1));
    const name = el('span', 'lb-name');
    const score = el('span', 'lb-score');
    const blocks = el('span', 'lb-blocks');
    item.append(rank, name, score, blocks);
    list.append(item);
    return { item, rank, name, score, blocks };
  });
  top.append(head, list);

  const record = card('RECORD', 'lb-record');
  const last = card('LAST RUN', 'lb-last');
  const cards = el('div', 'lb-cards');
  cards.append(record.root, last.root);
  main.append(top, cards);

  root.replaceChildren(header, main);

  let lastId = '';

  const renderCard = (target: Card, entry: RunRecord | null, detail: string): void => {
    setText(target.score, entry ? formatScore(entry.score) : '—');
    setText(target.detail, entry ? detail : 'NO RUNS YET');
  };

  return {
    render: (board, storageHealthy) => {
      setHidden(notice, storageHealthy);
      const entries = board.entries.slice(0, BOARD.topCount);
      rows.forEach((row, index) => {
        const entry = entries[index];
        setClass(row.item, 'empty', entry === undefined);
        setClass(row.item, 'first', index === 0 && entry !== undefined);
        setClass(row.item, 'fresh', entry !== undefined && entry.id === board.last?.id);
        setText(row.name, entry?.name ?? '---');
        setText(row.score, entry ? formatScore(entry.score) : '');
        setText(row.blocks, entry ? blocksText(entry) : '');
      });

      const best = board.entries[0] ?? null;
      renderCard(record, best, best ? `${best.name} · ${blocksText(best)} BLOCKS` : '');

      const latest = board.last;
      const place = latest ? board.entries.findIndex((entry) => entry.id === latest.id) + 1 : 0;
      renderCard(
        last,
        latest,
        latest ? `${latest.name} · ${place > 0 ? `PLACE #${place}` : 'NOT RANKED'}` : '',
      );
      const isNew = latest !== null && latest.id !== lastId;
      if (latest) lastId = latest.id;
      setClass(last.root, 'fresh', isNew);
      if (isNew) {
        window.setTimeout(() => setClass(last.root, 'fresh', false), 2500);
      }
    },
  };
}
