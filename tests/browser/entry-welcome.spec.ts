import { expect, test } from '@playwright/test';

test('welcome introduces the app before the goal chooser without saving a record', async ({ page }, testInfo) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith('http://localhost:3000/api/') && request.method() !== 'GET') writes.push(request.url());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'A place to begin' })).toBeVisible();
  await expect(page.getByText(/Coming home after incarceration or on probation or parole/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What do you want to accomplish?' })).toHaveCount(0);
  const start = page.getByRole('link', { name: /Get started/ });
  await start.focus();
  expect(await start.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe('3px');
  await page.screenshot({ path: testInfo.outputPath('entry-welcome-desktop.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
  await start.click();
  await expect(page).toHaveURL(/\?start=1$/);
  await expect(page.getByRole('heading', { name: 'What do you want to accomplish?' })).toBeVisible();
  expect(writes).toEqual([]);
});

test('direct welcome link and phone layout keep the introduction accessible', async ({ page, request }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/welcome');
  await expect(page.getByRole('heading', { name: 'A place to begin' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Get started/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'I already have an account' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect((await request.get('/welcome-reference.png')).status()).toBe(200);
  await page.screenshot({ path: testInfo.outputPath('entry-welcome-phone.png'), fullPage: true });
});
