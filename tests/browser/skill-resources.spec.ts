import { expect, test } from '@playwright/test';

test('category and skill selections show matching lessons without saving anything', async ({ page }, testInfo) => {
  const writes: string[] = [];
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (request.url().startsWith('http://localhost:3000/api/') && request.method() !== 'GET') writes.push(request.url());
  });
  await page.goto('/skills');
  await page.getByRole('button', { name: 'Digital Literacy' }).click();
  const category = page.getByLabel('Digital Literacy learning resources');
  await expect(category.getByRole('link', { name: /Internet Basics — LearnFree/ })).toHaveAttribute('href', 'https://www.learnfree.org/series/internet-basics');
  await page.getByRole('button', { name: 'Explore Email basics' }).click();
  const resources = page.getByLabel('Learning resources');
  await expect(resources.getByRole('link', { name: /Gmail — LearnFree/ })).toHaveAttribute('href', 'https://www.learnfree.org/series/gmail');
  await expect(resources.getByRole('link', { name: /Search YouTube for beginner videos about Email basics/ })).toHaveAttribute('target', '_blank');
  await page.screenshot({ path: testInfo.outputPath('skill-resources-desktop.png'), fullPage: true });
  expect(writes).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('an unlisted interest offers a labeled video search on a phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/skills');
  await page.getByRole('searchbox', { name: 'Find a skill or name your own' }).fill('barbering & styling');
  await page.getByRole('button', { name: 'Explore “barbering & styling” in my own words' }).click();
  const resources = page.getByLabel('Learning resources');
  await expect(resources.getByText('We have not reviewed a lesson for this interest yet.')).toBeVisible();
  const search = resources.getByRole('link', { name: /Search YouTube for beginner videos about barbering & styling/ });
  await expect(search).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=barbering+%26+styling+beginner+lesson');
  await expect(resources.getByText(/search results are not reviewed/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: testInfo.outputPath('skill-resources-phone.png'), fullPage: true });
});
