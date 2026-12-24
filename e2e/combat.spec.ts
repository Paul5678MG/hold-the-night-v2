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
  await page.locator('#start-sprint').click();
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

/**
 * Aims at a head, presses the left button, steps one tick and releases it, all in one page task.
 * The game clock runs on wall time, so a separate mouse click would let zombies move first.
 */
async function aimAndFire(page: Page, windowId: WindowId, enemyId?: number): Promise<void> {
  await page.evaluate(
    ({ targetWindow, targetEnemyId }) => {
      if (!window.__htn) throw new Error('Debug hook is not available');
      const canvas = document.getElementById('game-canvas');
      if (!canvas) throw new Error('Canvas is not available');
      window.__htn.aimAt(targetWindow, 'head', targetEnemyId);
      canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      window.__htn.advance(1);
      canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
    },
    { targetWindow: windowId, targetEnemyId: enemyId },
  );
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
  await aimAndFire(page, 0);
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.stats.headshots ?? -1))
    .toBe(1);

  const state = await snapshot(page);
  expect(state.stats.shots).toBe(1);
  expect(state.stats.hits).toBe(1);
  expect(state.stats.kills).toBe(1);
  expect(browserErrors).toEqual([]);
});

test('a centre-ray shot collects the gold box that appears after block 1', async ({ page }) => {
  await startDebugRun(page);
  const events = await page.evaluate(async () => {
    const hook = window.__htn;
    const canvas = document.getElementById('game-canvas');
    if (!hook || !canvas) throw new Error('Debug hook is not available');
    const seen = (): string[] => hook.snapshot()?.eventsSeen.map((event) => event.type) ?? [];
    const drawn = (): Promise<unknown> =>
      new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const fire = (): void => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      hook.advance(1);
      canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
    };
    // Defends the windows through block 1, so the run is still going when the box appears.
    for (let turn = 0; turn < 120 && !seen().includes('GoldBoxAppeared'); turn += 1) {
      hook.advance(24);
      const threat = hook
        .snapshot()
        ?.enemies.find((enemy) => ['inside', 'climbing', 'attacking'].includes(enemy.phase));
      if (!threat) continue;
      await drawn();
      hook.aimAt(threat.window, 'head', threat.id);
      fire();
    }
    // The box has to be drawn before the ray can find it.
    await drawn();
    hook.aimAt(0, 'goldBox');
    hook.advance(24);
    fire();
    return seen();
  });
  expect(events).toContain('GoldBoxAppeared');
  expect(events).toContain('GoldBoxCollected');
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

test('mouse only mode: the hint names the buttons and E also places a board', async ({ page }) => {
  const browserErrors = collectBrowserErrors(page);
  await startDebugRun(page);
  await waitForBoardCountA(page, 2);
  await page.evaluate(() => window.__htn?.aimAt(0, 'head'));
  await advance(page, 1);
  await expect(page.locator('#hud-help')).toHaveText('HOLD RIGHT CLICK OR E · PLACE BOARD');
  await page.screenshot({ path: 'test-results/combat/combat-repair-hint.png' });

  await page.keyboard.down('KeyE');
  await advance(page, 60);
  await page.keyboard.up('KeyE');
  expect((await snapshot(page)).stats.repairs).toBe(1);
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

  await page.evaluate(() => {
    const hook = window.__htn;
    const canvas = document.getElementById('game-canvas');
    if (!hook || !canvas) throw new Error('Debug hook is not available');
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 2, bubbles: true }));
    hook.aimAt(0, 'head');
    for (let step = 0; step < 2400; step += 1) {
      const current = hook.snapshot();
      if (!current || current.status !== 'running') break;
      const waitingInA = current.enemies.filter(
        (enemy) => enemy.window === 0 && enemy.phase !== 'dead',
      );
      if (waitingInA.length >= 3) break;
      const target = current.enemies.find(
        (enemy) => enemy.window !== 0 && (enemy.phase === 'climbing' || enemy.phase === 'inside'),
      );
      const ready = current.player.reload === null && current.player.ammo > 0;
      if (target && ready) {
        canvas.dispatchEvent(new PointerEvent('pointerup', { button: 2, bubbles: true }));
        hook.aimAt(target.window, 'head', target.id);
        canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
        hook.advance(1);
        canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
        canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 2, bubbles: true }));
        hook.aimAt(0, 'head');
      } else {
        hook.aimAt(0, 'head');
        hook.advance(1);
      }
    }
    canvas.dispatchEvent(new PointerEvent('pointerup', { button: 2, bubbles: true }));
  });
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
