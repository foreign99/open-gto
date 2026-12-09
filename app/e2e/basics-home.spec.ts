import type { Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import { seedPassed, tabTo, useFixtures } from './lesson-helpers';

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

const HEADING = 'Start from the basics';

test.describe('with the shipped ladder', () => {
  test('shows the two written lessons, lesson 1 next, and the rest coming later', async ({ page }) => {
    await page.goto('/#/basics');
    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible();
    await expect(page.getByText('0 of 10 lessons done')).toBeVisible();
    const rows = page.locator('.rung');
    await expect(rows.nth(0).getByRole('link', { name: /^Start/ })).toHaveAttribute('href', '#/basics/seats');
    await expect(rows.nth(1)).toContainText('How to read a chart');
    await expect(rows.nth(1)).toContainText('After lesson 1');
    await expect(page.getByText('Coming later')).toHaveCount(8);
  });

  test('has no navigation item of its own', async ({ page, isMobile }) => {
    await page.goto('/#/basics');
    const nav = page.getByRole('navigation', { name: isMobile ? 'Modes' : 'Main' });
    await expect(nav.getByRole('link', { name: /basics/i })).toHaveCount(0);
  });

  test('does not scroll sideways at 390 px', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await page.goto('/#/basics');
    await expect(page.getByText('Coming later')).toHaveCount(8);
    await expectNoSidewaysScroll(page, 'basics home, shipped ladder');
  });
});

test.describe('with the two release 1 lessons', () => {
  test.use({ baseURL: DEV_URL });

  test.beforeEach(async ({ page }) => {
    await useFixtures(page, 'two');
  });

  test('shows lesson 1 next, lesson 2 locked and the rest coming later', async ({ page }) => {
    await page.goto('/#/basics');
    const rows = page.locator('.rung');
    await expect(rows).toHaveCount(10);
    await expect(rows.nth(0)).toHaveAttribute('aria-current', 'step');
    await expect(rows.nth(0).getByRole('link', { name: /^Start/ })).toHaveAttribute('href', '#/basics/seats');
    await expect(rows.nth(1)).toContainText('After lesson 1');
    await expect(rows.nth(1).getByRole('link')).toHaveCount(0);
    await expect(page.getByText('Coming later')).toHaveCount(8);
    await expect(page.getByText('More lessons are being written.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start: Seats and who acts when' })).toBeVisible();
    await expect(page.getByText('Rules of the game').first()).toBeVisible();
  });

  test('Start opens the lesson from the keyboard', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard order is checked on the desktop project');
    await page.goto('/#/basics');
    await tabTo(page, page.locator('.rung').nth(0).getByRole('link'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Seats and who acts when' })).toBeVisible();
  });

  test('shows lesson 1 done and lesson 2 next once lesson 1 is passed', async ({ page }) => {
    await seedPassed(page, ['seats']);
    await page.goto('/#/basics');
    const rows = page.locator('.rung');
    await expect(rows.nth(0)).toContainText('Done');
    await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step');
    await expect(page.getByText('1 of 10 lessons done')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue: How to read a chart' })).toHaveAttribute('href', '#/basics/chart');
    await expect(page.getByText('After lesson')).toHaveCount(0);
  });

  test('says so when both lessons are done, and keeps a pass visible after a reload', async ({ page }) => {
    await seedPassed(page, ['seats', 'chart']);
    await page.goto('/#/basics');
    await expect(page.getByText('2 of 10 lessons done')).toBeVisible();
    await expect(page.getByText('You have done every lesson written so far.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('2 of 10 lessons done')).toBeVisible();
  });

  test('resets lesson progress only after a confirm step', async ({ page }) => {
    await seedPassed(page, ['seats']);
    await page.goto('/#/basics');
    await page.getByRole('button', { name: 'Reset lesson progress' }).click();
    await page.getByRole('button', { name: 'Keep my progress' }).click();
    await expect(page.getByText('1 of 10 lessons done')).toBeVisible();
    await page.getByRole('button', { name: 'Reset lesson progress' }).click();
    await page.getByRole('button', { name: 'Yes, reset' }).click();
    await expect(page.getByText('0 of 10 lessons done')).toBeVisible();
  });

  test('does not scroll sideways at 390 px, with a lesson done', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await seedPassed(page, ['seats']);
    await page.goto('/#/basics');
    await expect(page.locator('.rung')).toHaveCount(10);
    await expectNoSidewaysScroll(page, 'basics home, two lessons');
  });
});
