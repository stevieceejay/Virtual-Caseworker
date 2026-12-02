import { expect, test } from '@playwright/test';

test('preview concept route stays explicitly fictional and contains no connection action', async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/preview/heads-up');
  await expect(page.getByRole('heading', { name: 'Your caseworker heads-up' })).toBeVisible();
  await expect(page.getByText('No account is connected, no mailbox or calendar is being read, and no AI model is running.')).toBeVisible();
  await expect(page.getByLabel('Connection status')).toContainText('Not connected');
  await expect(page.getByRole('button', { name: /connect/i })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('hosted-heads-up-concept.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(pageErrors).toEqual([]);
});
