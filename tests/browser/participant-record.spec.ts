import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const intake = { answers: [
  { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
  { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
  { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
], confirmed: false, nextQuestionKey: 'strength', skipReasonCollectionAvailable: false };

const records = {
  goals: [{ id: 'g1', title: 'Find work', isPriority: true }],
  trashedGoals: [{ id: 'g2', title: 'Private goal in Trash', purgeAfter: '2099-01-01', restorable: true, linkedProgressCount: 0 }],
  documents: [{ id: 'd1', filename: 'fictional-invitation.eml' }],
  trashedDocuments: [{ id: 'd2', filename: 'private-trash.eml', purgeAfter: '2099-01-01', restorable: true }],
  requirements: [{ id: 'r1', sourceDocumentId: 'd1', statement: 'Interview invitation only.', status: 'PARTICIPANT_CONFIRMED', claimKind: 'INVITATION', goalIds: ['g1'] }],
  plans: [],
  progress: [{ id: 'p1', wording: 'Practiced an interview', value: 2, unit: 'hours', activityDate: '2026-11-20', evidenceStatus: 'SELF_REPORTED', goalIds: ['g1'] }],
};

test('participant previews and downloads only selected active records with truthful labels', async ({ page }, testInfo) => {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') return route.fulfill({ json: records });
    if (path === '/api/documents/d1/text') return route.fulfill({ json: { text: 'Original fictional email text.' } });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  const card = page.getByRole('region', { name: 'Download your selected record' });
  await card.getByRole('group', { name: 'Goals' }).getByLabel('Find work').check();
  await card.getByRole('group', { name: 'Self-reported progress' }).getByLabel(/Practiced an interview/).check();
  await card.getByRole('group', { name: 'Uploaded documents' }).getByLabel('fictional-invitation.eml').check();
  await card.getByRole('button', { name: 'Preview selected record' }).click();
  const preview = card.getByLabel('Your selected record preview');
  await expect(preview).toContainText('Original fictional email text.');
  await expect(preview).toContainText('Self-reported by participant; completion not verified');
  await expect(preview).not.toContainText('Private goal in Trash');
  await expect(preview).not.toContainText('private-trash.eml');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await card.screenshot({ path: testInfo.outputPath('participant-record-preview.png') });
  const approvedPreview = await preview.inputValue();
  const downloadPromise = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Download this record' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^virtual-caseworker-record-\d{4}-\d{2}-\d{2}\.txt$/);
  const downloaded = await readFile(await download.path(), 'utf8');
  expect(downloaded).toBe(approvedPreview);
});

test('a document removed after preview cannot be downloaded from the old selection', async ({ page }) => {
  let stateReads = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/intake') return route.fulfill({ json: intake });
    if (path === '/api/state') {
      stateReads++;
      return route.fulfill({ json: stateReads < 3 ? records : { ...records, documents: [] } });
    }
    if (path === '/api/documents/d1/text') return route.fulfill({ json: { text: 'Original fictional email text.' } });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto('/test-harness/journey');
  const card = page.getByRole('region', { name: 'Download your selected record' });
  await card.getByRole('group', { name: 'Uploaded documents' }).getByLabel('fictional-invitation.eml').check();
  await card.getByRole('button', { name: 'Preview selected record' }).click();
  await expect(card.getByLabel('Your selected record preview')).toContainText('Original fictional email text.');
  await card.getByRole('button', { name: 'Download this record' }).click();
  await expect(page.locator('.journey > p[role="alert"]')).toContainText('Your selected records changed');
  await expect(card.getByLabel('Your selected record preview')).toHaveCount(0);
});
