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
