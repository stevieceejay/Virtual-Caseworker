import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';

const targetUrl = new URL(process.argv[2]);
if (targetUrl.protocol !== 'https:' || !/^virtual-caseworker-[a-z0-9]+-stevieceejay\.vercel\.app$/.test(targetUrl.hostname) || targetUrl.pathname !== '/') {
  throw new Error('Unexpected Preview target.');
}
const target = targetUrl.origin;
const tokenResult = spawnSync('vercel.cmd', ['project', 'token', '--json'], { encoding: 'utf8', shell: true, timeout: 30000 });
if (tokenResult.status !== 0) throw new Error('Could not obtain Preview access.');
const token = JSON.parse(tokenResult.stdout).token;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await context.route('**/*', (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== target) return route.continue();
    return route.continue({ headers: { ...request.headers(), 'x-vercel-trusted-oidc-idp-token': token } });
  });
  const page = await context.newPage();
  const navigations = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) {
      const address = new URL(frame.url());
      navigations.push({ host: address.hostname, path: address.pathname });
    }
  });
  await page.goto(target, { waitUntil: 'domcontentloaded' });
  await page.goto(new URL('/sign-up', target).href, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'verification-artifacts/preview-signup.png', fullPage: true });
  console.log(JSON.stringify({
    path: new URL(page.url()).pathname,
    navigations,
    headings: await page.locator('h1,h2').allTextContents(),
    inputs: await page.locator('input').evaluateAll((items) => items.map((item) => ({ name: item.getAttribute('name'), type: item.getAttribute('type'), placeholder: item.getAttribute('placeholder') }))),
    buttons: (await page.locator('button').allTextContents()).map((item) => item.trim()).filter(Boolean).slice(0, 12),
  }));
  await context.close();
} finally {
  await browser.close();
}
