import { expect, test } from '@playwright/test';

test('profile folders show each goal area and its linked details one at a time', async ({ page }, testInfo) => {
  const state = {
    goals: [
      { id: 'work-1', title: 'Find fictional work', isPriority: true, pathType: 'work', pathAnswers: { next: 'A fictional bakery' } },
      { id: 'school-1', title: 'Finish fictional class', isPriority: false, pathType: 'education', pathAnswers: { past: 'Some fictional classes' } },
    ],
    trashedGoals: [], documents: [{ id: 'doc-1', filename: 'fictional-work.eml' }],
    requirements: [{ id: 'req-1', sourceDocumentId: 'doc-1', statement: 'Attend fictional orientation', status: 'PARTICIPANT_CONFIRMED', goalIds: ['work-1'] }],
    progress: [{ id: 'progress-1', wording: 'Practiced an interview', value: 2, unit: 'hours', activityDate: '2026-11-29', goalIds: ['work-1'] }],
    plans: [{ id: 'plan-1', version: 1, status: 'APPROVED', content: { steps: ['Practice a fictional interview'] }, goalIds: ['work-1'] }],
  };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/intake') return route.fulfill({ json: { answers: [] } });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/profile');
  const work = page.getByRole('button', { name: /Work 1 saved goal/ });
  const education = page.getByRole('button', { name: /Education 1 saved goal/ });
  await expect(work).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Find fictional work' })).toBeVisible();
  await expect(page.locator('.profile-area-details')).toContainText('Practice a fictional interview');
  await expect(page.locator('.profile-area-details')).toContainText('fictional-work.eml');
  await education.focus();
  await education.press('Enter');
  await expect(education).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Finish fictional class' })).toBeVisible();
  await expect(page.locator('.profile-area-details')).not.toContainText('Practice a fictional interview');
  await expect(page.locator('.profile-area-details')).toContainText('Some fictional classes');
  await page.screenshot({ path: testInfo.outputPath('profile-areas.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
