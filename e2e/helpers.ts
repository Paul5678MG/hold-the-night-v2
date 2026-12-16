import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { BoothDebug } from '../src/ui/booth';
import type { DebugSnapshot } from '../src/render/runLoop';

export function collectBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  return errors;
}

export async function openGame(page: Page, query = 'debug=1'): Promise<void> {
  await page.goto(`/?${query}`);
  await expect(page.locator('#game-canvas[data-ready="true"]')).toBeVisible();
}

export async function startRun(page: Page): Promise<void> {
  await page.locator('#start-sprint').click();
  await expect
    .poll(() => page.evaluate(() => window.__htn?.snapshot()?.status ?? null))
    .toBe('running');
}

export async function snapshot(page: Page): Promise<DebugSnapshot> {
  const result = await page.evaluate(() => window.__htn?.snapshot() ?? null);
  if (!result) throw new Error('Debug snapshot is not available');
  return result;
}

export async function advance(page: Page, ticks: number): Promise<void> {
  await page.evaluate((count) => {
    if (!window.__htn) throw new Error('Debug hook is not available');
    window.__htn.advance(count);
  }, ticks);
}

export async function booth(page: Page): Promise<ReturnType<BoothDebug['snapshot']>> {
  const result = await page.evaluate(() => window.__htnBooth?.snapshot() ?? null);
  if (!result) throw new Error('Booth debug hook is not available');
  return result;
}

export async function skipTime(page: Page, ms: number): Promise<void> {
  await page.evaluate((amount) => {
    if (!window.__htnBooth) throw new Error('Booth debug hook is not available');
    window.__htnBooth.skipTime(amount);
  }, ms);
}

/** Lets the idle player lose: nothing is fired, so the run ends as overrun. */
export async function loseRun(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const state = await snapshot(page);
    if (state.status !== 'running') return;
    await advance(page, 600);
  }
  throw new Error('The run did not end');
}
