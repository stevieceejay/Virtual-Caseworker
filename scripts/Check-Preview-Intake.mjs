import { chromium } from '@playwright/test';
import { clerkSetup, setupClerkTestingToken } from '@clerk/testing/playwright';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const target = new URL(process.argv[2]);
if (target.protocol !== 'https:' || !/^virtual-caseworker-[a-z0-9]+-stevieceejay\.vercel\.app$/.test(target.hostname) || target.pathname !== '/') {
  throw new Error('Unexpected Preview target.');
}
const tokenResult = spawnSync('vercel.cmd', ['project', 'token', '--json'], { encoding: 'utf8', shell: true, timeout: 30_000 });
if (tokenResult.status !== 0) throw new Error('Could not authenticate to the protected Preview.');
const token = JSON.parse(tokenResult.stdout).token;
if (!token) throw new Error('Preview authentication token was missing.');
process.env.CLERK_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!process.env.CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) throw new Error('Local Clerk development test keys are missing.');

await clerkSetup();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext();
await context.route('**/*', (route) => {
  if (new URL(route.request().url()).origin !== target.origin) return route.continue();
  return route.continue({ headers: { ...route.request().headers(), 'x-vercel-trusted-oidc-idp-token': token } });
});
const page = await context.newPage();
await setupClerkTestingToken({ page });
let stage = 'sign-up';
try {
  await page.goto(`${target.origin}/sign-up`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="emailAddress"]').waitFor({ timeout: 30_000 });
  await page.locator('input[name="emailAddress"]').fill(`vcintake${Date.now()}+clerk_test@example.com`);
  await page.locator('input[name="password"]').fill(`Vcp!${randomBytes(20).toString('base64url')}9a`);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.waitForTimeout(2500);
  const code = page.getByRole('textbox', { name: 'Enter verification code' });
  if (await code.count()) await code.pressSequentially('424242');
  await page.getByRole('heading', { name: 'Welcome. Let’s build your path forward.' }).waitFor({ timeout: 40_000 });
  stage = 'save';
  const saved = await page.evaluate(async () => {
    const response = await fetch('/api/intake', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'answer', questionKey: 'supervision_type', text: 'Parole' }) });
    const body = await response.json();
    return { status: response.status, persisted: body.answers?.find((answer) => answer.key === 'supervision_type')?.text === 'Parole', reference: body.reference ?? null };
  });
  stage = 'reload';
  await page.reload({ waitUntil: 'domcontentloaded' });
  const reloaded = await page.evaluate(async () => {
    const response = await fetch('/api/intake');
    const body = await response.json();
    return { status: response.status, persisted: body.answers?.find((answer) => answer.key === 'supervision_type')?.text === 'Parole', reference: body.reference ?? null };
  });
  if (saved.status !== 200 || !saved.persisted || reloaded.status !== 200 || !reloaded.persisted) {
    throw new Error(`Intake did not persist: ${JSON.stringify({ saved, reloaded })}`);
  }
  console.log(JSON.stringify({ result: 'passed', saved, reloaded }));
} catch (error) {
  console.log(JSON.stringify({ result: 'failed', stage, message: error instanceof Error ? error.message : 'unknown' }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
