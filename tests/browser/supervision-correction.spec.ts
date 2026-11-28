import { expect, test } from '@playwright/test';

type Requirement = { id: string; sourceDocumentId: string; statement: string; status: string };

function intakeFixture() {
  return { answers: [
    { key: 'supervision_type', text: '', skipCount: 0, confirmed: false },
    { key: 'supervision_system', text: '', skipCount: 0, confirmed: false },
    { key: 'supervision_document', text: '', skipCount: 0, confirmed: false },
    { key: 'strength', text: '', skipCount: 0, confirmed: false },
    { key: 'barrier', text: '', skipCount: 0, confirmed: false },
    { key: 'support', text: '', skipCount: 0, confirmed: false },
  ], confirmed: false, nextQuestionKey: 'strength' };
}

async function reachSource(page: import('@playwright/test').Page, sourceText: string, unclear: boolean) {
  const intake = intakeFixture();
  const records = {
    goals: [] as { id: string; title: string }[],
    documents: [] as { id: string; filename: string }[],
    requirements: [] as Requirement[], plans: [], progress: [],
  };
  let correctionAttempts = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: records });
    if (path === '/api/intake') {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { action: string; questionKey: string; text: string };
        if (body.action === 'answer') intake.answers.find((item) => item.key === body.questionKey)!.text = body.text;
      }
      return route.fulfill({ json: intake });
    }
    if (path === '/api/documents' && route.request().method() === 'POST') {
      const document = { id: 'fictional-source', filename: 'fictional-conditions.eml' };
      records.documents.push(document);
      return route.fulfill({ status: 201, json: document });
    }
    if (path === '/api/documents/fictional-source/text') return route.fulfill({ json: { text: sourceText, needsClarification: unclear } });
    if (path === '/api/requirements' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { passage: string };
      const requirement = { id: 'fictional-first', sourceDocumentId: 'fictional-source', statement: body.passage, status: unclear ? 'NEEDS_CLARIFICATION' : 'AWAITING_PARTICIPANT_REVIEW' };
      records.requirements.push(requirement);
      return route.fulfill({ status: 201, json: requirement });
    }
    if (path === '/api/requirements/fictional-first/correct') {
      correctionAttempts++;
      const body = route.request().postDataJSON() as { passage: string | null };
      if (body.passage && !sourceText.includes(body.passage)) return route.fulfill({ status: 422, json: { error: 'The replacement wording must appear in the uploaded document.' } });
      records.requirements[0].status = 'CORRECTED';
      const replacement = body.passage ? { id: 'fictional-replacement', sourceDocumentId: 'fictional-source', statement: body.passage, status: unclear ? 'NEEDS_CLARIFICATION' : 'AWAITING_PARTICIPANT_REVIEW' } : null;
      if (replacement) records.requirements.push(replacement);
      return route.fulfill({ json: { correctedId: 'fictional-first', replacement } });
    }
    throw new Error(`Unexpected fictional request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByRole('button', { name: 'Begin my intake' }).click();
  await page.getByRole('button', { name: 'Probation' }).click();
  await page.getByRole('button', { name: 'Adult system' }).click();
  await page.getByRole('button', { name: 'Upload a copy' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'fictional-conditions.eml', mimeType: 'message/rfc822', buffer: Buffer.from(`Subject: Fictional notice\n\n${sourceText}`) });
  await page.getByRole('button', { name: 'Upload and review' }).click();
  await expect(page.getByRole('heading', { name: 'Let’s review what your document says.' })).toBeVisible();
  return { records, correctionAttempts: () => correctionAttempts };
}

test('incorrect extracted passage keeps the original, rejects invented wording, and needs review again', async ({ page }, testInfo) => {
  const first = 'Attend a fictional check-in every Friday at ten.';
  const replacement = 'Bring a fictional attendance form to each check-in.';
  const { records, correctionAttempts } = await reachSource(page, `${first}\n${replacement}`, false);
  await page.getByLabel('Passage to review').fill(first);
  await page.getByRole('button', { name: 'Save passage for review' }).click();
  await page.getByRole('button', { name: 'Correct or remove this passage' }).click();
  const field = page.getByLabel('Replacement words from this same document');
  await field.fill('An invented condition that is absent from the document.');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await expect(page.locator('.guided-intake .error[role="alert"]')).toContainText('must appear in the uploaded document');
  await expect(field).toHaveValue('An invented condition that is absent from the document.');
  expect(records.requirements[0].status).toBe('AWAITING_PARTICIPANT_REVIEW');
  await page.screenshot({ path: testInfo.outputPath('rejected-correction.png'), fullPage: true });
  await field.fill(replacement);
  await page.getByRole('button', { name: 'Save correction' }).click();
  const corrected = page.locator('.guided-review-grid li').filter({ hasText: replacement });
  await expect(corrected).toBeVisible();
  await expect(corrected).toContainText('awaiting participant review');
  expect(records.requirements[0].status).toBe('CORRECTED');
  expect(correctionAttempts()).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('corrected-source.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('removing a mistaken extraction leaves the original file and no active condition', async ({ page }) => {
  const statement = 'Attend a fictional check-in every Friday at ten.';
  const { records } = await reachSource(page, statement, false);
  await page.getByLabel('Passage to review').fill(statement);
  await page.getByRole('button', { name: 'Save passage for review' }).click();
  await page.getByRole('button', { name: 'Correct or remove this passage' }).click();
  await page.getByRole('button', { name: 'Remove this extraction' }).click();
  await expect(page.getByText('No conditions selected yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the original file to compare wording' })).toHaveAttribute('href', '/api/documents/fictional-source/file');
  expect(records.requirements[0].status).toBe('CORRECTED');
  expect(records.documents).toHaveLength(1);
});

test('unclear source cannot be confirmed and offers separate clarification choices', async ({ page }, testInfo) => {
  const statement = 'Attend fictional sessions [unclear day].';
  const { records } = await reachSource(page, statement, true);
  await expect(page.getByText('Some words may be unclear.')).toBeVisible();
  await page.getByLabel('Passage to review').fill(statement);
  await page.getByRole('button', { name: 'Save passage for review' }).click();
  await expect(page.getByText('needs clarification')).toBeVisible();
  await expect(page.getByRole('button', { name: 'This matches the document' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Something was read incorrectly' }).click();
  await expect(page.getByText('Do not save a guessed condition', { exact: false })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('unclear-source.png'), fullPage: true });
  await page.getByRole('button', { name: 'I need a clearer copy' }).click();
  await expect(page.getByRole('heading', { name: 'Add your supervision document' })).toBeVisible();
  expect(records.requirements[0].status).toBe('NEEDS_CLARIFICATION');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
