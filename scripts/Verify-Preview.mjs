import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';

const target = process.argv[2];
const url = new URL(target);
if (url.protocol !== 'https:' || !/^virtual-caseworker-[a-z0-9]+-stevieceejay\.vercel\.app$/.test(url.hostname) || url.pathname !== '/') {
  throw new Error('Unexpected Preview target.');
}
const tokenResult = spawnSync('vercel.cmd', ['project', 'token', '--json'], {
  encoding: 'utf8', shell: true, timeout: 30000,
});
if (tokenResult.status !== 0) throw new Error('Could not obtain a short-lived Preview access token.');
const token = JSON.parse(tokenResult.stdout).token;
if (typeof token !== 'string' || !token) throw new Error('Preview access token is missing.');
await mkdir('verification-artifacts', { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  for (const { name, width, height } of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'phone', width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    await context.route('**/*', (route) => {
      const request = route.request();
      if (new URL(request.url()).origin !== url.origin) return route.continue();
      return route.continue({ headers: { ...request.headers(), 'x-vercel-trusted-oidc-idp-token': token } });
    });
    const page = await context.newPage();
    const failures = [];
    page.on('pageerror', (error) => failures.push(`page: ${error.message}`));
    page.on('requestfailed', (request) => failures.push(`request: ${new URL(request.url()).hostname} ${request.failure()?.errorText}`));
    const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.getByRole('heading', { name: 'Virtual Caseworker' }).waitFor({ timeout: 20000 });
    await page.getByRole('heading', { name: 'What do you want to accomplish?' }).waitFor({ timeout: 20000 });
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const safety = await page.evaluate(async () => ({
      state: (await fetch('/api/state')).status,
      cleanup: (await fetch('/api/cron/retention')).status,
      testHarness: (await fetch('/test-harness/workspace')).status,
    }));
    if (safety.state !== 401 || safety.cleanup !== 503 || safety.testHarness !== 404) throw new Error(`Preview safety routes changed: ${JSON.stringify(safety)}`);
    const screenshot = `verification-artifacts/preview-home-${name}.png`;
    await page.screenshot({ path: screenshot, fullPage: true });
    console.log(JSON.stringify({ name, status: response?.status(), appVisible: true, horizontalOverflow, failures, safety, screenshot }));
    await context.close();
  }
} finally {
  await browser.close();
}
