import { expect, test } from '@playwright/test';

type Goal = { id: string; title: string };
type Requirement = { id: string; sourceDocumentId: string; statement: string; status: string };
type Plan = { id: string; version: number; status: string; content: { steps: string[] }; goalId: string; sourceFilename: string };
type State = { goals: Goal[]; documents: unknown[]; requirements: Requirement[]; plans: Plan[] };

function blankState(): State {
  return { goals: [], documents: [], requirements: [], plans: [] };
}

function blankIntake() {
  return { answers: [
    { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
    { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
    { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
  ], confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false };
}

test('failed goal save keeps the entry and retry saves it once', async ({ page }) => {
  const state = blankState();
  let writes = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: blankIntake() });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/goals') {
      writes += 1;
      if (writes === 1) return route.fulfill({ status: 503, json: { error: 'This could not be saved. Please try again.' } });
      const goal = { id: 'fictional-goal', title: 'Prepare for a fictional interview' };
      state.goals.push(goal);
      return route.fulfill({ status: 201, json: goal });
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  await page.goto('/test-harness/journey');
  const goal = page.getByLabel('Your goal, in your own words');
  await goal.fill('Prepare for a fictional interview');
  await page.getByRole('button', { name: 'Save my goal' }).click();
  await expect(page.locator('.journey [role="alert"]')).toHaveText('This could not be saved. Please try again.');
  await expect(goal).toHaveValue('Prepare for a fictional interview');
  await expect(page.locator('.journey [role="status"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Save my goal' }).click();
  await expect(page.locator('.journey [role="status"]')).toHaveText('Goal saved.');
  await expect(goal).toHaveValue('');
  await expect(page.getByLabel('Goal for this plan')).toHaveValue('fictional-goal');
  expect(state.goals).toHaveLength(1);
  expect(writes).toBe(2);
});

test('successful goal save with failed list reload shows only a warning', async ({ page }) => {
  const state = blankState();
  let reads = 0;
  let writes = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: blankIntake() });
    if (path === '/api/state') {
      reads += 1;
      if (reads === 2) return route.fulfill({ status: 503, json: { error: 'List unavailable.' } });
      return route.fulfill({ json: state });
    }
    if (path === '/api/goals') {
      writes += 1;
      const goal = { id: 'fictional-goal', title: 'Explore a fictional course' };
      state.goals.push(goal);
      return route.fulfill({ status: 201, json: goal });
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  await page.goto('/test-harness/journey');
  await page.getByLabel('Your goal, in your own words').fill('Explore a fictional course');
  await page.getByRole('button', { name: 'Save my goal' }).click();
  await expect(page.locator('.journey .warning')).toHaveText('Goal saved, but the list could not reload. Please refresh the page.');
  await expect(page.locator('.journey .success, .journey .error')).toHaveCount(0);
  expect(writes).toBe(1);

  await page.reload();
  await expect(page.getByLabel('Goal for this plan')).toHaveValue('fictional-goal');
  expect(state.goals).toHaveLength(1);
  expect(reads).toBe(3);
});

test('failed plan approval keeps edited steps available for retry', async ({ page }) => {
  const state: State = {
    goals: [{ id: 'fictional-goal', title: 'Practice an interview' }],
    documents: [],
    requirements: [{ id: 'fictional-requirement', sourceDocumentId: 'fictional-document', statement: 'Attend a fictional orientation', status: 'PARTICIPANT_CONFIRMED' }],
    plans: [{ id: 'fictional-draft', version: 1, status: 'DRAFT', content: { steps: ['Call the learning center'] }, goalId: 'fictional-goal', sourceFilename: 'fictional.eml' }],
  };
  let approvals = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: blankIntake() });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/plans/fictional-draft/approve') {
      approvals += 1;
      if (approvals === 1) return route.fulfill({ status: 503, json: { error: 'This could not be saved. Please try again.' } });
      const body = route.request().postDataJSON() as { steps: string[] };
      state.plans[0] = { ...state.plans[0], status: 'APPROVED', content: { steps: body.steps } };
      return route.fulfill({ json: state.plans[0] });
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  await page.goto('/test-harness/journey');
  const step = page.getByLabel('Step 1');
  await expect(step).toHaveValue('Call the learning center');
  await step.fill('Ask about the fictional orientation date');
  await page.getByRole('button', { name: 'Approve this plan' }).click();
  await expect(page.locator('.journey [role="alert"]')).toHaveText('This could not be saved. Please try again.');
  await expect(step).toHaveValue('Ask about the fictional orientation date');
  await expect(page.locator('.journey [role="status"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Approve this plan' }).click();
  await expect(page.locator('.journey [role="status"]')).toHaveText('Plan approved and saved.');
  await expect(page.getByRole('heading', { name: 'Approved plan, version 1' })).toBeVisible();
  await expect(page.getByText('Ask about the fictional orientation date')).toBeVisible();
  expect(approvals).toBe(2);
});

