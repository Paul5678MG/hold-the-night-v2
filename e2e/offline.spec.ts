import { expect, test } from '@playwright/test';
import { collectBrowserErrors, loseRun, openGame, startRun } from './helpers';

test('after the first load the game and the live board open again offline, even after a reload', async ({
  context,
  page,
}) => {
  const errors = collectBrowserErrors(page);
  await openGame(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const names = await caches.keys();
        const cache = names[0] ? await caches.open(names[0]) : null;
        return cache ? (await cache.keys()).length : 0;
      }),
    )
    .toBeGreaterThan(10);

  const board = await context.newPage();
  await board.goto('/leaderboard/?sprint');
  await expect(board.locator('#lb-top')).toBeVisible();
  await board.reload();
  await expect(board.locator('#lb-top')).toBeVisible();
  await expect
    .poll(() => board.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  await context.setOffline(true);

  await page.reload();
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  await expect(page.locator('#lobby')).toBeVisible();
  await page.reload();
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();

  await startRun(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();

  await board.reload();
  await expect(board.locator('#lb-top')).toBeVisible();
  await expect(board.locator('#lb-last')).toContainText('PLACE #1');

  const fresh = await context.newPage();
  await fresh.goto('/?debug=1');
  await expect(fresh.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  await fresh.goto('/leaderboard/');
  await expect(fresh.locator('#lb-top')).toBeVisible();

  await context.setOffline(false);
  expect(errors.filter((message) => !message.includes('net::ERR'))).toEqual([]);
});
