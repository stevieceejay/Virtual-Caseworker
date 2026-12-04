import { expect, test } from '@playwright/test';

function luminance(color: string): number {
  const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  if (!channels || channels.length !== 3) throw new Error(`Unexpected color: ${color}`);
  const [red, green, blue] = channels.map((value) => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('goal cards keep readable text on hover and show keyboard focus', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Get started/ }).click();
  const cards = page.locator('.area-card');
  await expect(cards).toHaveCount(4);

  for (const card of await cards.all()) {
    await card.hover();
    const colors = await card.evaluate((element) => ({
      background: getComputedStyle(element).backgroundColor,
      title: getComputedStyle(element.querySelector('strong')!).color,
      detail: getComputedStyle(element.querySelector('span:not(.area-mark):not(.area-arrow)')!).color,
    }));
    expect(contrast(colors.title, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.detail, colors.background)).toBeGreaterThanOrEqual(4.5);
  }

  const first = cards.first();
  await first.focus();
  await expect(first).toBeFocused();
  expect(await first.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe('3px');
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: testInfo.outputPath('goal-card-hover.png'), fullPage: true });
});

test('goal cards stay readable without horizontal overflow on a phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('link', { name: /Get started/ }).click();
  const card = page.locator('.area-card').last();
  await card.hover();
  const colors = await card.evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    title: getComputedStyle(element.querySelector('strong')!).color,
    detail: getComputedStyle(element.querySelector('span:not(.area-mark):not(.area-arrow)')!).color,
  }));
  expect(contrast(colors.title, colors.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(colors.detail, colors.background)).toBeGreaterThanOrEqual(4.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: testInfo.outputPath('goal-cards-phone.png'), fullPage: true });
});
