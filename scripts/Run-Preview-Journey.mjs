import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { clerkSetup, setupClerkTestingToken } from '@clerk/testing/playwright';

const previewUrl = new URL(process.argv[2]);
if (previewUrl.protocol !== 'https:' || !/^virtual-caseworker-[a-z0-9]+-stevieceejay\.vercel\.app$/.test(previewUrl.hostname) || previewUrl.pathname !== '/') {
  throw new Error('Unexpected Preview target.');
}
const origin = previewUrl.origin;
const ptkFixture = process.argv[3] === '--ptk-fixture';
if (process.argv[3] && !ptkFixture) throw new Error('Unknown journey fixture.');
const tokenResult = spawnSync('vercel.cmd', ['project', 'token', '--json'], { encoding: 'utf8', shell: true, timeout: 30_000 });
if (tokenResult.status !== 0) throw new Error('Could not authenticate to the protected Preview.');
const token = JSON.parse(tokenResult.stdout).token;
if (!token) throw new Error('Preview authentication token was missing.');
process.env.CLERK_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!process.env.CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) throw new Error('Local Clerk development test keys are missing.');
await clerkSetup();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await context.route('**/*', (route) => {
  if (new URL(route.request().url()).origin !== origin) return route.continue();
  return route.continue({ headers: { ...route.request().headers(), 'x-vercel-trusted-oidc-idp-token': token } });
});
const page = await context.newPage();
await setupClerkTestingToken({ page });
let stage = 'open';
const responses = [];
const failedRequests = [];
const pageErrors = [];
page.on('response', (response) => {
  if (new URL(response.url()).origin === origin && new URL(response.url()).pathname.startsWith('/api/')) {
    responses.push({ path: new URL(response.url()).pathname, status: response.status() });
  }
});
page.on('requestfailed', (request) => {
  const url = new URL(request.url());
  if (url.origin === origin && url.pathname.startsWith('/api/')) {
    failedRequests.push({ path: url.pathname, method: request.method(), reason: request.failure()?.errorText ?? 'unknown' });
  }
});
page.on('pageerror', (error) => pageErrors.push(error.message));
const waitForText = (text) => page.getByText(text, { exact: false }).first().waitFor({ timeout: 30_000 });
try {
  await mkdir('verification-artifacts', { recursive: true });
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  stage = 'sign-up';
  await page.goto(`${origin}/sign-up`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="emailAddress"]').waitFor({ timeout: 30_000 });
  const email = `vcpreview${Date.now()}+clerk_test@example.com`;
  const password = `Vcp!${randomBytes(20).toString('base64url')}9a`;
  await page.locator('input[name="emailAddress"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.waitForTimeout(2500);
  const codeInput = page.getByRole('textbox', { name: 'Enter verification code' });
  if (await codeInput.count()) {
    stage = 'verify-email';
    await codeInput.pressSequentially('424242');
  }
  stage = 'guided-intake';
  await page.getByRole('heading', { name: 'Welcome. Let’s build your path forward.' }).waitFor({ timeout: 40_000 });
  const freshAccount = await page.evaluate(async () => {
    const response = await fetch('/api/state');
    const state = await response.json();
    return { status: response.status, goals: state.goals?.length, documents: state.documents?.length,
      requirements: state.requirements?.length, plans: state.plans?.length };
  });
  if (freshAccount.status !== 200 || [freshAccount.goals, freshAccount.documents, freshAccount.requirements, freshAccount.plans].some((count) => count !== 0)) {
    throw new Error('Fresh fictional account did not start with an empty workspace.');
  }
  await page.getByRole('button', { name: 'Begin my intake' }).click();
  await page.getByRole('button', { name: 'Parole', exact: true }).click();
  await page.getByRole('button', { name: 'Adult system' }).click();
  await page.getByRole('button', { name: 'I’ll add it later' }).click();
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  await page.getByRole('button', { name: 'Save goals and continue' }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.getByRole('heading', { name: 'Review your starting point' }).waitFor();
  await page.getByRole('button', { name: 'Confirm my starting profile' }).click();
  await page.getByRole('heading', { name: 'What do you want to accomplish?' }).waitFor({ timeout: 30_000 });
  stage = 'save-goal';
  await page.locator('#goal').fill('Complete a fictional career readiness program');
  await page.getByRole('button', { name: 'Save my goal' }).click();
  await waitForText('Goal saved');
  const ownerGoalId = await page.locator('#saved-goal').inputValue();
  stage = 'goal-path';
  await page.getByLabel('This goal is about').selectOption('work');
  await page.locator('.goal-path-question h3').getByText('What kind of work would you like to do next?').waitFor();
  await page.getByLabel('Your answer, in your own words').fill('Prepare for a fictional job interview');
  await page.locator('.goal-path-form').getByRole('button', { name: 'Save and continue' }).click();
  await page.locator('.goal-path-question h3').getByText('What experience would you like us to know about?').waitFor();
  stage = 'upload-document';
  const message = ptkFixture
    ? await readFile('fixtures/Day4_Clear_Program_Notice.eml')
    : Buffer.from('From: demo@example.org\r\nTo: participant@example.com\r\nSubject: Fictional career readiness appointment\r\nDate: Mon, 23 Nov 2026 10:00:00 -0800\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nFictional test document only. Please attend the career readiness orientation on December 3, 2026 at 10:00 AM. Bring your practice worksheet.\r\n');
  const fixtureName = ptkFixture ? 'Day4_Clear_Program_Notice.eml' : 'fictional-career-orientation.eml';
  await page.locator('#file').setInputFiles({ name: fixtureName, mimeType: 'message/rfc822', buffer: message });
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await waitForText('Private document saved');
  const ownerDocumentId = await page.locator('#saved-document').inputValue();
  await page.locator('#source-text').waitFor();
  stage = 'save-passage';
  await page.locator('#passage').fill(ptkFixture
    ? 'You are required to attend the Job Readiness orientation on December 4, 2026, at 10:00 a.m. at the Sample Community Learning Center, Room 2.'
    : 'Please attend the career readiness orientation on December 3, 2026 at 10:00 AM.');
  await page.getByRole('button', { name: 'Save passage for review' }).click();
  await waitForText('Passage saved for review');
  stage = 'confirm-passage';
  await page.getByRole('button', { name: 'Confirm this passage' }).click();
  await waitForText('Requirement confirmed by you');
  stage = 'draft-plan';
  await page.getByRole('button', { name: 'Create draft' }).click();
  await waitForText('Draft saved');
  stage = 'approve-plan';
  await page.getByRole('button', { name: 'Approve this plan' }).click();
  await waitForText('Plan approved and saved');
  stage = 'reload';
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /Approved plan, version/ }).waitFor({ timeout: 30_000 });
  await page.getByRole('heading', { name: 'Complete a fictional career readiness program', exact: true }).waitFor();
  await page.locator('#saved-document option', { hasText: fixtureName }).waitFor({ state: 'attached' });
  await page.screenshot({ path: 'verification-artifacts/preview-journey-approved.png', fullPage: true });
  stage = 'profile';
  await page.getByRole('link', { name: 'Open my profile' }).click();
  await page.getByRole('heading', { name: 'Your profile' }).waitFor();
  await page.getByRole('button', { name: /Work 1 saved goal/ }).click();
  await page.locator('.profile-goal-sections details').first().locator('summary').click();
  await page.getByText('Prepare for a fictional job interview').waitFor();
  await page.screenshot({ path: 'verification-artifacts/preview-profile.png', fullPage: true });
  stage = 'download-record';
  const recordRegion = page.getByRole('region', { name: 'Download your selected record' });
  await recordRegion.getByRole('group', { name: 'Goals', exact: true }).getByLabel('Complete a fictional career readiness program').check();
  await recordRegion.getByRole('group', { name: 'Uploaded documents', exact: true }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Preview selected record' }).click();
  await page.locator('#profile-record-preview').waitFor();
  const previewText = await page.locator('#profile-record-preview').inputValue();
  if (!previewText.includes(fixtureName) || !previewText.includes('Participant-confirmed extraction')) throw new Error('Selected record omitted its source or evidence label.');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download this record' }).click();
  const download = await downloadPromise;
  stage = 'correct-source';
  await page.getByRole('link', { name: 'Back to goals and plans' }).click();
  await page.getByRole('button', { name: 'Correct or remove extraction' }).click();
  await page.locator('[id^="correction-"]').fill(ptkFixture
    ? 'Please bring the attached enrollment form to the orientation.'
    : 'Bring your practice worksheet.');
  await page.getByRole('button', { name: 'Save correction' }).click();
  await waitForText('Extraction corrected');
  await page.getByRole('heading', { name: /Plan version .* needs review/ }).waitFor();
  stage = 'second-account';
  await context.close();
  const otherContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await otherContext.route('**/*', (route) => {
    if (new URL(route.request().url()).origin !== origin) return route.continue();
    return route.continue({ headers: { ...route.request().headers(), 'x-vercel-trusted-oidc-idp-token': token } });
  });
  const otherPage = await otherContext.newPage();
  await setupClerkTestingToken({ page: otherPage });
  await otherPage.goto(origin, { waitUntil: 'domcontentloaded' });
  const signedOutState = await otherPage.evaluate(async () => (await fetch('/api/state')).status);
  if (signedOutState !== 401) throw new Error('New browser session retained the previous fictional account.');
  await otherPage.goto(`${origin}/sign-up`, { waitUntil: 'domcontentloaded' });
  await otherPage.locator('input[name="emailAddress"]').waitFor({ timeout: 30_000 });
  await otherPage.locator('input[name="emailAddress"]').fill(`vcpreview${Date.now()}+clerk_test@example.com`);
  await otherPage.locator('input[name="password"]').fill(`Vcp!${randomBytes(20).toString('base64url')}9a`);
  await otherPage.getByRole('button', { name: 'Continue', exact: true }).click();
  await otherPage.waitForTimeout(2500);
  const otherCodeInput = otherPage.getByRole('textbox', { name: 'Enter verification code' });
  if (await otherCodeInput.count()) await otherCodeInput.pressSequentially('424242');
  await otherPage.getByRole('heading', { name: 'Welcome. Let’s build your path forward.' }).waitFor({ timeout: 40_000 });
  const isolation = await otherPage.evaluate(async ({ goalId, documentId }) => {
    const state = await fetch('/api/state');
    const body = await state.json();
    const path = await fetch(`/api/goals/${goalId}/path`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'answer', key: 'next', text: 'Wrong account' }) });
    const document = await fetch(`/api/documents/${documentId}/text`);
    return { stateStatus: state.status, emptyGoals: body.goals?.length === 0, emptyDocuments: body.documents?.length === 0,
      emptyRequirements: body.requirements?.length === 0, emptyPlans: body.plans?.length === 0,
      seesGoal: body.goals?.some((goal) => goal.id === goalId), pathStatus: path.status, documentStatus: document.status };
  }, { goalId: ownerGoalId, documentId: ownerDocumentId });
  if (isolation.stateStatus !== 200 || !isolation.emptyGoals || !isolation.emptyDocuments || !isolation.emptyRequirements || !isolation.emptyPlans ||
      isolation.seesGoal || isolation.pathStatus !== 404 || isolation.documentStatus !== 404) throw new Error('Second account did not start empty or could access the first fictional account.');
  await otherContext.close();
  console.log(JSON.stringify({ result: 'passed', fixture: fixtureName, stage, freshAccount, signedOutState, downloadName: download.suggestedFilename(), isolation, api: responses, failedRequests, pageErrors, screenshot: 'verification-artifacts/preview-journey-approved.png' }));
} catch (error) {
  await page.screenshot({ path: 'verification-artifacts/preview-journey-failure.png', fullPage: true }).catch(() => {});
  console.log(JSON.stringify({ result: 'failed', stage, message: error.message, headings: await page.locator('h1,h2,h3').allTextContents().catch(() => []), api: responses, failedRequests, pageErrors, screenshot: 'verification-artifacts/preview-journey-failure.png' }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
