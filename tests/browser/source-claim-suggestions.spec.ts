import { expect, test } from '@playwright/test';

test('fictional reviewer chooses source hints while unknown details remain blank', async ({ page }, testInfo) => {
  await page.route('**/api/review/documents**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/review/documents') return route.fulfill({ json: { documents: [{
      id: 'fictional-hints', filename: 'fictional-hints.eml', readingRouteReason: 'No reviewed example matches.',
    }] } });
    if (path === '/api/review/documents/fictional-hints') return route.fulfill({ json: {
      id: 'fictional-hints', filename: 'fictional-hints.eml', readingRouteReason: 'No reviewed example matches.',
      extractedText: 'Court: Sample County Court\nJudge: Example Judge\nIssue date: 2026-11-23',
      needsClarification: false, sourceClaimSuggestions: [
        { field: 'claimedIssuer', value: 'Sample County Court', passage: 'Court: Sample County Court' },
        { field: 'claimedOfficial', value: 'Example Judge', passage: 'Judge: Example Judge' },
        { field: 'documentDate', value: '2026-11-23', passage: 'Issue date: 2026-11-23' },
      ],
    } });
    throw new Error(`Unexpected fictional request: ${path}`);
  });
  await page.goto('/review');
  await page.getByRole('button', { name: 'fictional-hints.eml' }).click();
  await expect(page.locator('.source-suggestions').getByText('Court: Sample County Court')).toBeVisible();
  await expect(page.getByLabel('Source claimed on this document')).toBeEmpty();
  await expect(page.getByLabel('Named official, if shown')).toBeEmpty();
  await page.getByRole('button', { name: 'Use issuer suggestion' }).click();
  await page.getByRole('button', { name: 'Use official suggestion' }).click();
  await page.getByRole('button', { name: 'Use date suggestion' }).click();
  await expect(page.getByLabel('Source claimed on this document')).toHaveValue('Sample County Court');
  await expect(page.getByLabel('Named official, if shown')).toHaveValue('Example Judge');
  await expect(page.getByLabel('Date on document, if readable')).toHaveValue('2026-11-23');
  await page.getByLabel('Named official, if shown').fill('');
  await expect(page.getByLabel('Named official, if shown')).toBeEmpty();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('source-claim-hints.png'), fullPage: true });
});