test('failed plan retrieval reports error and never shows a replacement', async ({ page }) => {
  const state: State = {
    goals: [{ id: 'fictional-goal', title: 'Practice an interview' }],
    documents: [],
    requirements: [],
    plans: [{ id: 'fictional-approved', version: 3, status: 'APPROVED', content: { steps: ['Keep the exact approved fictional step'] }, goalId: 'fictional-goal', sourceFilename: 'fictional.eml' }],
  };
  let reads = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: blankIntake() });
    if (path !== '/api/state') throw new Error(`Unexpected API request: ${path}`);
    reads += 1;
    if (reads === 1) return route.fulfill({ status: 503, json: { error: 'Saved records could not be loaded. Please try again.' } });
    return route.fulfill({ json: state });
  });

  await page.goto('/test-harness/journey');
  await expect(page.locator('.journey [role="alert"]')).toHaveText('Saved records could not be loaded. Please try again.');
  await expect(page.getByRole('heading', { name: /Approved plan/ })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Approved plan, version 3' })).toBeVisible();
  await expect(page.getByText('Keep the exact approved fictional step')).toBeVisible();
  expect(reads).toBe(2);
});

test('lost goal response retries the same request without creating another goal', async ({ page }) => {
  const state = blankState();
  const saved = { id: 'fictional-goal', title: 'Prepare for a fictional interview' };
  let writes = 0;
  let firstRequestId = '';
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: blankIntake() });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path !== '/api/goals') throw new Error(`Unexpected API request: ${path}`);
    writes += 1;
    const requestId = route.request().headers()['idempotency-key'];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    if (writes === 1) {
      firstRequestId = requestId;
      state.goals.push(saved);
      return route.abort('failed');
    }
    expect(requestId).toBe(firstRequestId);
    return route.fulfill({ status: 201, json: saved });
  });

  await page.goto('/test-harness/journey');
  const goal = page.getByLabel('Your goal, in your own words');
  await goal.fill(saved.title);
  await page.getByRole('button', { name: 'Save my goal' }).click();
  await expect(page.locator('.journey [role="alert"]')).toContainText('Could not confirm whether this saved.');
  await expect(goal).toHaveValue(saved.title);
  await page.getByRole('button', { name: 'Save my goal' }).click();
  await expect(page.locator('.journey [role="status"]')).toHaveText('Goal saved.');
  expect(state.goals).toHaveLength(1);
  expect(writes).toBe(2);
});

test('lost document response retries the same request without another private file', async ({ page }) => {
  const state = blankState();
  const saved = { id: 'fictional-document', filename: 'fictional.eml' };
  let writes = 0;
  let firstRequestId = '';
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: blankIntake() });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/documents/fictional-document/text') return route.fulfill({ json: { text: 'Attend a fictional orientation.' } });
    if (path !== '/api/documents') throw new Error(`Unexpected API request: ${path}`);
    writes += 1;
    const requestId = route.request().headers()['idempotency-key'];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    if (writes === 1) {
      firstRequestId = requestId;
      state.documents.push(saved);
      return route.abort('failed');
    }
    expect(requestId).toBe(firstRequestId);
    return route.fulfill({ status: 201, json: saved });
  });

  await page.goto('/test-harness/journey');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'fictional.eml', mimeType: 'message/rfc822',
    buffer: Buffer.from('From: fictional@example.test\n\nAttend a fictional orientation.'),
  });
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.locator('.journey [role="alert"]')).toContainText('Could not confirm whether this saved.');
  expect(await page.locator('input[type="file"]').evaluate((input) => (input as HTMLInputElement).files?.length)).toBe(1);
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.locator('.journey [role="status"]')).toHaveText('Private document saved.');
  await expect(page.getByText('Attend a fictional orientation.')).toBeVisible();
  expect(state.documents).toHaveLength(1);
  expect(writes).toBe(2);
});
