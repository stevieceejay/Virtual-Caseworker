import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { clerkSetup, setupClerkTestingToken } from '@clerk/testing/playwright';

const previewUrl = new URL(process.argv[2]);
if (previewUrl.protocol !== 'https:' || !/^virtual-caseworker-[a-z0-9]+-stevieceejay\.vercel\.app$/.test(previewUrl.hostname) || previewUrl.pathname !== '/') {
  throw new Error('Unexpected Preview target.');
}
const origin = previewUrl.origin;
const tokenResult = spawnSync('vercel.cmd', ['project', 'token', '--json'], { encoding: 'utf8', shell: true, timeout: 30_000 });
if (tokenResult.status !== 0) throw new Error('Could not authenticate to the protected Preview.');
const token = JSON.parse(tokenResult.stdout).token;
if (!token) throw new Error('Preview authentication token was missing.');
process.env.CLERK_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!process.env.CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) throw new Error('Local Clerk development test keys are missing.');
const fixture = await readFile('fixtures/Day4_Unclear_Program_Notice.eml', 'utf8');
await clerkSetup();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
await context.route('**/*', (route) => {
  if (new URL(route.request().url()).origin !== origin) return route.continue();
  return route.continue({ headers: { ...route.request().headers(), 'x-vercel-trusted-oidc-idp-token': token } });
});
const page = await context.newPage();
await setupClerkTestingToken({ page });
let stage = 'sign-up';
try {
  await page.goto(`${origin}/sign-up`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="emailAddress"]').waitFor({ timeout: 30_000 });
  await page.locator('input[name="emailAddress"]').fill(`vcpilot${Date.now()}+clerk_test@example.com`);
  await page.locator('input[name="password"]').fill(`Vcp!${randomBytes(20).toString('base64url')}9a`);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.waitForTimeout(2500);
  const codeInput = page.getByRole('textbox', { name: 'Enter verification code' });
  if (await codeInput.count()) await codeInput.pressSequentially('424242');
  await page.getByRole('heading', { name: 'Welcome. Let’s build your path forward.' }).waitFor({ timeout: 40_000 });
  stage = 'unclear-notice';
  const result = await page.evaluate(async (content) => {
    const initial = await fetch('/api/state');
    const initialState = await initial.json();
    const form = new FormData();
    form.set('file', new File([content], 'Day4_Unclear_Program_Notice.eml', { type: 'message/rfc822' }));
    const upload = await fetch('/api/documents', { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: form });
    const source = await upload.json();
    if (upload.status !== 201) return { initialStatus: initial.status, uploadStatus: upload.status };
    const readingResponse = await fetch(`/api/documents/${source.id}/text`);
    const reading = await readingResponse.json();
    const passage = await fetch('/api/requirements', {
      method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ sourceId: source.id, passage: 'Program: Community Skills Sessions', claimKind: 'REQUIREMENT' }),
    });
    const requirement = await passage.json();
    const confirm = await fetch(`/api/requirements/${requirement.id}/confirm`, { method: 'POST' });
    const goal = await fetch('/api/goals', {
      method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ title: 'Explore a fictional skills program' }),
    });
    const savedGoal = await goal.json();
    const plan = await fetch('/api/plans/draft', {
      method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({ goalId: savedGoal.id, requirementId: requirement.id }),
    });
    const finalState = await fetch('/api/state');
    const state = await finalState.json();
    return {
      initialStatus: initial.status, initialEmpty: initialState.goals?.length === 0 && initialState.documents?.length === 0,
      uploadStatus: upload.status, readingStatus: readingResponse.status, needsClarification: reading.needsClarification,
      passageStatus: passage.status, requirementStatus: requirement.status, confirmStatus: confirm.status,
      goalStatus: goal.status, planStatus: plan.status, finalStatus: finalState.status,
      savedStatus: state.requirements?.find((item) => item.id === requirement.id)?.status,
      plans: state.plans?.length,
    };
  }, fixture);
  if (result.initialStatus !== 200 || !result.initialEmpty || result.uploadStatus !== 201 || result.readingStatus !== 200 ||
      result.needsClarification !== true || result.passageStatus !== 201 || result.requirementStatus !== 'NEEDS_CLARIFICATION' ||
      result.confirmStatus !== 409 || result.goalStatus !== 201 || result.planStatus !== 409 || result.finalStatus !== 200 ||
      result.savedStatus !== 'NEEDS_CLARIFICATION' || result.plans !== 0) throw new Error(`Unclear-notice safety check failed: ${JSON.stringify(result)}`);
  console.log(JSON.stringify({ result: 'passed', fixture: 'Day4_Unclear_Program_Notice.eml', ...result }));
} catch (error) {
  console.log(JSON.stringify({ result: 'failed', stage, message: error.message }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
