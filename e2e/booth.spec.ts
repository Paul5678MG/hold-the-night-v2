import { expect, test } from '@playwright/test';
import {
  booth,
  collectBrowserErrors,
  loseRun,
  openGame,
  skipTime,
  snapshot,
  startRun,
} from './helpers';

const SETTINGS_KEY = 'htn.settings.v1';
const BOARD_KEY = 'htn.board.v1';

test('volume and sensitivity changed by a visitor go back to the operator defaults after 25 s idle', async ({
  page,
}) => {
  const browserErrors = collectBrowserErrors(page);
  await openGame(page);
  const defaults = await booth(page);
  expect(defaults.settings).toEqual({ sensitivity: 1, volume: 0.7, muted: false });
  expect(defaults.level).toBeCloseTo(0.7);

  await page.locator('#open-settings').click();
  await expect(page.locator('#settings')).toBeVisible();
  await page.locator('#setting-volume').fill('0.2');
  await page.locator('#setting-sensitivity').fill('1.8');
  await expect(page.locator('#setting-volume').locator('..')).toContainText('20%');
  await expect(page.locator('#setting-sensitivity').locator('..')).toContainText('1.80×');

  const changed = await booth(page);
  expect(changed.settings).toEqual({ sensitivity: 1.8, volume: 0.2, muted: false });
  expect(changed.sensitivity).toBeCloseTo(1.8);
  expect(changed.level).toBeCloseTo(0.2);
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), SETTINGS_KEY);
  expect(JSON.parse(stored ?? 'null')).toEqual({ sensitivity: 1.8, volume: 0.2, muted: false });

  await page.locator('#setting-mute').click();
  expect((await booth(page)).level).toBe(0);
  await page.locator('#setting-mute').click();
  expect((await booth(page)).level).toBeCloseTo(0.2);

  await skipTime(page, 24_000);
  expect((await booth(page)).settings.volume).toBe(0.2);
  await skipTime(page, 1_000);

  const reset = await booth(page);
  expect(reset.phase).toBe('lobby');
  expect(reset.settings).toEqual({ sensitivity: 1, volume: 0.7, muted: false });
  expect(reset.sensitivity).toBe(1);
  expect(reset.level).toBeCloseTo(0.7);
  await expect(page.locator('#settings')).toBeHidden();
  await expect(page.locator('#lobby')).toBeVisible();
  const storedAfter = await page.evaluate((key) => window.localStorage.getItem(key), SETTINGS_KEY);
  expect(JSON.parse(storedAfter ?? 'null')).toEqual({ sensitivity: 1, volume: 0.7, muted: false });

  await page.locator('#open-settings').click();
  expect(await page.locator('#setting-volume').inputValue()).toBe('0.7');
  expect(await page.locator('#setting-sensitivity').inputValue()).toBe('1');
  expect(browserErrors).toEqual([]);
});

test('settings survive a reload for the same visitor', async ({ page }) => {
  await openGame(page);
  await page.locator('#open-settings').click();
  await page.locator('#setting-sensitivity').fill('0.5');
  await page.reload();
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
  expect((await booth(page)).settings.sensitivity).toBe(0.5);
});

test('losing focus clears input, keeps the clock running, and Resume returns without firing', async ({
  page,
}) => {
  const browserErrors = collectBrowserErrors(page);
  await openGame(page);
  await startRun(page);
  await page.mouse.down({ button: 'right' });
  expect((await snapshot(page)).buttons.right).toBe(true);

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#pause')).toBeVisible();
  expect((await booth(page)).phase).toBe('focusLost');
  const lost = await snapshot(page);
  expect(lost.captured).toBe(false);
  expect(lost.buttons).toEqual({ left: false, leftEdge: false, right: false });
  await expect(page.locator('#pause-seconds')).toContainText('Resume within');

  await page.mouse.up({ button: 'right' });
  await expect.poll(async () => (await snapshot(page)).tick).toBeGreaterThan(lost.tick + 20);

  await page.locator('#resume-run').click();
  await expect(page.locator('#pause')).toBeHidden();
  expect((await booth(page)).phase).toBe('playing');
  const back = await snapshot(page);
  expect(back.captured).toBe(true);
  expect(back.stats.shots).toBe(0);
  expect(back.status).toBe('running');
  expect(browserErrors).toEqual([]);
});

test('a run abandoned after 20 s without Resume is dropped, not saved, and the visitor is wiped', async ({
  page,
}) => {
  await openGame(page);
  await page.locator('#open-settings').click();
  await page.locator('#setting-volume').fill('0.1');
  await page.locator('#close-settings').click();
  await startRun(page);

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#pause')).toBeVisible();
  await skipTime(page, 19_000);
  expect((await booth(page)).phase).toBe('focusLost');
  await skipTime(page, 1_000);

  const after = await booth(page);
  expect(after.phase).toBe('lobby');
  expect(after.settings.volume).toBe(0.7);
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#pause')).toBeHidden();
  await expect(page.locator('#hud')).toBeHidden();
  expect(await page.evaluate((key) => window.localStorage.getItem(key), BOARD_KEY)).toBeNull();
  await expect(page.locator('#lobby-board')).toContainText('Set the first record');
});

test('nothing from one visitor reaches the next: results, initials and settings are wiped after 25 s', async ({
  page,
}) => {
  await openGame(page);
  await startRun(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();
  await page.locator('#enter-initials').click();
  await page.locator('#initial-up-0').click();
  await page.locator('#initial-up-0').click();
  await expect(page.locator('#initial-letter-0')).toHaveText('C');

  await skipTime(page, 24_000);
  await expect(page.locator('#results')).toBeVisible();
  await skipTime(page, 1_000);
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#results')).toBeHidden();
  expect((await booth(page)).phase).toBe('lobby');

  await startRun(page);
  await loseRun(page);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#results')).toHaveAttribute('data-stage', 'summary');
  await page.locator('#enter-initials').click();
  await expect(page.locator('#initial-letter-0')).toHaveText('A');

  const board = await page.evaluate((key) => window.localStorage.getItem(key), BOARD_KEY);
  const entries = (JSON.parse(board ?? '{}') as { entries: unknown[] }).entries;
  expect(entries).toHaveLength(2);
});
