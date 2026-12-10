import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute, ROUTES } from './helpers';

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: page is ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

for (const route of ROUTES) {
  test(`no sideways scrolling on ${route}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await openRoute(page, route);
    await page.waitForLoadState('networkidle');
    await expectNoSidewaysScroll(page, route);
  });
}

test('no sideways scrolling in the busiest states', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');

  await openRoute(page, 'learn');
  await page.getByRole('switch', { name: 'Show exact percentages' }).check();
  await expectNoSidewaysScroll(page, 'learn, exact view');
  await page.getByRole('button', { name: /^King Ten suited, / }).tap();
  await expectNoSidewaysScroll(page, 'learn, hand dialog');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();

  await openRoute(page, 'explore');
  await expect(page.getByRole('region', { name: 'Current decision' })).toBeVisible();
  await expectNoSidewaysScroll(page, 'explore, hand groups');
  await page.getByRole('button', { name: '13 by 13 grid' }).tap();
  await expectNoSidewaysScroll(page, 'explore, grid');

  await openRoute(page, 'about');
  await page.getByText('Engine benchmark', { exact: true }).tap();
  await expectNoSidewaysScroll(page, 'about, benchmark open');

  await openRoute(page, 'practise');
  await page.getByRole('button', { name: 'Start a 20 hand session' }).tap();
  await expectNoSidewaysScroll(page, 'practise, question');
  await page.getByRole('button', { name: /^Raise/ }).tap();
  await expect(page.getByRole('button', { name: /^Next/ })).toBeVisible();
  await expectNoSidewaysScroll(page, 'practise, reveal');

  await page.getByRole('button', { name: 'Quick guide' }).tap();
  await expect(page.getByRole('dialog', { name: 'Quick guide' })).toBeVisible();
  await expectNoSidewaysScroll(page, 'quick guide');
});
