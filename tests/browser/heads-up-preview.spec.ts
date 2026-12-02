import { expect, test } from '@playwright/test';

test('fictional heads-up shows source and next step without claiming a connection or requirement', async ({ page }, testInfo) => {
  const errors: string[] = [];
  const failedRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => failedRequests.push(request.url()));

  await page.goto('/test-harness/heads-up');
  await expect(page.getByRole('heading', { name: 'Your caseworker heads-up' })).toBeVisible();
  await expect(page.getByText('No account is connected, no mailbox or calendar is being read, and no AI model is running.')).toBeVisible();
  await expect(page.getByLabel('Connection status')).toContainText('Calendar · Not connected');
  await expect(page.getByLabel('Connection status')).toContainText('Email · Not connected');
  await expect(page.locator('.heads-up-demo-item')).toHaveCount(3);

  const change = page.locator('.heads-up-demo-item').filter({ hasText: 'A service appointment may have moved' });
  await expect(change).toContainText('Unconfirmed heads-up');
  await expect(change).toContainText('Fictional check · December 1, 2026, 9:00 AM');
  await change.getByText('Why am I seeing this?').click();
  await expect(change).toContainText('Confirm the new time with the provider before traveling.');
  await expect(change).toContainText('Keep the formal requirement unchanged');
  await change.getByRole('button', { name: 'Mark as reviewed' }).click();
  await expect(change.getByRole('button', { name: 'Reviewed · Undo' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Email', exact: true }).click();
  await expect(page.locator('.heads-up-demo-item')).toHaveCount(1);
  await expect(page.locator('.heads-up-demo-item')).toContainText('A school sent a possible enrollment update');
  await expect(page.getByText('A heads-up is not a verified document, a formal requirement, or an approved change to your plan.')).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath('heads-up-preview.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
  expect(failedRequests).toEqual([]);
});
