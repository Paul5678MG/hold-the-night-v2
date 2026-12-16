import { expect, test } from '@playwright/test';
import { advance, collectBrowserErrors, loseRun, openGame, snapshot, startRun } from './helpers';

test('lobby, HUD and results screens, and a full run from lobby to results and back', async ({
  page,
}) => {
  const browserErrors = collectBrowserErrors(page);
  await openGame(page);

  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#lobby .title')).toContainText('HOLD THE');
  await expect(page.locator('#lobby .tagline')).toHaveText(
    '135 seconds. Four windows. One record.',
  );
  await expect(page.locator('#lobby-board')).toContainText('LOCAL TOP 10');
  await expect(page.locator('#lobby-board')).toContainText('Set the first record');
  await expect(page.locator('#live-board-link')).toHaveAttribute('href', '/leaderboard/');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/screens/lobby.png' });

  await startRun(page);
  await expect(page.locator('#lobby')).toBeHidden();
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#hud-clock')).toHaveText('2:15');
  await expect(page.locator('#hud-wave')).toHaveText('WAVE 1');
  await expect(page.locator('#hud-score')).toHaveText('0 PTS');
  await expect(page.locator('#hud-hp')).toHaveText('♥ 100');
  await expect(page.locator('#hud-weapon')).toHaveText('SENTINEL · 8');

  const reached = await page.evaluate(() => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    for (let tick = 0; tick < 1500; tick += 1) {
      const current = window.__htn.snapshot();
      if (current?.enemies.some((enemy) => enemy.window === 0 && enemy.phase === 'attacking')) {
        return current.tick;
      }
      window.__htn.advance(1);
    }
    return -1;
  });
  expect(reached).toBeGreaterThan(0);
  await advance(page, 140);
  await page.evaluate(() => window.__htn?.aimAt(0, 'head'));
  await page.waitForTimeout(300);
  await expect(page.locator('#hud-warnings')).toContainText(/AT WINDOW|CLIMBING/);
  await page.screenshot({ path: 'test-results/screens/hud.png' });

  await loseRun(page);
  expect((await snapshot(page)).status).toBe('overrun');
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#hud')).toBeHidden();
  await expect(page.locator('#results-heading')).toHaveText('EVENT SPRINT / OVERRUN');
  await expect(page.locator('#results .stat')).toHaveCount(12);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/screens/results.png' });

  await page.locator('#enter-initials').click();
  await expect(page.locator('#initials-picker')).toBeVisible();
  await page.locator('#initial-up-0').click();
  await page.locator('#initial-up-1').click();
  await page.locator('#initial-up-1').click();
  await page.locator('#initial-down-2').click();
  await expect(page.locator('#initial-letter-0')).toHaveText('B');
  await expect(page.locator('#initial-letter-1')).toHaveText('C');
  await expect(page.locator('#initial-letter-2')).toHaveText('Z');
  await page.screenshot({ path: 'test-results/screens/initials.png' });
  await page.locator('#save-initials').click();
  await expect(page.locator('#results-saved')).toHaveText('Saved as BCZ');

  await page.locator('#back-to-lobby').click();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#lobby-board')).toContainText('BCZ');
  await expect(page.locator('#results')).toBeHidden();

  await startRun(page);
  expect((await snapshot(page)).tick).toBeLessThan(5);
  expect(browserErrors).toEqual([]);
});
