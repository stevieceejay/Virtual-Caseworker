import { expect, test } from '@playwright/test';

test('signed-out visitor cannot flag a document', async ({ request }) => {
  const response = await request.post('/api/documents/fictional-id/clarification', { data: { note: 'Fictional reading issue' } });
  expect(response.status()).toBe(401);
});

test('participant can flag an incorrect reading before saving a passage, retry a failed save, and reopen it', async ({ page }, testInfo) => {
  const intake = { answers: [
    { key: 'supervision_type', text: '', skipCount: 0, confirmed: false },
    { key: 'supervision_system', text: '', skipCount: 0, confirmed: false },
    { key: 'supervision_document', text: '', skipCount: 0, confirmed: false },
    { key: 'strength', text: '', skipCount: 0, confirmed: false },
    { key: 'barrier', text: '', skipCount: 0, confirmed: false },
    { key: 'support', text: '', skipCount: 0, confirmed: false },
  ], confirmed: false, nextQuestionKey: 'strength' };
  const document = { id: 'fictional-source', filename: 'fictional-conditions.eml', clarificationRequestedAt: null as string | null, clarificationNote: null as string | null };
  const records = { goals: [], documents: [] as typeof document[], requirements: [], plans: [], progress: [] };
  let attempts = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/state') return route.fulfill({ json: records });
    if (path === '/api/intake') {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { questionKey: string; text: string };
        intake.answers.find((item) => item.key === body.questionKey)!.text = body.text;
      }
      return route.fulfill({ json: intake });
    }
    if (path === '/api/documents') {
      records.documents.push(document);
      return route.fulfill({ status: 201, json: document });
    }
    if (path === '/api/documents/fictional-source/text') {
      return route.fulfill({ json: { text: 'Attend a fictional check-in every Friday.', needsClarification: Boolean(document.clarificationRequestedAt) } });
    }
    if (path === '/api/documents/fictional-source/clarification') {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'The fictional save did not complete.' } });
      const body = route.request().postDataJSON() as { note: string };
      document.clarificationRequestedAt = '2026-11-23T12:00:00.000Z';
      document.clarificationNote = body.note;
      return route.fulfill({ json: document });
    }
    throw new Error(`Unexpected fictional request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  await page.getByRole('button', { name: 'Begin my intake' }).click();
  await page.getByRole('button', { name: 'Probation' }).click();
  await page.getByRole('button', { name: 'Adult system' }).click();
  await page.getByRole('button', { name: 'Upload a copy' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'fictional-conditions.eml', mimeType: 'message/rfc822', buffer: Buffer.from('Subject: Fictional notice\n\nAttend a fictional check-in every Friday.') });
  await page.getByRole('button', { name: 'Upload and review' }).click();
  await expect(page.getByRole('heading', { name: 'Let’s review what your document says.' })).toBeVisible();
  await page.getByRole('button', { name: 'Something was read incorrectly' }).click();
  const note = page.getByLabel('What looks wrong? (optional)');
  await note.fill('The photo cut off the last line.');
  await page.getByRole('button', { name: 'Mark this file as needing clarification' }).click();
  await expect(page.locator('.guided-intake .error[role="alert"]')).toContainText('fictional save did not complete');
  await expect(note).toHaveValue('The photo cut off the last line.');
  expect(document.clarificationRequestedAt).toBeNull();
  await page.getByRole('button', { name: 'Mark this file as needing clarification' }).click();
  await expect(page.getByText('You reported that this file was read incorrectly.', { exact: false })).toBeVisible();
  await expect(page.getByText('Your note: The photo cut off the last line.', { exact: false })).toBeVisible();
  await page.getByLabel('Passage to review').fill('Attend a fictional check-in every Friday.');
  await expect(page.getByRole('button', { name: 'Save passage for review' })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('flagged-source.png'), fullPage: true });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Add your supervision document' })).toBeVisible();
  await page.getByRole('button', { name: 'fictional-conditions.eml' }).click();
  await expect(page.getByText('You reported that this file was read incorrectly.', { exact: false })).toBeVisible();
  expect(attempts).toBe(2);
  expect(await page.evaluate(() => window.document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
