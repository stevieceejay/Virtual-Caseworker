import { expect, test } from '@playwright/test';

const questions = [
  { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
  { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
  { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
];

test('M1 resumes at the next unanswered intake question after leaving', async ({ page }, testInfo) => {
  const intake = { answers: structuredClone(questions), confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: { goals: [], documents: [], requirements: [], plans: [] } });
    if (path !== '/api/intake') throw new Error(`Unexpected request: ${path}`);
    if (route.request().method() === 'GET') return route.fulfill({ json: intake });
    const body = route.request().postDataJSON() as { action: string; questionKey: string; text: string };
    if (body.action !== 'answer') throw new Error(`Unexpected intake action: ${body.action}`);
    intake.answers.find((answer) => answer.key === body.questionKey)!.text = body.text;
    intake.nextQuestionKey = intake.answers.find((answer) => !answer.text)?.key ?? '';
    return route.fulfill({ json: intake });
  });

  await page.goto('/test-harness/journey');
  await page.getByLabel('Your answer').fill('I can practice with a fictional friend.');
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByLabel('Question')).toHaveValue('barrier');
  await page.getByLabel('Your answer').fill('The fictional bus route is unfamiliar.');
  await page.getByRole('button', { name: 'Save answer' }).click();
  await expect(page.getByLabel('Question')).toHaveValue('support');

  await page.reload();
  await expect(page.getByLabel('Question')).toHaveValue('support');
  await page.getByLabel('Question').selectOption('strength');
  await expect(page.getByLabel('Your answer')).toHaveValue('I can practice with a fictional friend.');
  await page.getByLabel('Question').selectOption('barrier');
  await expect(page.getByLabel('Your answer')).toHaveValue('The fictional bus route is unfamiliar.');
  expect(intake.answers.filter((answer) => answer.text)).toHaveLength(2);
  await page.getByLabel('Question').selectOption('support');
  await page.screenshot({ path: testInfo.outputPath('resumed-intake.png'), fullPage: true });
});

test('M3 keeps an unclear source visible without offering a requirement-backed draft', async ({ page }, testInfo) => {
  const unclear = 'Please attend [number illegible] sessions by December [day illegible], 2026.';
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: { answers: structuredClone(questions), confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false } });
    if (path === '/api/state') return route.fulfill({ json: {
      goals: [{ id: 'fictional-goal', title: 'Prepare for a fictional interview' }],
      documents: [{ id: 'fictional-source', filename: 'unclear-fictional.eml' }],
      requirements: [{ id: 'fictional-reading', sourceDocumentId: 'fictional-source', statement: unclear, status: 'NEEDS_CLARIFICATION' }],
      plans: [],
    } });
    throw new Error(`Unexpected request: ${path}`);
  });

  await page.goto('/test-harness/journey');
  await expect(page.getByText(unclear)).toBeVisible();
  await expect(page.getByText('Please upload a clearer source or seek clarification.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm this passage' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create draft' })).toBeDisabled();
  await expect(page.getByRole('heading', { name: /Approved plan/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(unclear)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create draft' })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('unclear-requirement.png'), fullPage: true });
});
