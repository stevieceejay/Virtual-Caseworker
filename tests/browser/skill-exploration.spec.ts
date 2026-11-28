import { expect, test } from '@playwright/test';

test('participant can browse, filter, and explore an unlisted skill without saving', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', (request) => { if (request.url().startsWith('http://localhost:3000/api/') && request.method() !== 'GET') writes.push(request.url()); });
  await page.goto('/skills');
  await expect(page.getByRole('heading', { name: 'What skill would you like to build?' })).toBeVisible();
  await page.getByRole('button', { name: 'Digital Literacy' }).click();
  await expect(page.getByRole('button', { name: 'Explore Email basics' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Explore Interview practice' })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Find a skill or name your own' }).fill('barbering');
  await page.getByRole('button', { name: 'Explore “barbering” in my own words' }).click();
  await expect(page.getByRole('heading', { name: 'barbering' })).toBeVisible();
  await expect(page.getByText('This is an interest you named.')).toBeVisible();
  expect(writes).toEqual([]);
});

test('AI answers and failures are labeled without implying a saved skill', async ({ page }) => {
  await page.route('**/api/skills/explore', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: 'Practice a short introduction.' }) }));
  await page.goto('/skills');
  await page.getByRole('button', { name: 'Explore Public speaking' }).click();
  await page.getByRole('button', { name: 'What is one small way to practice?' }).click();
  await page.getByRole('button', { name: 'Ask about this skill' }).click();
  await expect(page.getByText('Practice a short introduction.')).toBeVisible();
  await expect(page.getByText('Answers are AI suggestions')).toBeVisible();
  await page.route('**/api/skills/explore', async (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'AI exploration is not available yet.' }) }));
  await page.getByRole('button', { name: 'Ask about this skill' }).click();
  await expect(page.locator('.skills-ai').getByRole('alert')).toContainText('AI exploration is not available yet.');
  await expect(page.getByText('Practice a short introduction.')).toHaveCount(0);
});

test('skills view fits a narrow screen and links to general external platforms', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/skills');
  await page.getByRole('button', { name: 'Explore Everyday math' }).click();
  const coursera = page.getByRole('link', { name: /Coursera/ });
  await expect(coursera).toHaveAttribute('href', 'https://www.coursera.org/');
  await expect(coursera).toHaveAttribute('target', '_blank');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
