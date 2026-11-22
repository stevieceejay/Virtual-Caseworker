import { expect, test } from '@playwright/test';

const intake = { answers: [
  { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
  { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
  { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
], confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false };

test('participant links a passage and one self-reported activity across goals after a failed save', async ({ page }) => {
  const state = {
    goals: [
      { id: 'g1', title: 'Earn a diploma', isPriority: true, requirementIds: [], progressIds: [] },
      { id: 'g2', title: 'Find work', isPriority: false, requirementIds: [], progressIds: [] },
    ],
    documents: [{ id: 'd1', filename: 'fictional-enrollment.eml' }], trashedDocuments: [],
    requirements: [{ id: 'r1', sourceDocumentId: 'd1', statement: 'Enrolled in a fictional course.', status: 'PARTICIPANT_CONFIRMED', claimKind: 'ENROLLMENT', goalIds: [] as string[] }],
    plans: [], progress: [] as { id: string; wording: string; value: number; unit: string; activityDate: string; evidenceStatus: string; goalIds: string[] }[],
  };
  let progressAttempts = 0;
  let firstRequestId = '';
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/goals/g2/priority') {
      state.goals.forEach((goal) => { goal.isPriority = goal.id === 'g2'; });
      return route.fulfill({ json: { id: 'g2', isPriority: true } });
    }
    if (path === '/api/goals/g1/requirements') {
      state.requirements[0].goalIds = ['g1'];
      return route.fulfill({ status: 201, json: { goalId: 'g1', requirementId: 'r1' } });
    }
    if (path === '/api/profile/progress') {
      const body = route.request().postDataJSON() as { wording: string; value: number; unit: string; activityDate: string; goalIds: string[] };
      progressAttempts++;
      const requestId = route.request().headers()['idempotency-key'];
      if (progressAttempts === 1) { firstRequestId = requestId; return route.fulfill({ status: 503, json: { error: 'Activity was not saved.' } }); }
      expect(requestId).toBe(firstRequestId);
      expect(body.goalIds).toEqual(['g1', 'g2']);
      state.progress.push({ id: 'p1', ...body, evidenceStatus: 'SELF_REPORTED' });
      return route.fulfill({ status: 201, json: { id: 'p1' } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByRole('button', { name: 'Make my priority' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Find work' })).toContainText('Current priority');
  await page.getByLabel('Goal', { exact: true }).selectOption('g1');
  await page.getByLabel('Document passage').selectOption('r1');
  await page.getByRole('button', { name: 'Link selected passage to selected goal' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Earn a diploma' })).toContainText('fictional-enrollment.eml');
  await page.getByLabel('What did you do?').fill('Studied fictional career reading');
  await page.getByLabel('Amount').fill('2');
  await page.getByLabel('Unit, such as hours').fill('hours');
  await page.getByLabel('Activity date').fill(new Date().toISOString().slice(0, 10));
  const goalChoices = page.getByRole('group', { name: 'Goals this activity supports' });
  await goalChoices.getByLabel('Earn a diploma').check();
  await goalChoices.getByLabel('Find work').check();
  await page.getByRole('button', { name: 'Save self-reported activity' }).click();
  await expect(page.locator('.journey > p[role="alert"]')).toContainText('Activity was not saved.');
  await expect(page.getByLabel('What did you do?')).toHaveValue('Studied fictional career reading');
  await page.getByRole('button', { name: 'Save self-reported activity' }).click();
  await expect(page.getByRole('status')).toContainText('Self-reported activity saved');
  await expect(page.locator('.goal-map-card').filter({ hasText: 'Earn a diploma' })).toContainText('Studied fictional career reading');
  await expect(page.locator('.goal-map-card').filter({ hasText: 'Find work' })).toContainText('Studied fictional career reading');
  expect(state.progress).toHaveLength(1);
  expect(progressAttempts).toBe(2);
});
