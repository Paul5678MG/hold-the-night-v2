import { expect, test } from '@playwright/test';
import { advance, clickAndSnapshot, collectBrowserErrors, openGame, snapshot } from './helpers';

test('Free Move: walk to a window and place a board with E', async ({ page }) => {
  const browserErrors = collectBrowserErrors(page);
  await openGame(page);

  const started = await clickAndSnapshot(page, '#start-free');
  expect(started.status).toBe('running');
  expect(started.boards).toEqual([2, 2, 2, 2]);
  expect(started.player.x).toBe(0);
  expect(started.player.z).toBe(0);

  await page.evaluate(() => window.__htn?.aimAt(0, 'body'));

  // At the centre of the cabin window A is 7 m away: out of range.
  await advance(page, 1);
  await expect(page.locator('#hud-help')).toHaveText('GET CLOSER');
  await page.keyboard.down('KeyE');
  await advance(page, 70);
  await page.keyboard.up('KeyE');
  expect((await snapshot(page)).boards[0]).toBe(2);

  // Walk toward the window with W.
  await page.keyboard.down('KeyW');
  await advance(page, 90);
  await page.keyboard.up('KeyW');
  const walked = await snapshot(page);
  expect(walked.player.z).toBeGreaterThan(3.6);
  expect(Math.abs(walked.player.x)).toBeLessThan(0.01);
  await expect(page.locator('#hud-help')).toHaveText('HOLD E · PLACE BOARD');

  // Hold E for more than 60 ticks: one board is placed.
  await page.keyboard.down('KeyE');
  await advance(page, 70);
  await page.keyboard.up('KeyE');
  const built = await snapshot(page);
  expect(built.boards[0]).toBe(3);
  expect(built.stats.repairs).toBe(1);

  expect(browserErrors).toEqual([]);
});

test('Free Move: losing focus clears the keys', async ({ page }) => {
  await openGame(page);
  await clickAndSnapshot(page, '#start-free');

  await page.keyboard.down('KeyW');
  await advance(page, 10);
  const moving = await snapshot(page);
  expect(moving.player.z).toBeGreaterThan(0);

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const before = await snapshot(page);
  await advance(page, 30);
  const after = await snapshot(page);
  expect(after.player.z).toBeCloseTo(before.player.z, 6);
  await page.locator('#resume-run').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  // The OS can keep sending repeats from the original key press after resume.
  await page.evaluate(() =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyW', repeat: true, bubbles: true }),
    ),
  );
  await advance(page, 10);
  expect((await snapshot(page)).player.z).toBeCloseTo(before.player.z, 6);
  await page.keyboard.up('KeyW');
});
