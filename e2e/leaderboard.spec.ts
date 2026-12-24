import { expect, test } from '@playwright/test';
import { collectBrowserErrors, loseRun, openGame, startRun } from './helpers';

const BOARD_KEY = 'htn.board.v1';

test('the live board fills 1920x1080, is readable from 3 m and updates within a second from another window', async ({
  context,
  page,
}) => {
  const board = await context.newPage();
  await board.setViewportSize({ width: 1920, height: 1080 });
  const boardErrors = collectBrowserErrors(board);
  await board.goto('/leaderboard/?sprint');
  await expect(board.locator('#lb-top')).toBeVisible();
  await expect(board.locator('#lb-record')).toContainText('NO RUNS YET');

  const layout = await board.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    boardBox: document.getElementById('board')?.getBoundingClientRect().toJSON(),
    rowFont: parseFloat(getComputedStyle(document.querySelector('.lb-row') as Element).fontSize),
    detailFont: parseFloat(
      getComputedStyle(document.querySelector('.lb-detail') as Element).fontSize,
    ),
    labelFont: parseFloat(
      getComputedStyle(document.querySelector('.lb-label') as Element).fontSize,
    ),
  }));
  expect(layout.scrollWidth).toBe(1920);
  expect(layout.scrollHeight).toBe(1080);
  expect(layout.boardBox).toMatchObject({ x: 0, y: 0, width: 1920, height: 1080 });
  expect(layout.rowFont).toBeGreaterThanOrEqual(43);
  expect(layout.detailFont).toBeGreaterThanOrEqual(43);
  expect(layout.labelFont).toBeGreaterThanOrEqual(43);
  await board.screenshot({ path: 'test-results/screens/leaderboard-empty.png' });

  await page.bringToFront();
  await openGame(page);
  await startRun(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();

  await board.bringToFront();
  await expect(board.locator('#lb-top .lb-row').first()).toHaveClass(/first/, { timeout: 1000 });
  await expect(board.locator('#lb-last')).toContainText('PLACE #1', { timeout: 1000 });
  await expect(board.locator('#lb-record')).toContainText('---');
  const lastScore = (await board.locator('#lb-last .lb-big').textContent()) ?? '';
  const topScore = (await board.locator('#lb-top .lb-row .lb-score').first().textContent()) ?? '';
  expect(topScore).toBe(lastScore);

  await page.bringToFront();
  await page.locator('#nickname-input').fill('Bright Star');
  await page.locator('#save-nickname').click();
  const started = Date.now();
  await board.bringToFront();
  await expect(board.locator('#lb-top .lb-row .lb-name').first()).toHaveText('Bright Star', {
    timeout: 1000,
  });
  expect(Date.now() - started).toBeLessThan(1500);
  const fits = await board.evaluate(() => {
    const name = document.querySelector<HTMLElement>('#lb-top .lb-row .lb-name');
    const score = document.querySelector<HTMLElement>('#lb-top .lb-row .lb-score');
    if (!name || !score) throw new Error('The live board has no rows');
    name.textContent = 'WWWWWWWWWWWW';
    score.textContent = '99,999';
    const head = [...document.querySelectorAll<HTMLElement>('.lb-head > span')].map(
      (cell) => cell.getBoundingClientRect().right,
    );
    const result = {
      name: name.scrollWidth <= name.clientWidth,
      score: score.scrollWidth <= score.clientWidth,
      scoreUnderHead: Math.abs((head[1] ?? 0) - score.getBoundingClientRect().right) < 2,
    };
    name.textContent = 'Bright Star';
    score.textContent = '0';
    return result;
  });
  expect(fits).toEqual({ name: true, score: true, scoreUnderHead: true });
  await board.screenshot({ path: 'test-results/screens/leaderboard.png' });
  expect(boardErrors).toEqual([]);
});

test('the live board ignores damaged stored data and keeps working', async ({ context }) => {
  const board = await context.newPage();
  await board.setViewportSize({ width: 1920, height: 1080 });
  const errors = collectBrowserErrors(board);
  await board.goto('/leaderboard/?sprint');
  await board.evaluate((key) => window.localStorage.setItem(key, '{broken json'), BOARD_KEY);
  await expect(board.locator('#lb-record')).toContainText('NO RUNS YET');
  const entry = {
    id: 'x',
    initials: 'ZZZ',
    score: 4321,
    cleared: 3,
    damage: 10,
    accuracy: 0.5,
    status: 'overrun',
    wave: 4,
    kills: 5,
    savedAt: 1,
  };
  await board.evaluate(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    [BOARD_KEY, JSON.stringify({ version: 1, entries: [entry, { id: 'bad' }, 7], last: null })],
  );
  await expect(board.locator('#lb-top .lb-row .lb-score').first()).toHaveText('4,321', {
    timeout: 1000,
  });
  await expect(board.locator('#lb-top .lb-row:not(.empty)')).toHaveCount(1);
  await expect(board.locator('#lb-top .lb-row .lb-name').first()).toHaveText('ZZZ');
  expect(errors).toEqual([]);
});

test('the game and the live board keep working when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = (): never => {
      throw new DOMException('blocked', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', { get: blocked, configurable: true });
  });
  const errors = collectBrowserErrors(page);
  await openGame(page);
  await expect(page.locator('#storage-notice')).toBeVisible();
  await startRun(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#results-record')).toContainText('Not saved on this device');
  await page.locator('#skip-nickname').click();
  await page.locator('#back-to-lobby').click();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#storage-notice')).toBeVisible();
  await expect(page.locator('#lobby-board .board-row:visible')).toHaveCount(1);
  await expect(page.locator('#lobby-board .board-empty')).toBeHidden();
  await startRun(page);

  await page.goto('/leaderboard/');
  await expect(page.locator('#lb-notice')).toBeVisible();
  await expect(page.locator('#lb-top')).toBeVisible();
  expect(errors).toEqual([]);
});

test('storage that fills up mid-visit does not break the run flow', async ({ page }) => {
  const errors = collectBrowserErrors(page);
  await openGame(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = (): never => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await startRun(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#results-record')).toContainText('Not saved on this device');
  await page.locator('#save-nickname').click();
  await expect(page.locator('#results-saved')).toHaveText(/^Saved as GUEST-\d{3}$/);
  await page.locator('#play-again').click();
  await expect(page.locator('#hud')).toBeVisible();
  expect(errors).toEqual([]);
});
