import { expect, test } from '@playwright/test';

test('planning AI refuses signed-out and cross-origin requests', async ({ request }) => {
  const data = { action: 'Call a fictional school', progress: '', date: '', strength: '', support: '', barrier: '', response: '' };
  const signedOut = await request.post('/api/plans/guidance', { data });
  expect(signedOut.status()).toBe(401);
  const crossOrigin = await request.post('/api/plans/guidance', { data, headers: { origin: 'https://unrelated.example' } });
  expect(crossOrigin.status()).toBe(403);
});

test('AI planning is default, keeps answers across mode switches, and needs participant approval', async ({ page }, testInfo) => {
  const state = {
    goals: [{ id: 'fictional-goal', title: 'Explore barber school' }], documents: [], requirements: [],
    plans: [{ id: 'fictional-draft', version: 1, status: 'DRAFT', content: { steps: ['Check the fictional source'] }, goalId: 'fictional-goal' }],
  };
  let guidanceCalls = 0;
  let approvals = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: { answers: [], confirmed: false, nextQuestionKey: null, skipReasonCollectionAvailable: false } });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/plans/guidance') {
      guidanceCalls++;
      const body = route.request().postDataJSON() as { action: string };
      expect(body.action).toBe('Call the fictional barber school');
      if (guidanceCalls === 1) return route.fulfill({ status: 503, json: { error: 'AI guidance could not answer right now. You can guide your own plan.' } });
      return route.fulfill({ json: { suggestion: 'I will call the fictional barber school and ask for application details.' } });
    }
    if (path === '/api/plans/fictional-draft/approve') {
      approvals++;
      const body = route.request().postDataJSON() as { steps: string[] };
      state.plans[0] = { ...state.plans[0], status: 'APPROVED', content: { steps: body.steps } };
      return route.fulfill({ json: state.plans[0] });
    }
    throw new Error(`Unexpected API request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await expect(page.getByRole('button', { name: 'Guide me with AI' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('What is one manageable step you want to take?').fill('Call the fictional barber school');
  await page.getByRole('button', { name: 'Guide my own plan' }).click();
  await expect(page.getByLabel('What is one manageable step you want to take?')).toHaveValue('Call the fictional barber school');
  await page.getByRole('button', { name: 'Guide me with AI' }).click();
  await page.getByRole('button', { name: 'Ask AI to suggest a step' }).click();
  await expect(page.locator('.plan-guidance [role="alert"]')).toContainText('You can guide your own plan');
  await expect(page.getByLabel('What is one manageable step you want to take?')).toHaveValue('Call the fictional barber school');
  await page.getByRole('button', { name: 'Ask AI to suggest a step' }).click();
  await expect(page.getByLabel('AI suggestion — review and edit before adding')).toHaveValue(/fictional barber school/);
  await page.locator('.plan-guidance').screenshot({ path: testInfo.outputPath('plan-guidance.png') });
  expect(guidanceCalls).toBe(2);
  expect(approvals).toBe(0);
  await page.getByLabel('AI suggestion — review and edit before adding').fill('I will ask about the fictional program next week.');
  await page.getByRole('button', { name: 'Add reviewed suggestion to this draft' }).click();
  await expect(page.getByLabel('Step 1')).toHaveValue('Check the fictional source');
  await expect(page.getByLabel('Step 2')).toHaveValue('I will ask about the fictional program next week.');
  expect(approvals).toBe(0);
  await page.getByRole('button', { name: 'Approve this plan' }).click();
  expect(approvals).toBe(1);
});
