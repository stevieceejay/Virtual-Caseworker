import { expect, test } from '@playwright/test';

const intake = { answers: [
  { key: 'supervision_type', text: 'Probation', skipCount: 0, confirmed: true },
  { key: 'supervision_system', text: 'Adult system', skipCount: 0, confirmed: true },
  { key: 'supervision_document', text: 'Upload a copy', skipCount: 0, confirmed: true },
], confirmed: true, nextQuestionKey: null };

test('education answers save to their goal and appear on the separate profile', async ({ page }, testInfo) => {
  const state = { goals: [{ id: 'g1', title: 'Earn a fictional diploma', isPriority: true, pathType: null as string | null, pathAnswers: {} as Record<string, string> }], trashedGoals: [], documents: [], trashedDocuments: [], requirements: [], plans: [], progress: [] };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/goals/g1/path') {
      const body = route.request().postDataJSON() as { action: string; path?: string; key?: string; text?: string };
      if (body.action === 'choose') state.goals[0].pathType = body.path!;
      else state.goals[0].pathAnswers[body.key!] = body.text!;
      return route.fulfill({ json: { id: 'g1', pathType: state.goals[0].pathType, pathAnswers: state.goals[0].pathAnswers } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByLabel('This goal is about').selectOption('education');
  await expect(page.getByRole('heading', { name: 'What schooling or training have you completed or started?' })).toBeVisible();
  await page.locator('.goal-path-form').screenshot({ path: testInfo.outputPath('education-goal-form.png') });
  await page.getByRole('button', { name: 'Choose from a list' }).click();
  await page.getByRole('button', { name: 'Some high school' }).click();
  await page.getByRole('button', { name: 'Tell it in my own words' }).click();
  await page.getByLabel('Your answer, in your own words').fill('Some fictional high school classes');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('heading', { name: 'What would you like to learn or complete next?' })).toBeVisible();
  await page.getByRole('button', { name: 'Review all answers' }).click();
  await expect(page.locator('.goal-path-review')).toContainText('Some fictional high school classes');
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Earn a fictional diploma' })).toBeVisible();
  await expect(page.locator('.profile-goal')).toContainText('Some fictional high school classes');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('participant-profile.png'), fullPage: true });
});

test('goal path remains usable when a follow-up state reload is unavailable', async ({ page }) => {
  const state = { goals: [{ id: 'g1', title: 'Prepare for a fictional interview', pathType: null as string | null, pathAnswers: {} as Record<string, string> }], trashedGoals: [], documents: [], trashedDocuments: [], requirements: [], plans: [], progress: [] };
  let stateReads = 0;
  let stateUnavailable = false;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') {
      stateReads += 1;
      if (stateUnavailable) return route.abort();
      return route.fulfill({ json: state });
    }
    if (path === '/api/goals/g1/path') {
      const body = route.request().postDataJSON() as { action: string; path?: string; key?: string; text?: string };
      if (body.action === 'choose') state.goals[0].pathType = body.path!;
      else state.goals[0].pathAnswers[body.key!] = body.text!;
      return route.fulfill({ json: { id: 'g1', pathType: state.goals[0].pathType, pathAnswers: state.goals[0].pathAnswers } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await expect(page.getByRole('heading', { name: 'Shape your path: Prepare for a fictional interview' })).toBeVisible();
  stateUnavailable = true;
  const initialReads = stateReads;
  await page.getByLabel('This goal is about').selectOption('work');
  await expect(page.getByRole('heading', { name: 'What kind of work would you like to do next?' })).toBeVisible();
  await page.getByLabel('Your answer, in your own words').fill('Practice interviews');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('heading', { name: 'What experience would you like us to know about?' })).toBeVisible();
  expect(stateReads).toBe(initialReads);
});

test('supervision path starts with system and source status, and a failed save keeps the answer', async ({ page }) => {
  const state = { goals: [{ id: 'g1', title: 'Work toward completing supervision', isPriority: true, pathType: 'supervision', pathAnswers: {} }], trashedGoals: [], documents: [{ id: 'd1', filename: 'fictional-conditions.eml' }], trashedDocuments: [], requirements: [{ id: 'r1', sourceDocumentId: 'd1', statement: 'Attend fictional monthly check-in.', status: 'PARTICIPANT_CONFIRMED', goalIds: ['g1'] }], plans: [], progress: [] };
  let attempts = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/goals/g1/path') {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'Answer could not be saved.' } });
      return route.fulfill({ json: { id: 'g1', pathType: 'supervision', pathAnswers: { next: 'Understand my conditions' } } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  const form = page.locator('.goal-path-form');
  await expect(form).toContainText('Probation · System: Adult system');
  await expect(form).toContainText('fictional-conditions.eml');
  await expect(form).toContainText('Attend fictional monthly check-in.');
  await form.getByLabel('Your answer, in your own words').fill('Understand my conditions');
  await form.getByRole('button', { name: 'Save and continue' }).click();
  await expect(form.getByRole('alert')).toContainText('Answer could not be saved.');
  await expect(form.getByLabel('Your answer, in your own words')).toHaveValue('Understand my conditions');
  expect(attempts).toBe(1);
});

test('signed-out and cross-origin goal-path writes are rejected', async ({ request }) => {
  const id = '00000000-0000-4000-8000-000000000001';
  const signedOut = await request.post(`/api/goals/${id}/path`, { data: { action: 'choose', path: 'education' } });
  expect(signedOut.status()).toBe(401);
  const crossOrigin = await request.post(`/api/goals/${id}/path`, { headers: { origin: 'https://unrelated.example' }, data: { action: 'choose', path: 'education' } });
  expect(crossOrigin.status()).toBe(403);
});

test('work, mental health, and substance healing use distinct opening questions', async ({ page }) => {
  const state = { goals: [
    { id: 'g1', title: 'Find fictional work', pathType: 'work' },
    { id: 'g2', title: 'My well-being', pathType: 'mental_health' },
    { id: 'g3', title: 'My recovery', pathType: 'substance_healing' },
  ], trashedGoals: [], documents: [], trashedDocuments: [], requirements: [], plans: [], progress: [] };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: state });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await expect(page.locator('.goal-path-question h3')).toHaveText('What kind of work would you like to do next?');
  await page.getByLabel('Goal for this plan').selectOption('g2');
  await expect(page.locator('.goal-path-question h3')).toHaveText('Is there a mental health appointment or requirement you need to address soon?');
  await page.getByLabel('Goal for this plan').selectOption('g3');
  await expect(page.locator('.goal-path-question h3')).toHaveText('Is there a substance-use-related appointment or condition you need to address soon?');
  await expect(page.locator('.goal-path-question')).toContainText('A reported condition is unconfirmed');
});

test('normal goal workspace links to the separate profile instead of repeating its history', async ({ page }) => {
  const state = { goals: [{ id: 'g1', title: 'Find fictional work', pathType: 'work' }], trashedGoals: [], documents: [], trashedDocuments: [], requirements: [], plans: [], progress: [{ id: 'p1', wording: 'Practiced fictional interview', value: 1, unit: 'hour', activityDate: '2026-11-27', goalIds: ['g1'] }] };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: state });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/workspace');
  await expect(page.getByRole('link', { name: 'Open my profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your overall development record' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Download your selected record' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open my profile' }).click();
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Progress history' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Progress history' })).toContainText('Practiced fictional interview');
});
