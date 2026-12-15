import { expect, test } from '@playwright/test';

test('the page loads with the game title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('HOLD THE NIGHT');
  await expect(page.locator('#app')).toHaveText('HOLD THE NIGHT');
});
