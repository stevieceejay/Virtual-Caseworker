import { expect, test } from '@playwright/test';

test('a signed-out visitor cannot open the reviewer queue', async ({ page }) => {
  const response = await page.request.get('/api/review/documents');
  expect(response.status()).toBe(401);
});

test('fictional reviewer compares source, retries failed save, and records a reading decision', async ({ page }, testInfo) => {
  let pending = true;
  let attempts = 0;
  const original = 'Attend a fictional check-in on Friday.';
  await page.route('**/api/review/documents**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/review/documents') return route.fulfill({ json: { documents: pending ? [{
      id: 'fictional-reading', filename: 'fictional-reading.eml', readingRouteReason: 'No reviewed example clearly matches.', clarificationNote: null,
    }] : [] } });
    if (path === '/api/review/documents/fictional-reading/file') return route.fulfill({
      body: original, headers: { 'content-type': 'message/rfc822' },
    });
    if (path === '/api/review/documents/fictional-reading' && route.request().method() === 'GET') {
      return route.fulfill({ json: { id: 'fictional-reading', filename: 'fictional-reading.eml',
        readingRouteReason: 'No reviewed example clearly matches.', clarificationNote: null,
        extractedText: original, needsClarification: false } });
    }
    if (path === '/api/review/documents/fictional-reading' && route.request().method() === 'POST') {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'The reading could not be saved.' } });
      const body = route.request().postDataJSON() as { decision: string; text: string; reason: string };
      expect(body).toEqual({ decision: 'CONFIRM_READING', text: original, reason: 'Matches the original fictional email.' });
      pending = false;
      return route.fulfill({ json: { id: 'fictional-reading', readingReviewStatus: 'HUMAN_REVIEWED' } });
    }
    throw new Error(`Unexpected fictional request: ${path}`);
  });
  await page.goto('/review');
  await page.getByRole('button', { name: 'fictional-reading.eml' }).click();
  await expect(page.getByRole('link', { name: 'Open the unchanged original file' })).toHaveAttribute('href', '/api/review/documents/fictional-reading/file');
  await page.getByLabel('Reason for this decision').fill('Matches the original fictional email.');
  await page.getByRole('button', { name: 'Confirm reading for participant review' }).click();
  await expect(page.getByRole('status')).toContainText('could not be saved');
  await expect(page.getByLabel('Reason for this decision')).toHaveValue('Matches the original fictional email.');
  await page.getByRole('button', { name: 'Confirm reading for participant review' }).click();
  await expect(page.getByRole('status')).toContainText('participant must review');
  await expect(page.getByRole('button', { name: 'fictional-reading.eml' })).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('review-desk.png'), fullPage: true });
});
