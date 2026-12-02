import { expect, test } from '@playwright/test';

test('profile keeps one goal in focus and separates current steps from history', async ({ page }, testInfo) => {
  const state = {
    goals: [
      { id: 'work-a', title: 'Find fictional work', isPriority: true, pathType: 'work', pathAnswers: { next: 'A fictional bakery' } },
      { id: 'work-b', title: 'Explore a second fictional job', isPriority: false, pathType: 'work', pathAnswers: { next: 'A fictional repair shop' } },
    ],
    trashedGoals: [],
    documents: [{ id: 'doc-a', filename: 'fictional-work.eml' }],
    requirements: [
      { id: 'req-a', sourceDocumentId: 'doc-a', statement: 'Attend fictional orientation', status: 'PARTICIPANT_CONFIRMED', goalIds: ['work-a'] },
      { id: 'req-b', sourceDocumentId: 'doc-a', statement: 'Ask for a clearer fictional notice', status: 'SOURCE_REMOVED', goalIds: ['work-b'] },
    ],
    progress: [{ id: 'activity-a', wording: 'Practiced a fictional interview', value: 2, unit: 'hours', activityDate: '2026-11-29', goalIds: ['work-a'] }],
    plans: [
      { id: 'plan-a', version: 2, status: 'APPROVED', content: { steps: ['Practice fictional interview answers'] }, goalIds: ['work-a'] },
      { id: 'plan-b', version: 1, status: 'NEEDS_REVIEW', content: { steps: ['Old fictional step, no longer active'] }, goalIds: ['work-b'] },
    ],
  };
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/intake') return route.fulfill({ json: { answers: [] } });
    throw new Error(`Unexpected request: ${path}`);
  });

  await page.goto('/profile');
  await expect(page.getByLabel('Profile summary')).toContainText('2 saved goals');
  await expect(page.getByText('Your current focus:')).toBeVisible();
  await expect(page.getByRole('button', { name: /Work 2 saved goals/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Find fictional work' })).toBeVisible();
  await expect(page.locator('.profile-next-step')).toContainText('Practice fictional interview answers');
  await expect(page.getByRole('link', { name: 'Review plan' })).toHaveAttribute('href', '/#plan-title');

  await page.locator('.profile-goal-sections details').nth(1).locator('summary').click();
  await expect(page.locator('.profile-goal-sections details').nth(1)).toContainText('fictional-work.eml');
  await expect(page.locator('.profile-goal-sections details').nth(1)).toContainText('participant confirmed');
  await page.locator('.profile-goal-sections details').nth(2).locator('summary').click();
  await expect(page.locator('.profile-goal-sections details').nth(2)).toContainText('Self-reported');

  const secondGoal = page.getByRole('button', { name: 'Explore a second fictional job' });
  await secondGoal.focus();
  await secondGoal.press('Enter');
  await expect(secondGoal).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Explore a second fictional job' })).toBeVisible();
  await expect(page.locator('.profile-next-step')).toContainText('Plan needs review');
  await expect(page.locator('.profile-next-step')).not.toContainText('Old fictional step');
  await page.locator('.profile-goal-sections details').nth(1).locator('summary').click();
  await expect(page.locator('.profile-goal-sections details').nth(1)).toContainText('Source removed — needs a new document');
  await page.locator('.profile-goal-sections details').nth(3).locator('summary').click();
  await expect(page.locator('.profile-goal-sections details').nth(3)).toContainText('Version 1 · needs review');

  await page.getByRole('button', { name: /Education No goal saved yet/ }).click();
  await expect(page.getByText('No goal saved in this area yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add or organize a goal' })).toHaveAttribute('href', '/#goal-title');
  await page.getByRole('button', { name: /Work 2 saved goals/ }).click();
  await expect(page.getByRole('heading', { name: 'Find fictional work' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('profile-interaction.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(pageErrors).toEqual([]);
});
