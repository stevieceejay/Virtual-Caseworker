import { expect, test } from '@playwright/test';

test('a signed-out visitor cannot save a source directory check', async ({ page }) => {
  const response = await page.request.post('/api/review/documents/fictional-id/directory-check', {
    data: { directoryId: 'la-probation', claimedIssuer: 'Fictional office', result: 'MATCH', note: 'Office name appears in directory.' },
  });
  expect(response.status()).toBe(401);
});

test('fictional reviewer records limited directory result and retries a failed save', async ({ page }, testInfo) => {
  let attempts = 0;
  await page.route('**/api/review/documents**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/review/documents') return route.fulfill({ json: { documents: [{
      id: 'fictional-source', filename: 'fictional-source.eml', readingRouteReason: 'No example matches.', clarificationNote: null,
    }] } });
    if (path === '/api/review/documents/fictional-source') return route.fulfill({ json: {
      id: 'fictional-source', filename: 'fictional-source.eml', readingRouteReason: 'No example matches.',
      extractedText: 'Fictional conditions appear here.', needsClarification: false,
    } });
    if (path === '/api/review/documents/fictional-source/directory-check') {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, json: { error: 'Directory check could not be saved.' } });
      const body = route.request().postDataJSON() as Record<string, string>;
      expect(body).toMatchObject({ directoryId: 'la-probation', claimedIssuer: 'Fictional probation office',
        result: 'MATCH', note: 'The office appears, but the individual condition is not confirmed.' });
      return route.fulfill({ json: { directoryCheckResult: 'MATCH', directoryCheckedAt: '2026-11-23T12:00:00.000Z' } });
    }
    throw new Error(`Unexpected fictional request: ${path}`);
  });
  await page.goto('/review');
  await page.getByRole('button', { name: 'fictional-source.eml' }).click();
  await page.getByLabel('Source claimed on this document').fill('Fictional probation office');
  await page.getByLabel('Official directory checked').selectOption('la-probation');
  await expect(page.getByRole('link', { name: 'Open the live official directory' })).toHaveAttribute('href', 'https://probation.lacounty.gov/');
  await page.getByLabel('What the public directory showed').selectOption('MATCH');
  await page.getByLabel('What you compared, and what remains unknown').fill('The office appears, but the individual condition is not confirmed.');
  await page.getByRole('button', { name: 'Save directory check' }).click();
  await expect(page.getByRole('status')).toContainText('could not be saved');
  await expect(page.getByLabel('Source claimed on this document')).toHaveValue('Fictional probation office');
  await page.getByRole('button', { name: 'Save directory check' }).click();
  await expect(page.getByRole('status')).toContainText('does not confirm the document issuer');
  await expect(page.getByText('Issuer unconfirmed.')).toBeVisible();
  expect(attempts).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('directory-worksheet.png'), fullPage: true });
});
