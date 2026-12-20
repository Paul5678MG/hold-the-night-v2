import { expect, test } from '@playwright/test';
import type { DebugSnapshot } from '../src/render/runLoop';
import {
  clickAndSnapshot,
  collectBrowserErrors,
  loseRun,
  openGame,
  snapshot,
  startRun,
  startFreeMove,
} from './helpers';

const RUNS = 30;

for (const [mode, start, key] of [
  ['Sprint', startRun, 'htn.board.v1'],
  ['Free Move', startFreeMove, 'htn.board.freeMove.v1'],
] as const) {
  test(
    mode + ': 30 consecutive runs from lobby to results and back stay clean',
    async ({ page }) => {
      test.setTimeout(300_000);
      const errors = collectBrowserErrors(page);
      await openGame(page);
      const meshCounts: number[] = [];
      let finished = 0;

      const expectFreshRun = async (initial?: DebugSnapshot): Promise<void> => {
        const start = initial ?? (await snapshot(page));
        expect(start.tick).toBeLessThan(5);
        expect(start.player.hp).toBe(100);
        expect(start.stats.kills).toBe(0);
        expect(start.stats.shots).toBe(0);
        expect(start.enemies.length).toBeLessThanOrEqual(1);
      };

      const finishRun = async (): Promise<void> => {
        await loseRun(page);
        finished += 1;
        await expect(page.locator('#results')).toBeVisible();
        await expect(page.locator('#hud')).toBeHidden();
        await expect(page.locator('#results-record')).toContainText(`Place #${finished}`);
        await page.locator('#skip-nickname').click();
        await expect(page.locator('#results')).toHaveAttribute('data-stage', 'done');
      };

      for (let run = 1; finished < RUNS; run += 1) {
        const started = await start(page);
        await expectFreshRun(started);
        await finishRun();
        if (run % 2 === 0 || finished >= RUNS) {
          await page.locator('#back-to-lobby').click();
          await expect(page.locator('#lobby')).toBeVisible();
        } else {
          const restarted = await clickAndSnapshot(page, '#play-again');
          await expect(page.locator('#hud')).toBeVisible();
          await expectFreshRun(restarted);
          await page.evaluate(() => window.dispatchEvent(new Event('blur')));
          await page.locator('#resume-run').click();
          await finishRun();
          await page.locator('#back-to-lobby').click();
          await expect(page.locator('#lobby')).toBeVisible();
        }
        meshCounts.push(
          Number(await page.locator('#game-canvas').getAttribute('data-active-meshes')),
        );
      }

      expect(finished).toBeGreaterThanOrEqual(RUNS);
      const stored = await page.evaluate(
        (storageKey) =>
          JSON.parse(window.localStorage.getItem(storageKey) ?? '{}') as { entries: unknown[] },
        key,
      );
      expect(stored.entries.length).toBe(finished);
      expect(Math.max(...meshCounts) - Math.min(...meshCounts)).toBeLessThanOrEqual(8);
      expect(errors).toEqual([]);
    },
  );
}
