import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { WindowId } from '../src/simulation/types';
import type { DebugSnapshot } from '../src/render/runLoop';

function collectBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  return errors;
}

async function startDebugRun(page: Page): Promise<void> {
  await page.goto('/?view=A&debug=1');
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  await page.mouse.click(640, 360);
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.status ?? null))
    .toBe('running');
}

async function snapshot(page: Page): Promise<DebugSnapshot> {
  const result = await page.evaluate(() => window.__htn?.snapshot() ?? null);
  if (!result) throw new Error('Debug snapshot is not available');
  return result;
}

async function advance(page: Page, ticks: number): Promise<void> {
  await page.evaluate((count) => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    window.__htn.advance(count);
  }, ticks);
}

async function advanceTo(page: Page, tick: number): Promise<void> {
  const current = await snapshot(page);
  if (current.tick < tick) await advance(page, tick - current.tick);
}

async function fireAtHead(page: Page, windowId: WindowId): Promise<void> {
  const initial = await snapshot(page);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await advance(page, 20);
    const before = await snapshot(page);
    await page.evaluate((targetWindow) => {
      if (!window.__htn) throw new Error('Debug hook is not available');
      window.__htn.aimAt(targetWindow, 'head');
    }, windowId);
    await page.mouse.click(640, 360);
    await expect
      .poll(() => page.evaluate(() => window.__htn?.snapshot()?.stats.shots ?? -1))
      .toBe(before.stats.shots + 1);
    const result = await snapshot(page);
    if (result.stats.headshots > initial.stats.headshots) return;
  }
  throw new Error(`Could not register a headshot at window ${windowId}`);
}

async function waitForBoardCountA(page: Page, boardCount: number): Promise<DebugSnapshot> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const state = await snapshot(page);
    if (state.boards[0] === boardCount) return state;
    if (state.status !== 'running') throw new Error('Run ended before window A broke');
    await advance(page, 50);
  }
  throw new Error('Window A did not break within the simulated time budget');
}

test('a centre-ray head shot damages and kills the first A zombie', async ({ page }) => {
  const browserErrors = collectBrowserErrors(page);
  await startDebugRun(page);
  const atWindow = await page.evaluate(() => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    const readyPhases = ['queued', 'attacking'];
    let current = window.__htn.snapshot();
    for (let tick = 0; tick < 1000; tick += 1) {
      const ready = current?.enemies.some(
        (enemy) => enemy.window === 0 && readyPhases.includes(enemy.phase),
      );
      if (current && ready) {
        window.__htn.aimAt(0, 'head');
        return current;
      }
      window.__htn.advance(1);
      current = window.__htn.snapshot();
    }
    throw new Error('No zombie reached window A within the simulated time budget');
  });
  expect(
    atWindow.enemies.some(
      (enemy) => enemy.window === 0 && (enemy.phase === 'queued' || enemy.phase === 'attacking'),
    ),
  ).toBe(true);
  await page.screenshot({ path: 'test-results/combat/combat-fire.png' });
  await page.mouse.click(640, 360);
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.stats.headshots ?? -1))
    .toBe(1);

  const state = await snapshot(page);
  expect(state.stats.shots).toBe(1);
  expect(state.stats.hits).toBe(1);
  expect(state.stats.kills).toBe(1);
  expect(browserErrors).toEqual([]);
});

test('holding right click repairs a broken A board and shows the preview', async ({ page }) => {
  const browserErrors = collectBrowserErrors(page);
  await startDebugRun(page);
  const broken = await waitForBoardCountA(page, 2);
  expect(broken.boards[0]).toBe(2);

  await page.evaluate(() => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    window.__htn.aimAt(0, 'head');
  });
  await page.mouse.down({ button: 'right' });
  expect((await snapshot(page)).buttons.right).toBe(true);
  await advance(page, 30);
  const preview = await snapshot(page);
  expect(preview.player.repair?.window).toBe(0);
  expect(preview.player.repair?.progress).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/combat/combat-repair.png' });

  await advance(page, 30);
  await page.mouse.up({ button: 'right' });
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.stats.repairs ?? -1))
    .toBe(1);
  const repaired = await snapshot(page);
  expect(
    repaired.eventsSeen.some((event) => event.type === 'BoardPlaced' && event.window === 0),
  ).toBe(true);
  expect(repaired.boards[0]).toBeGreaterThanOrEqual(2);
  expect(browserErrors).toEqual([]);
});

test('a zombie reaches the cabin and uses the inside pose', async ({ page }) => {
  const browserErrors = collectBrowserErrors(page);
  await startDebugRun(page);
  const state = await page.evaluate(() => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    let current = window.__htn.snapshot();
    for (let tick = 0; tick < 1000; tick += 1) {
      if (current?.eventsSeen.some((event) => event.type === 'EnemyInside' && event.window === 0)) {
        window.__htn.aimAt(0, 'body');
        return current;
      }
      window.__htn.advance(1);
      current = window.__htn.snapshot();
    }
    throw new Error('No A zombie entered within the simulated time budget');
  });

  expect(state.eventsSeen.some((event) => event.type === 'EnemyInside' && event.window === 0)).toBe(
    true,
  );
  expect(state.enemies.some((enemy) => enemy.window === 0 && enemy.phase === 'inside')).toBe(true);
  await page.screenshot({ path: 'test-results/combat/combat-inside.png' });
  expect(browserErrors).toEqual([]);
});

test('keeps draw calls under 120 with three A zombies in view', async ({ page }) => {
  const browserErrors = collectBrowserErrors(page);
  await startDebugRun(page);

  const kills: Array<{ tick: number; window: WindowId }> = [
    { tick: 560, window: 0 },
    { tick: 585, window: 1 },
    { tick: 610, window: 2 },
    { tick: 730, window: 3 },
    { tick: 870, window: 2 },
    { tick: 1012, window: 3 },
    { tick: 1297, window: 1 },
  ];
  for (const target of kills) {
    await advanceTo(page, target.tick);
    await fireAtHead(page, target.window);
  }

  await advanceTo(page, 2398);
  const state = await snapshot(page);
  const zombiesInA = state.enemies.filter((enemy) => enemy.window === 0 && enemy.phase !== 'dead');
  expect(state.status).toBe('running');
  expect(zombiesInA.length).toBeGreaterThanOrEqual(3);

  await page.evaluate(() => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    window.__htn.aimAt(0, 'head');
  });
  await page.screenshot({ path: 'test-results/combat/combat-three-zombies.png' });
  const canvas = page.locator('#game-canvas');
  const drawCalls = Number(await canvas.getAttribute('data-draw-calls'));
  const activeMeshes = Number(await canvas.getAttribute('data-active-meshes'));
  console.info(
    `combat drawCalls=${drawCalls} activeMeshes=${activeMeshes} zombies=${zombiesInA.length}`,
  );
  expect(drawCalls).toBeGreaterThan(0);
  expect(drawCalls).toBeLessThan(120);
  expect(browserErrors).toEqual([]);
});
