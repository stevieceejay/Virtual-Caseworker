import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const [baseUrl, outputDirectory] = process.argv.slice(2);
if (!baseUrl || !outputDirectory) throw new Error('Usage: node Capture-UI.mjs <base-url> <output-directory>');
await mkdir(outputDirectory, { recursive: true });

const intake = {
  answers: [
    { key: 'strength', prompt: 'What strength would you like your plan to build on?', text: '', skipCount: 0, confirmed: false },
    { key: 'barrier', prompt: 'What might make your next step harder?', text: '', skipCount: 0, confirmed: false },
    { key: 'support', prompt: 'What support would help you move forward?', text: '', skipCount: 0, confirmed: false },
  ],
  confirmed: false,
  nextQuestionKey: 'strength',
  skipReasonCollectionAvailable: false,
};
const emptyState = { goals: [], documents: [], trashedDocuments: [], requirements: [], plans: [] };
const coordinatedState = {
  goals: [
    { id: 'g1', title: 'Complete fictional probation steps', isPriority: true, requirementIds: ['r1'], progressIds: [] },
    { id: 'g2', title: 'Earn a diploma', isPriority: false, requirementIds: ['r2'], progressIds: ['p1'] },
    { id: 'g3', title: 'Get a driver license', isPriority: false, requirementIds: [], progressIds: [] },
    { id: 'g4', title: 'Find work', isPriority: false, requirementIds: ['r3'], progressIds: ['p1'] },
  ],
  documents: [{ id: 'd1', filename: 'fictional-check-in.eml' }, { id: 'd2', filename: 'fictional-enrollment.eml' }, { id: 'd3', filename: 'fictional-invitation.eml' }],
  trashedDocuments: [],
  requirements: [
    { id: 'r1', sourceDocumentId: 'd1', statement: 'Attend a fictional check-in.', status: 'PARTICIPANT_CONFIRMED', claimKind: 'REQUIREMENT', goalIds: ['g1'] },
    { id: 'r2', sourceDocumentId: 'd2', statement: 'Enrollment begins in a fictional course.', status: 'PARTICIPANT_CONFIRMED', claimKind: 'ENROLLMENT', goalIds: ['g2'] },
    { id: 'r3', sourceDocumentId: 'd3', statement: 'Invited to a fictional interview.', status: 'PARTICIPANT_CONFIRMED', claimKind: 'INVITATION', goalIds: ['g4'] },
  ],
  progress: [{ id: 'p1', wording: 'Studied career reading material', value: 2, unit: 'hours', activityDate: '2026-11-20', evidenceStatus: 'SELF_REPORTED', goalIds: ['g2', 'g4'] }],
  plans: [{ id: 'plan1', version: 1, status: 'APPROVED', content: { steps: ['Choose a next action for each goal.'] }, goalId: 'g1', goalIds: ['g1', 'g2', 'g3', 'g4'], sourceFilename: 'fictional-check-in.eml', requirements: [{ id: 'r1', sourceFilename: 'fictional-check-in.eml', status: 'PARTICIPANT_CONFIRMED' }, { id: 'r2', sourceFilename: 'fictional-enrollment.eml', status: 'PARTICIPANT_CONFIRMED' }, { id: 'r3', sourceFilename: 'fictional-invitation.eml', status: 'PARTICIPANT_CONFIRMED' }] }],
};
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  for (const { name, width, height } of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'phone', width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
    page.on('requestfailed', (request) => errors.push(`request: ${request.url()} ${request.failure()?.errorText}`));
    await page.route('**/api/**', async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === '/api/intake') return route.fulfill({ json: intake });
      if (pathname === '/api/state') return route.fulfill({ json: emptyState });
      return route.fulfill({ status: 404, json: { error: 'Not part of this visual fixture.' } });
    });
    const response = await page.goto(`${baseUrl}/test-harness/journey`, { waitUntil: 'networkidle' });
    if (response?.status() !== 200) throw new Error(`${name}: visual page returned ${response?.status()}`);
    await page.getByLabel('Your answer').waitFor();
    const layout = await page.evaluate(() => {
      const controls = [...document.querySelectorAll('section[aria-labelledby="intake-title"] select, section[aria-labelledby="intake-title"] textarea, section[aria-labelledby="intake-title"] button')];
      const boxes = controls.map((element) => {
        const rect = element.getBoundingClientRect();
        return { name: element.textContent?.trim() || element.tagName, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      });
      const overlaps = [];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const width = Math.min(boxes[i].right, boxes[j].right) - Math.max(boxes[i].left, boxes[j].left);
        const height = Math.min(boxes[i].bottom, boxes[j].bottom) - Math.max(boxes[i].top, boxes[j].top);
        if (width > 2 && height > 2) overlaps.push(`${boxes[i].name} / ${boxes[j].name}`);
      }
      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        offscreen: boxes.filter((box) => box.left < -1 || box.right > window.innerWidth + 1).map((box) => box.name),
        overlaps,
      };
    });
    const screenshot = path.join(outputDirectory, `intake-${name}.png`);
    await page.locator('section[aria-labelledby="intake-title"]').screenshot({ path: screenshot });
    await page.screenshot({ path: path.join(outputDirectory, `journey-${name}.png`), fullPage: true });
    if (layout.documentWidth > layout.viewportWidth + 1 || layout.offscreen.length || layout.overlaps.length || errors.length) {
      throw new Error(`${name} layout or browser problem: ${JSON.stringify({ layout, errors, screenshot })}`);
    }
    console.log(`VISUAL PASS ${name}: no horizontal overflow, clipped control, overlapping controls, or browser errors. ${screenshot}`);
    await page.close();

    const goalPage = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const goalErrors = [];
    goalPage.on('pageerror', (error) => goalErrors.push(`page: ${error.message}`));
    goalPage.on('console', (message) => { if (message.type() === 'error') goalErrors.push(`console: ${message.text()}`); });
    goalPage.on('requestfailed', (request) => goalErrors.push(`request: ${request.url()} ${request.failure()?.errorText}`));
    await goalPage.route('**/api/**', async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === '/api/intake') return route.fulfill({ json: intake });
      if (pathname === '/api/state') return route.fulfill({ json: coordinatedState });
      return route.fulfill({ status: 404, json: { error: 'Not part of this visual fixture.' } });
    });
    await goalPage.goto(`${baseUrl}/test-harness/journey`, { waitUntil: 'networkidle' });
    await goalPage.getByText('See every goal together').waitFor();
    const goalLayout = await goalPage.evaluate(() => {
      const controls = [...document.querySelectorAll('.coordination input, .coordination select, .coordination button')];
      const boxes = controls.map((element) => {
        const rect = element.getBoundingClientRect();
        return { name: element.textContent?.trim() || element.tagName, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      });
      const overlaps = [];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const width = Math.min(boxes[i].right, boxes[j].right) - Math.max(boxes[i].left, boxes[j].left);
        const height = Math.min(boxes[i].bottom, boxes[j].bottom) - Math.max(boxes[i].top, boxes[j].top);
        if (width > 2 && height > 2) overlaps.push(`${boxes[i].name} / ${boxes[j].name}`);
      }
      return { documentWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth,
        offscreen: boxes.filter((box) => box.left < -1 || box.right > window.innerWidth + 1).map((box) => box.name), overlaps };
    });
    const goalScreenshot = path.join(outputDirectory, `coordination-${name}.png`);
    await goalPage.locator('section.coordination').screenshot({ path: goalScreenshot });
    if (goalLayout.documentWidth > goalLayout.viewportWidth + 1 || goalLayout.offscreen.length || goalLayout.overlaps.length || goalErrors.length) {
      throw new Error(`${name} coordinated-goal layout or browser problem: ${JSON.stringify({ goalLayout, goalErrors, goalScreenshot })}`);
    }
    console.log(`VISUAL PASS coordinated goals ${name}: no horizontal overflow, clipped control, overlapping controls, or browser errors. ${goalScreenshot}`);
    const trashCard = goalPage.locator('.goal-map-card').filter({ hasText: 'Complete fictional probation steps' });
    await trashCard.getByRole('button', { name: 'Move goal to Trash' }).click();
    const trashScreenshot = path.join(outputDirectory, `goal-trash-review-${name}.png`);
    await trashCard.screenshot({ path: trashScreenshot });
    const trashLayout = await goalPage.evaluate(() => {
      const panel = document.querySelector('.goal-trash-confirm');
      if (!panel) return { missing: true };
      const controls = [...panel.querySelectorAll('button, select')];
      return { missing: false, documentWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth,
        clipped: controls.filter((element) => { const rect = element.getBoundingClientRect(); return rect.left < -1 || rect.right > window.innerWidth + 1; }).map((element) => element.textContent?.trim() || element.tagName) };
    });
    if (trashLayout.missing || trashLayout.documentWidth > trashLayout.viewportWidth + 1 || trashLayout.clipped?.length || goalErrors.length) {
      throw new Error(`${name} goal Trash review layout or browser problem: ${JSON.stringify({ trashLayout, goalErrors, trashScreenshot })}`);
    }
    console.log(`VISUAL PASS goal Trash review ${name}: visible confirmation, no clipped controls or browser errors. ${trashScreenshot}`);
    await goalPage.close();
  }
} finally {
  await browser.close();
}
