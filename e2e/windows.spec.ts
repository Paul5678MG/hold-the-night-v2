import { expect, test } from '@playwright/test';

const VIEWS = ['A', 'B', 'C', 'D'] as const;

test('renders all four window views without browser errors', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => browserErrors.push(`page: ${error.message}`));

  for (const view of VIEWS) {
    const errorCount = browserErrors.length;
    await page.goto(`/?view=${view}&ui=0`);
    const canvas = page.locator('#game-canvas');
    await expect(canvas).toHaveAttribute('data-ready', 'true');
    await expect(canvas).toHaveAttribute('data-draw-calls', /\d+/);
    await expect(canvas).toHaveAttribute('data-active-meshes', /\d+/);
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-rain-particles')))
      .toBeGreaterThan(0);
    await page.waitForTimeout(600);

    const metrics = await canvas.evaluate((element) => {
      if (!(element instanceof HTMLCanvasElement)) throw new Error('Expected game canvas');
      return {
        drawCalls: Number(element.dataset.drawCalls),
        activeMeshes: Number(element.dataset.activeMeshes),
      };
    });
    expect(metrics.drawCalls, `draw calls for view ${view}`).toBeGreaterThan(0);
    expect(metrics.activeMeshes, `active meshes for view ${view}`).toBeGreaterThan(0);
    console.info(
      `view=${view} drawCalls=${metrics.drawCalls} activeMeshes=${metrics.activeMeshes}`,
    );

    await page.screenshot({ path: `test-results/windows/window-${view}.png` });
    expect(browserErrors.slice(errorCount), `browser errors for view ${view}`).toEqual([]);
  }
});
