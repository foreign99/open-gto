import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { decision } from './explore-helpers';
import { openRoute } from './helpers';

const groups = (page: Page) => page.getByRole('region', { name: 'Strategy by hand strength' });

async function open(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await expect(page.getByText('Loading the solved flops')).toBeHidden();
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
}

test('at 1440 wide the chart is on the left and one panel on the right, with no left column', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1440, 900);

  const chart = (await page.locator('.of-chart').boundingBox())!;
  const side = (await page.locator('.of-side').boundingBox())!;
  const frame = (await page.locator('.of-frame').boundingBox())!;
  expect(chart.x + chart.width, 'chart, then the right panel').toBeLessThanOrEqual(side.x + 1);
  expect(chart.width / frame.width, 'the chart takes about 62 percent').toBeGreaterThan(0.55);
  expect(chart.width / frame.width).toBeLessThan(0.68);
  await expect(page.locator('.pf-side, .explore-rail')).toHaveCount(0);
  await expect(page.locator('.of-side').getByRole('region', { name: 'Strategy by hand strength' })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('the hand-strength rows keep their numbers as text', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1440, 900);
  await expect(groups(page).getByRole('heading', { level: 3, name: 'By hand type' })).toBeVisible();
  await expect(groups(page).getByRole('listitem').first()).toContainText(/\d+% of their hands/);
});

test('at 1024 wide the chart and the panel sit side by side', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1024, 768);
  const chart = (await page.locator('.of-chart').boundingBox())!;
  const side = (await page.locator('.of-side').boundingBox())!;
  expect(chart.x + chart.width).toBeLessThanOrEqual(side.x + 1);
  await expectNoSidewaysScroll(page);
});

test('at 390 wide the strip, the chart and the panel stack without sideways scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 390, 844);
  const strip = (await page.locator('.of-strip-wrap').boundingBox())!;
  const chart = (await page.locator('.of-chart').boundingBox())!;
  const side = (await page.locator('.of-side').boundingBox())!;
  expect(strip.y + strip.height).toBeLessThanOrEqual(chart.y + 1);
  expect(chart.y + chart.height).toBeLessThanOrEqual(side.y + 1);
  await expect(page.getByRole('grid')).toBeVisible();
  await expect(groups(page)).toBeVisible();
  await expectNoSidewaysScroll(page);
});
