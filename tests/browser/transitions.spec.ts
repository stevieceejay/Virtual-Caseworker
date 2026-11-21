import { expect, test } from '@playwright/test';

const intakeQuestions = [
  { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
  { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
  { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
];

test('intake keeps a failed answer, resumes it, and offers an optional explanation after three skips', async ({ page }) => {
  const intake = { answers: structuredClone(intakeQuestions), confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false };
  let saves = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: { goals: [], documents: [], trashedDocuments: [], requirements: [], plans: [] } });
    if (path !== '/api/intake') throw new Error(`Unexpected request: ${path}`);
    if (route.request().method() === 'GET') return route.fulfill({ json: intake });
    const body = route.request().postDataJSON() as { action: string; questionKey: string; text: string };
    const answer = intake.answers.find((row) => row.key === body.questionKey)!;
    if (body.action === 'answer') {
      saves++;
      if (saves === 1) return route.fulfill({ status: 503, json: { error: 'Answer was not saved.' } });
      answer.text = body.text; answer.confirmed = false;
      intake.nextQuestionKey = intake.answers.find((row) => !row.text)?.key || '';
    } else if (body.action === 'skip') answer.skipCount++;
    else if (body.action === 'confirm') { intake.confirmed = true; intake.answers.filter((row) => row.text).forEach((row) => { row.confirmed = true; }); }
    return route.fulfill({ json: intake });
  });
  await page.goto('/test-harness/journey');
  const answer = page.getByLabel('Your answer');
  await answer.fill('I can practice with a fictional friend');
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByRole('status')).toContainText('Answer was not saved.');
  await expect(answer).toHaveValue('I can practice with a fictional friend');
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByRole('status')).toContainText('Answer saved.');
  await page.getByLabel('Question').selectOption('barrier');
  for (let index = 0; index < 3; index++) await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByText('You have skipped this question three times.')).toBeVisible();
  await page.getByRole('button', { name: 'Review and confirm intake' }).click();
  await expect(page.getByText('Intake reviewed. If an edit changes a plan')).toBeVisible();
  await page.reload();
  await page.getByLabel('Question').selectOption('strength');
  await expect(page.getByLabel('Your answer')).toHaveValue('I can practice with a fictional friend');
  expect(saves).toBe(2);
});

test('document Trash, restore, and requirement review stay visible without reapproving the plan', async ({ page }) => {
  const state = {
    goals: [{ id: 'goal', title: 'Prepare for a fictional interview' }],
    documents: [{ id: 'document', filename: 'fictional.eml' }],
    trashedDocuments: [] as { id: string; filename: string; purgeAfter: string }[],
    requirements: [{ id: 'requirement', sourceDocumentId: 'document', statement: 'Attend fictional orientation on December 4.', status: 'PARTICIPANT_CONFIRMED' }],
    plans: [{ id: 'plan', version: 1, status: 'APPROVED', content: { steps: ['Attend fictional orientation on December 4.'] }, goalId: 'goal', sourceFilename: 'fictional.eml' }],
  };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: { answers: structuredClone(intakeQuestions), confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false } });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/documents/document/text') return route.fulfill({ json: { text: 'Attend fictional orientation on December 4.' } });
    if (path === '/api/documents/document/trash') {
      state.trashedDocuments.push({ id: 'document', filename: 'fictional.eml', purgeAfter: '2026-12-20T00:00:00Z' });
      state.documents = [];
      state.requirements[0].status = 'SOURCE_REMOVED';
      state.plans[0].status = 'NEEDS_REVIEW';
      return route.fulfill({ json: { id: 'document', state: 'TRASH' } });
    }
    if (path === '/api/documents/document/restore') {
      state.documents = [{ id: 'document', filename: 'fictional.eml' }];
      state.trashedDocuments = [];
      state.requirements[0].status = 'AWAITING_PARTICIPANT_REVIEW';
      return route.fulfill({ json: { id: 'document', state: 'ACTIVE' } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/test-harness/journey');
  await page.getByLabel('Review a saved document').selectOption('document');
  await page.getByRole('button', { name: 'Move document to Trash' }).click();
  await expect(page.getByRole('heading', { name: 'Document Trash' })).toBeVisible();
  await expect(page.getByText('Source removed—needs a new document.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan version 1 needs review' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Approved plan, version 1' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore document' }).click();
  await expect(page.getByRole('button', { name: 'Confirm this passage' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan version 1 needs review' })).toBeVisible();
});

test('expired document remains visible without a working Restore action while cleanup is pending', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: { answers: structuredClone(intakeQuestions), confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false } });
    if (path === '/api/state') return route.fulfill({ json: {
      goals: [], documents: [], trashedDocuments: [{ id: 'expired', filename: 'expired-fictional.eml', purgeAfter: '2026-11-01T00:00:00Z', restorable: false }],
      requirements: [], plans: [],
    } });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await expect(page.getByText('Restore period ended; awaiting removal')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore document' })).toBeDisabled();
});

test('a rejected extraction correction keeps wording for retry and a saved correction needs review', async ({ page }) => {
  const state = {
    goals: [{ id: 'goal', title: 'Fictional learning goal' }],
    documents: [{ id: 'document', filename: 'fictional.eml' }],
    trashedDocuments: [],
    requirements: [{ id: 'requirement', sourceDocumentId: 'document', statement: 'Attend fictional orientation.', status: 'PARTICIPANT_CONFIRMED' }],
    plans: [{ id: 'plan', version: 1, status: 'APPROVED', content: { steps: ['Attend fictional orientation.'] }, goalId: 'goal', sourceFilename: 'fictional.eml' }],
  };
  let corrections = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: { answers: structuredClone(intakeQuestions), confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false } });
    if (path === '/api/state') return route.fulfill({ json: state });
    if (path === '/api/requirements/requirement/correct') {
      corrections++;
      if (corrections === 1) return route.fulfill({ status: 422, json: { error: 'The replacement wording must appear in the uploaded document.' } });
      const body = route.request().postDataJSON() as { passage: string };
      state.requirements[0].status = 'CORRECTED';
      state.requirements.unshift({ id: 'replacement', sourceDocumentId: 'document', statement: body.passage, status: 'AWAITING_PARTICIPANT_REVIEW' });
      state.plans[0].status = 'NEEDS_REVIEW';
      return route.fulfill({ json: { correctedId: 'requirement', replacement: state.requirements[0] } });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByRole('button', { name: 'Correct or remove extraction' }).click();
  const correction = page.getByLabel('Replacement wording from the same source');
  await correction.fill('Please bring the fictional enrollment form.');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await expect(page.locator('.journey [role="alert"]')).toHaveText('The replacement wording must appear in the uploaded document.');
  await expect(correction).toHaveValue('Please bring the fictional enrollment form.');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await expect(page.getByText('Please bring the fictional enrollment form.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this passage' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plan version 1 needs review' })).toBeVisible();
  expect(corrections).toBe(2);
});
