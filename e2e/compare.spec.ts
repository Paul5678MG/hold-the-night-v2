import { expect, test } from '@playwright/test';
import type { DebugScenario } from '../src/render/runLoop';

const referenceScenarios: readonly DebugScenario[] = [
  'zombie-walker',
  'zombie-runner',
  'zombie-brute',
  'zombie-at-boards',
  'zombie-climbing',
  'weapon-sentinel',
  'weapon-sentinel-firing',
  'weapon-reloading',
  'weapon-arc-rifle',
  'weapon-arc-rifle-firing',
  'weapon-breaker',
  'weapon-breaker-firing',
  'window-board-fall',
  'window-shards',
  'window-repair-preview',
  'window-glass',
  'gold-box',
];

test('captures staged render references and stays under the draw-call budget', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?view=A&debug=1');
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  await page.locator('#start-sprint').click();
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.status ?? null))
    .toBe('running');
  await page.addStyleTag({ content: '#ui-root { display: none !important; }' });

  for (const scenario of referenceScenarios) {
    await page.evaluate((name) => {
      if (!window.__htn) throw new Error('Debug hook is not available');
      window.__htn.stage(name);
    }, scenario);
    await page.waitForTimeout(80);
    await page.screenshot({ path: `test-results/compare/${scenario}.png` });
  }

  await page.evaluate(() => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    window.__htn.stage('draw-call-stress');
  });
  await page.waitForTimeout(80);
  const stress = await page.evaluate(() => ({
    drawCalls: Number(document.getElementById('game-canvas')?.dataset.drawCalls ?? 0),
    zombieCount: window.__htn?.snapshot()?.enemies.length ?? 0,
  }));
  console.log('Stress frame', stress);
  expect(stress.zombieCount).toBe(8);
  expect(stress.drawCalls).toBeGreaterThan(0);
  expect(stress.drawCalls).toBeLessThan(120);
  await page.screenshot({ path: 'test-results/compare/draw-call-stress.png' });
});
