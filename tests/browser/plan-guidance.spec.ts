import { expect, test } from '@playwright/test';

test('participant adds an optional planning step without changing a sourced requirement', async ({ page }) => {
  const state = {
    goals: [{ id: 'fictional-goal', title: 'Explore barber school' }],
    documents: [],
    requirements: [{ id: 'fictional-requirement', sourceDocumentId: 'fictional-document', statement: 'Attend the fictional orientation', status: 'PARTICIPANT_CONFIRMED' }],
    plans: [{ id: 'fictional-draft', version: 1, status: 'DRAFT', content: { steps: ['Attend the fictional orientation'] }, goalId: 'fictional-goal', sourceFilename: 'fictional.eml' }],
  };
  let approvals = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: { answers: [
      { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
      { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
      { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
    ], confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false } });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/plans/fictional-draft/approve') {
      approvals += 1;
      const body = route.request().postDataJSON() as { steps: string[] };
      state.plans[0] = { ...state.plans[0], status: 'APPROVED', content: { steps: body.steps } };
      return route.fulfill({ json: state.plans[0] });
    }
    throw new Error(`Unexpected API request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByRole('button', { name: 'Add my step to this draft' }).click();
  await expect(page.getByText('Describe one step you want to take first.')).toBeVisible();
  await page.getByLabel('What is one manageable step you want to take?').fill('Call a barber school');
  await page.getByLabel('How will you know you made progress?').fill('I get the application details');
  await page.getByLabel('What strength could help you?').fill('I can ask clear questions');
  await page.getByLabel('What might get in the way?').fill('The office is closed');
  await page.getByLabel('What could you try if that happens?').fill('Call the next day');
  await page.getByRole('button', { name: 'Add my step to this draft' }).click();
  await expect(page.getByLabel('Step 1')).toHaveValue('Attend the fictional orientation');
  await expect(page.getByLabel('Step 2')).toHaveValue(/My chosen step: Call a barber school/);
  expect(approvals).toBe(0);
  await page.getByRole('button', { name: 'Approve this plan' }).click();
  await expect(page.getByRole('heading', { name: 'Approved plan, version 1' })).toBeVisible();
  expect(approvals).toBe(1);
  expect(state.plans[0].content.steps[0]).toBe('Attend the fictional orientation');
  expect(state.plans[0].content.steps[1]).toContain('If I get stuck, I could: Call the next day.');
});
