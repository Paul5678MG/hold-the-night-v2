import { expect, test } from '@playwright/test';

test('the page loads the game canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('HOLD THE NIGHT');
  await expect(page.locator('#game-canvas')).toBeVisible();
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
});

test('caps the renderer backing resolution at 1.5 device pixels', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 2 });
  });
  await page.goto('/');
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-ready', 'true');

  const pixelRatio = await page.locator('#game-canvas').evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Expected game canvas');
    return canvas.width / canvas.clientWidth;
  });

  expect(pixelRatio).toBeCloseTo(1.5, 1);
});

test('START SPRINT captures the mouse and starts the run without firing, and debug is opt-in', async ({
  page,
}) => {
  await page.goto('/?view=A');
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  expect(await page.evaluate(() => window.__htn)).toBeUndefined();

  await page.goto('/?view=A&debug=1');
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__htn?.snapshot() === null)).toBe(true);
  await page.locator('#start-sprint').click();
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.status ?? null))
    .toBe('running');

  const captured = await page.evaluate(() => {
    const snapshot = window.__htn?.snapshot() as { captured?: boolean } | null | undefined;
    return snapshot?.captured ?? false;
  });
  const shots = await page.evaluate(() => window.__htn?.snapshot()?.stats.shots ?? -1);
  expect(captured).toBe(true);
  expect(shots).toBe(0);
});
