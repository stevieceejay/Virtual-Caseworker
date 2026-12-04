import { expect, test } from '@playwright/test';

test('welcome offers choices without saving a goal', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'A place to begin' })).toBeVisible();
  await page.getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'What do you want to accomplish?' })).toBeVisible();
  await page.getByRole('button', { name: /Work Build skills/ }).click();
  await expect(page.getByText('Work can start with one small step.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Get started/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Save my goal/ })).toHaveCount(0);
});

test('signed-out requests cannot read or write participant records', async ({ request }) => {
  const state = await request.get('/api/state');
  expect(state.status()).toBe(401);
  expect(await state.json()).toEqual({ error: 'Please sign in to continue.' });

  const save = await request.post('/api/goals', { data: { title: 'Fictional goal' } });
  expect(save.status()).toBe(401);

  for (const path of ['/api/intake', '/api/documents/fictional-id/trash', '/api/documents/fictional-id/restore', '/api/requirements/fictional-id/correct']) {
    const response = path === '/api/intake' ? await request.get(path) : await request.post(path, { data: {} });
    expect(response.status(), path).toBe(401);
  }
});

test('cross-origin writes are rejected before authentication', async ({ request }) => {
  const result = await request.post('/api/goals', {
    data: { title: 'Fictional goal' },
    headers: { origin: 'https://unrelated.example' },
  });
  expect(result.status()).toBe(403);
  const trash = await request.post('/api/documents/fictional-id/trash', {
    headers: { origin: 'https://unrelated.example' },
  });
  expect(trash.status()).toBe(403);
});

test('small screens do not hide the goal choices offscreen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('button', { name: /Substance healing/ })).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewport = page.viewportSize();
  expect(width).toBeLessThanOrEqual(viewport?.width ?? 0);
});
