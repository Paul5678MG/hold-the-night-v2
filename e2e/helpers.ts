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

export async function clickAndSnapshot(page: Page, selector: string): Promise<DebugSnapshot> {
  const result = await page.evaluate((buttonSelector) => {
    const button = document.querySelector<HTMLElement>(buttonSelector);
    if (!button) throw new Error(`Button ${buttonSelector} is not available`);
    button.click();
    return window.__htn?.snapshot() ?? null;
  }, selector);
  if (!result) throw new Error('Debug snapshot is not available');
  return result;
}

export async function startRun(page: Page): Promise<DebugSnapshot> {
  const result = await clickAndSnapshot(page, '#start-sprint');
  expect(result.status).toBe('running');
  return result;
}

export async function startFreeMove(page: Page): Promise<DebugSnapshot> {
  const result = await clickAndSnapshot(page, '#start-free');
  expect(result.status).toBe('running');
  return result;
}

/** Fires single shots with a left click on the canvas, waiting out the shot interval. */
export async function fireShots(page: Page, count: number): Promise<void> {
  await page.evaluate((shots) => {
    const hook = window.__htn;
    const canvas = document.getElementById('game-canvas');
    if (!hook || !canvas) throw new Error('Debug hook is not available');
    for (let shot = 0; shot < shots; shot += 1) {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      hook.advance(1);
      canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
      hook.advance(20);
    }
  }, count);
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
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const state = await snapshot(page);
    if (state.status !== 'running') return;
    await advance(page, 600);
  }
  throw new Error('The run did not end');
}
