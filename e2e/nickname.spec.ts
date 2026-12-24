import { expect, test } from '@playwright/test';
import {
  booth,
  collectBrowserErrors,
  loseRun,
  openGame,
  skipTime,
  startFreeMove,
  startRun,
} from './helpers';

const SPRINT_KEY = 'htn.board.v1';
const FREE_KEY = 'htn.board.freeMove.v1';

test('a nickname is saved from the results screen and shows on the live board and in the lobby', async ({
  context,
  page,
}) => {
  const errors = collectBrowserErrors(page);
  const board = await context.newPage();
  const boardErrors = collectBrowserErrors(board);
  await board.setViewportSize({ width: 1920, height: 1080 });
  await board.goto('/leaderboard/');
  await expect(board.locator('#lb-mode')).toContainText('FREE MOVE');
  await expect(board.locator('#lb-record')).toContainText('NO RUNS YET');

  await page.bringToFront();
  await openGame(page);
  await startFreeMove(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#results')).toHaveAttribute('data-stage', 'summary');

  const field = page.locator('#nickname-input');
  await expect(field).toHaveValue(/^GUEST-\d{3}$/);
  await expect(field).toHaveAttribute('maxlength', '12');

  await field.fill('A');
  await page.locator('#save-nickname').click();
  await expect(page.locator('#nickname-error')).toBeVisible();
  await expect(page.locator('#results')).toHaveAttribute('data-stage', 'summary');
  await field.fill('<b>hi</b>');
  await page.locator('#save-nickname').click();
  await expect(page.locator('#nickname-error')).toBeVisible();
  await field.fill('shit');
  await page.locator('#save-nickname').click();
  await expect(page.locator('#nickname-error')).toBeVisible();

  await field.fill('');
  await field.focus();
  await page.keyboard.type('wasd e-r');
  await expect(field).toHaveValue('wasd e-r');
  await field.fill('  Night Owl  ');
  await page.screenshot({ path: 'test-results/screens/nickname.png' });
  await page.locator('#save-nickname').click();
  await expect(page.locator('#results-saved')).toHaveText('Saved as Night Owl');

  const started = Date.now();
  await board.bringToFront();
  await expect(board.locator('#lb-top .lb-row .lb-name').first()).toHaveText('Night Owl', {
    timeout: 1000,
  });
  expect(Date.now() - started).toBeLessThan(1500);
  await expect(board.locator('#lb-record')).toContainText('Night Owl');
  await expect(board.locator('#lb-last')).toContainText('Night Owl');

  await page.bringToFront();
  await page.locator('#back-to-lobby').click();
  await expect(page.locator('#lobby-board-title')).toContainText('FREE MOVE');
  await expect(page.locator('#lobby-board .board-row:visible .name').first()).toHaveText(
    'Night Owl',
  );

  const stored = await page.evaluate(
    ([free, sprint]) => [
      window.localStorage.getItem(free as string),
      window.localStorage.getItem(sprint as string),
    ],
    [FREE_KEY, SPRINT_KEY],
  );
  expect(stored[0]).toContain('Night Owl');
  expect(stored[1]).toBeNull();
  expect(errors).toEqual([]);
  expect(boardErrors).toEqual([]);
});

test('the Free Move and Sprint boards and live boards are separate', async ({ context, page }) => {
  await openGame(page);
  await startFreeMove(page);
  await loseRun(page);
  await page.locator('#nickname-input').fill('Free Runner');
  await page.locator('#save-nickname').click();
  await page.locator('#back-to-lobby').click();

  await startRun(page);
  await loseRun(page);
  await page.locator('#nickname-input').fill('Mouse Pilot');
  await page.locator('#save-nickname').click();
  await expect(page.locator('#results-saved')).toHaveText('Saved as Mouse Pilot');
  await page.locator('#back-to-lobby').click();

  expect((await booth(page)).selectedMode).toBe('sprint');
  await expect(page.locator('#lobby-board-title')).toContainText('MOUSE ONLY');
  await expect(page.locator('#lobby-board')).toContainText('Mouse Pilot');
  await expect(page.locator('#lobby-board')).not.toContainText('Free Runner');
  await expect(page.locator('#live-board-link')).toHaveAttribute('href', '/leaderboard/?sprint');

  await page.locator('#board-tab-freeMove').click();
  await expect(page.locator('#lobby-board-title')).toContainText('FREE MOVE');
  await expect(page.locator('#lobby-board')).toContainText('Free Runner');
  await expect(page.locator('#lobby-board')).not.toContainText('Mouse Pilot');
  await expect(page.locator('#live-board-link')).toHaveAttribute('href', '/leaderboard/');

  const free = await context.newPage();
  await free.goto('/leaderboard/');
  await expect(free.locator('#lb-top .lb-name').first()).toHaveText('Free Runner');
  await expect(free.locator('#lb-top')).not.toContainText('Mouse Pilot');
  const sprint = await context.newPage();
  await sprint.goto('/leaderboard/?sprint');
  await expect(sprint.locator('#lb-mode')).toContainText('MOUSE ONLY');
  await expect(sprint.locator('#lb-top .lb-name').first()).toHaveText('Mouse Pilot');
  await expect(sprint.locator('#lb-top')).not.toContainText('Free Runner');
});

test('older records with initials still load on the board and in the lobby', async ({ page }) => {
  await openGame(page);
  const entry = {
    id: 'old',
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
  await page.evaluate(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    [SPRINT_KEY, JSON.stringify({ version: 1, entries: [entry], last: entry })],
  );
  await page.reload();
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  await page.locator('#board-tab-sprint').click();
  await expect(page.locator('#lobby-board')).toContainText('ZZZ');
  await expect(page.locator('#lobby-board')).toContainText('4,321');
  await page.goto('/leaderboard/?sprint');
  await expect(page.locator('#lb-top .lb-name').first()).toHaveText('ZZZ');
});

test('after 25 s idle the lobby returns to Free Move and no nickname reaches the next visitor', async ({
  page,
}) => {
  await openGame(page);
  await page.locator('#board-tab-sprint').click();
  expect((await booth(page)).selectedMode).toBe('sprint');
  await skipTime(page, 24_000);
  expect((await booth(page)).selectedMode).toBe('sprint');
  await skipTime(page, 1_000);
  expect((await booth(page)).selectedMode).toBe('freeMove');
  await expect(page.locator('#board-tab-freeMove')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#lobby-board-title')).toContainText('FREE MOVE');

  await startFreeMove(page);
  await loseRun(page);
  await page.locator('#nickname-input').fill('Visitor One');
  await skipTime(page, 25_000);
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#results')).toBeHidden();
  expect((await booth(page)).selectedMode).toBe('freeMove');
  await expect(page.locator('#nickname-input')).toHaveValue('');
  await expect(page.locator('#lobby-board')).not.toContainText('Visitor One');

  await startFreeMove(page);
  await loseRun(page);
  await expect(page.locator('#nickname-input')).toHaveValue(/^GUEST-\d{3}$/);
  const free = await page.evaluate((key) => window.localStorage.getItem(key), FREE_KEY);
  expect(free).not.toContain('Visitor One');
});
