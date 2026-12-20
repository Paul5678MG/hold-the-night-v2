import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  advance,
  collectBrowserErrors,
  fireShots,
  openGame,
  snapshot,
  startFreeMove,
  startRun,
} from './helpers';

const LOW_COLOUR = 'rgb(255, 101, 64)';

async function checkAmmoCounter(page: Page): Promise<void> {
  const ammo = page.locator('#hud-ammo');
  const count = page.locator('#hud-ammo-count');
  const warning = page.locator('#hud-ammo-warning');

  await expect(count).toHaveText('8 / 8');
  await expect(ammo).toHaveAttribute('data-state', 'ok');
  await expect(page.locator('#hud-ammo-bar')).toBeHidden();
  const box = await count.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
  const viewport = page.viewportSize();
  const ammoBox = await ammo.boundingBox();
  expect((ammoBox?.x ?? 0) + (ammoBox?.width ?? 0)).toBeGreaterThan((viewport?.width ?? 0) * 0.85);

  await fireShots(page, 5);
  await expect(count).toHaveText('3 / 8');
  await expect(ammo).toHaveAttribute('data-state', 'ok');
  await expect(warning).toHaveText('');

  await fireShots(page, 1);
  await expect(count).toHaveText('2 / 8');
  await expect(ammo).toHaveAttribute('data-state', 'low');
  await expect(warning).toHaveText('LOW AMMO');
  await expect(count).toHaveCSS('color', LOW_COLOUR);
  await page.screenshot({ path: 'test-results/screens/ammo-low.png' });

  await fireShots(page, 2);
  expect((await snapshot(page)).player.reload).not.toBeNull();
  await expect(ammo).toHaveAttribute('data-state', 'reloading');
  await expect(warning).toHaveText('RELOADING');
  await expect(page.locator('#hud-ammo-bar')).toBeVisible();
  // Read the bar and the countdown in one frame, independent of renderer speed.
  const sample = await page.locator('#hud-ammo-bar .ammo-fill').evaluate((node) => {
    const bar = node.parentElement;
    const left = window.__htn?.snapshot()?.player.reload;
    if (!bar || !left) throw new Error('Expected a reload in progress');
    return { fill: node.getBoundingClientRect().width / bar.getBoundingClientRect().width, left };
  });
  expect(sample.fill).toBeGreaterThan(0);
  expect(sample.fill).toBeLessThan(1);
  expect(sample.fill).toBeCloseTo(1 - sample.left / 72, 2);

  await advance(page, 80);
  await expect(count).toHaveText('8 / 8');
  await expect(ammo).toHaveAttribute('data-state', 'ok');
  await expect(page.locator('#hud-ammo-bar')).toBeHidden();
}

test('Free Move: the ammo counter shows 8 / 8, warns at 2 / 8 and shows the reload', async ({
  page,
}) => {
  const errors = collectBrowserErrors(page);
  await openGame(page);
  await startFreeMove(page);
  await checkAmmoCounter(page);
  expect(errors).toEqual([]);
});

test('Sprint: the same ammo counter warns about low ammo', async ({ page }) => {
  const errors = collectBrowserErrors(page);
  await openGame(page);
  await startRun(page);
  await checkAmmoCounter(page);
  expect(errors).toEqual([]);
});
