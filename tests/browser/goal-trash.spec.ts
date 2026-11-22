import { expect, test } from '@playwright/test';

const intake = { answers: [
  { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
  { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
  { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
], confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false };

test('goal Trash requires review, preserves shared progress, and restoration keeps the old plan inactive', async ({ page }) => {
  type Goal = { id: string; title: string; isPriority: boolean; requirementIds: string[]; progressIds: string[] };
  type TrashedGoal = { id: string; title: string; purgeAfter: string; restorable: boolean; linkedProgressCount: number };
  const state = {
    goals: [
      { id: 'g1', title: 'Earn a fictional diploma', isPriority: true, requirementIds: ['r1'], progressIds: ['p1'] },
      { id: 'g2', title: 'Prepare for fictional work', isPriority: false, requirementIds: [], progressIds: ['p1'] },
    ] as Goal[],
    trashedGoals: [] as TrashedGoal[],
    documents: [{ id: 'd1', filename: 'fictional-notice.eml' }], trashedDocuments: [],
    requirements: [{ id: 'r1', sourceDocumentId: 'd1', statement: 'Attend a fictional appointment.', status: 'PARTICIPANT_CONFIRMED', claimKind: 'REQUIREMENT', goalIds: ['g1'] }],
    plans: [{ id: 'plan1', version: 1, status: 'APPROVED', content: { steps: ['Ask about Earn a fictional diploma'] }, goalIds: ['g1'], goalId: 'g1', sourceFilename: 'fictional-notice.eml' }],
    progress: [{ id: 'p1', wording: 'Practiced fictional reading', value: 3, unit: 'hours', activityDate: '2026-11-20', evidenceStatus: 'SELF_REPORTED', goalIds: ['g1', 'g2'] }],
  };
  let attempts = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/goals/g1/trash') {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'Goal was not moved to Trash.' } });
      const body = route.request().postDataJSON() as { replacementPriorityId: string };
      expect(body.replacementPriorityId).toBe('g2');
      const removed = state.goals.shift()!;
      state.goals[0].isPriority = true;
      state.trashedGoals.push({ id: removed.id, title: removed.title, purgeAfter: '2026-12-21T00:00:00.000Z', restorable: true, linkedProgressCount: 1 });
      state.plans[0].status = 'NEEDS_REVIEW';
      return route.fulfill({ json: { id: 'g1' } });
    }
    if (path === '/api/goals/g1/restore') {
      const restored = state.trashedGoals.shift()!;
      state.goals.unshift({ id: restored.id, title: restored.title, isPriority: false, requirementIds: ['r1'], progressIds: ['p1'] });
      return route.fulfill({ json: { id: 'g1', isPriority: false } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  const card = page.locator('.goal-map-card').filter({ hasText: 'Earn a fictional diploma' });
  await card.getByRole('button', { name: 'Move goal to Trash' }).click();
  await expect(card).toContainText('1 linked progress entry stays');
  await expect(card).toContainText('1 related plan version will need review');
  await card.getByLabel('New priority, if you want one').selectOption('g2');
  await card.getByRole('button', { name: 'Cancel' }).click();
  await expect(card.getByRole('button', { name: 'Move goal to Trash' })).toBeVisible();
  await card.getByRole('button', { name: 'Move goal to Trash' }).click();
  await card.getByLabel('New priority, if you want one').selectOption('g2');
  await card.getByRole('button', { name: 'Confirm moving goal to Trash' }).click();
  await expect(page.locator('.journey > p[role="alert"]')).toContainText('Goal was not moved to Trash.');
  await expect(card.getByRole('button', { name: 'Confirm moving goal to Trash' })).toBeVisible();
  await card.getByRole('button', { name: 'Confirm moving goal to Trash' }).click();
  await expect(page.getByRole('heading', { name: 'Goal Trash' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan version 1 needs review' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your overall development record' })).toBeVisible();
  await expect(page.locator('.goal-map-card').filter({ hasText: 'Prepare for fictional work' })).toContainText('Current priority');
  await expect(page.getByRole('heading', { name: 'Progress history' }).locator('..')).toContainText('Practiced fictional reading');
  await page.getByRole('button', { name: 'Restore goal' }).click();
  await expect(page.locator('.goal-map-card').filter({ hasText: 'Earn a fictional diploma' })).toContainText('Active goal');
  await expect(page.getByRole('heading', { name: 'Plan version 1 needs review' })).toBeVisible();
  await expect(page.locator('.goal-map-card').filter({ hasText: 'Prepare for fictional work' })).toContainText('Current priority');
  expect(attempts).toBe(2);
});
