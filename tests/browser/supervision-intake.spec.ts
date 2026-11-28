import { expect, test } from '@playwright/test';

function fictionalIntake() {
  return { answers: [
    { key: 'supervision_type', prompt: 'Are you currently on parole, probation, or another type of supervision?', text: '', skipCount: 0, confirmed: false },
    { key: 'supervision_system', prompt: 'Which system?', text: '', skipCount: 0, confirmed: false },
    { key: 'supervision_document', prompt: 'Do you have a copy?', text: '', skipCount: 0, confirmed: false },
    { key: 'strength', prompt: 'Strength?', text: '', skipCount: 0, confirmed: false },
    { key: 'barrier', prompt: 'Barrier?', text: '', skipCount: 0, confirmed: false },
    { key: 'support', prompt: 'Support?', text: '', skipCount: 0, confirmed: false },
  ], confirmed: false, nextQuestionKey: 'supervision_type' };
}

test('signed-out visitors cannot download an original uploaded document', async ({ request }) => {
  const response = await request.get('/api/documents/fictional-id/file');
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: 'Please sign in to continue.' });
});

test('guided intake welcomes, lets a person without supervision choose goals, and reviews one page', async ({ page }, testInfo) => {
  const intake = fictionalIntake();
  const records = { goals: [] as { id: string; title: string }[], documents: [], requirements: [], plans: [], progress: [] };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: records });
    if (path === '/api/intake') {
      if (route.request().method() === 'GET') return route.fulfill({ json: intake });
      const body = route.request().postDataJSON() as { action: string; questionKey: string; text: string };
      if (body.action === 'answer') intake.answers.find((item) => item.key === body.questionKey)!.text = body.text;
      if (body.action === 'confirm') intake.confirmed = true;
      return route.fulfill({ json: intake });
    }
    if (path === '/api/goals') {
      const body = route.request().postDataJSON() as { title: string };
      const goal = { id: `fictional-${records.goals.length + 1}`, title: body.title };
      records.goals.push(goal);
      return route.fulfill({ status: 201, json: goal });
    }
    throw new Error(`Unexpected request ${path}`);
  });
  await page.goto('/test-harness/journey');
  await expect(page.getByRole('heading', { name: 'Welcome. Let’s build your path forward.' })).toBeVisible();
  await expect(page.getByText('For people returning to their communities after incarceration')).toBeVisible();
  await page.getByRole('button', { name: 'Begin my intake' }).click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What would you like to work toward?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Work toward completing supervision' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Education', exact: true }).click();
  await page.getByRole('button', { name: 'Save goals and continue' }).click();
  await page.getByRole('button', { name: 'Reminders' }).click();
  await page.getByLabel('What is this support for? (optional)').selectOption('Goal: Education');
  await page.getByLabel('In your own words').fill('Help me remember a fictional class date.');
  await page.getByRole('button', { name: 'Save support and continue' }).click();
  await expect(page.getByRole('heading', { name: 'Review your starting point' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your situation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your documents' })).toBeVisible();
  await expect(page.getByText('Conditions not yet documented.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your goals' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Support you requested' })).toBeVisible();
  await expect(page.getByText('For: Goal: Education', { exact: false })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('starting-profile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Confirm my starting profile' }).click();
  await expect(page.getByRole('heading', { name: 'What do you want to accomplish?' })).toBeVisible();
  expect(records.goals.map((goal) => goal.title)).toEqual(['Education']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('guided intake keeps a fictional supervision source linked to participant-reviewed wording', async ({ page }, testInfo) => {
  const intake = fictionalIntake();
  const statement = 'Attend a fictional check-in every Friday at 10 AM.';
  const records = { goals: [] as { id: string; title: string }[], documents: [] as { id: string; filename: string }[], requirements: [] as { id: string; sourceDocumentId: string; statement: string; status: string }[], plans: [], progress: [] };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: records });
    if (path === '/api/intake') {
      if (route.request().method() === 'GET') return route.fulfill({ json: intake });
      const body = route.request().postDataJSON() as { action: string; questionKey: string; text: string };
      if (body.action === 'answer') intake.answers.find((item) => item.key === body.questionKey)!.text = body.text;
      return route.fulfill({ json: intake });
    }
    if (path === '/api/documents' && route.request().method() === 'POST') {
      const document = { id: 'fictional-source', filename: 'fictional-conditions.eml' };
      records.documents.push(document);
      return route.fulfill({ status: 201, json: document });
    }
    if (path === '/api/documents/fictional-source/text') return route.fulfill({ json: { text: `Fictional term: 12 months.\n${statement}`, needsClarification: false } });
    if (path === '/api/goals' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { title: string };
      const goal = { id: 'fictional-supervision-goal', title: body.title };
      records.goals.push(goal);
      return route.fulfill({ status: 201, json: goal });
    }
    if (path === '/api/requirements' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { passage: string; sourceId: string };
      const requirement = { id: 'fictional-passage', sourceDocumentId: body.sourceId, statement: body.passage, status: 'AWAITING_PARTICIPANT_REVIEW' };
      records.requirements.push(requirement);
      return route.fulfill({ status: 201, json: requirement });
    }
    if (path === '/api/requirements/fictional-passage/confirm') {
      records.requirements[0].status = 'PARTICIPANT_CONFIRMED';
      return route.fulfill({ json: records.requirements[0] });
    }
    throw new Error(`Unexpected request ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByRole('button', { name: 'Begin my intake' }).click();
  await page.getByRole('button', { name: 'Probation' }).click();
  await page.getByRole('button', { name: 'Adult system' }).click();
  await page.getByRole('button', { name: 'Upload a copy' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'fictional-conditions.eml', mimeType: 'message/rfc822', buffer: Buffer.from(`Subject: Fictional conditions\n\nFictional term: 12 months.\n${statement}`) });
  await page.getByRole('button', { name: 'Upload and review' }).click();
  await expect(page.getByRole('heading', { name: 'Let’s review what your document says.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the original file to compare wording' })).toHaveAttribute('href', '/api/documents/fictional-source/file');
  await expect(page.getByText('Fictional term: 12 months.', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('source-review.png'), fullPage: true });
  await page.getByLabel('Passage to review').fill(statement);
  await page.getByRole('button', { name: 'Save passage for review' }).click();
  await page.getByRole('button', { name: 'This matches the document' }).click();
  await expect(page.getByText('participant confirmed')).toBeVisible();
  await page.getByRole('button', { name: 'Continue to goals' }).click();
  await expect(page.getByRole('button', { name: 'Work toward completing supervision' })).toBeVisible();
  await page.getByRole('button', { name: 'Work toward completing supervision' }).click();
  await page.getByRole('button', { name: 'Save goals and continue' }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'Review your starting point' })).toBeVisible();
  await expect(page.getByText('Possible timeline wording in fictional-conditions.eml: Fictional term: 12 months.', { exact: false })).toBeVisible();
  await expect(page.getByText('Attend a fictional check-in every Friday at 10 AM. · participant confirmed')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('supervised-review.png'), fullPage: true });
  expect(records.requirements[0].sourceDocumentId).toBe('fictional-source');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
