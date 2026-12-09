import type { Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';
import { seedPassed, TICKET_KEY, useFixtures } from './lesson-helpers';

// The entry points are checked against the fixture library with the two release 1 lesson ids.
test.use({ baseURL: DEV_URL });

const ENTRY = 'Start from the basics';
const entryLink = (page: Page) => page.getByRole('link', { name: ENTRY, exact: true });

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

async function expectTouchTarget(link: ReturnType<Page['locator']>, where: string): Promise<void> {
  const box = await link.boundingBox();
  expect(box?.height ?? 0, `${where} is at least 44 px tall`).toBeGreaterThanOrEqual(43.5);
}

test.beforeEach(async ({ page }) => {
  await useFixtures(page, 'two');
});

test.describe('Learn', () => {
  test('opens the first lesson and the lesson leads back to the same chart', async ({ page }) => {
    await openRoute(page, 'learn');
    const link = entryLink(page);
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', '#/basics/seats');
    await expect(page.getByText('Seats, and how to read this chart.')).toBeVisible();
    await expectTouchTarget(link, 'the Learn entry');

    await page.getByRole('radio', { name: 'BTN (button)' }).check({ force: true });
    await link.click();
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Seats and who acts when' })).toBeVisible();

    const back = page.getByRole('link', { name: 'Back to the charts' });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/#\/learn$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Opening charts' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'BTN (button)' })).toBeChecked();
  });

  test('opens the next lesson once the first is passed, and the home once both are', async ({ page }) => {
    await seedPassed(page, ['seats']);
    await openRoute(page, 'learn');
    await expect(entryLink(page)).toHaveAttribute('href', '#/basics/chart');
    await page.evaluate(() => {
      localStorage.setItem(
        'opengto.basics.v1',
        JSON.stringify({
          version: 1,
          passed: { seats: new Date().toISOString(), chart: new Date().toISOString() },
          offer: { dismissed: 0, lastDismissedAt: null },
          opened: true,
        }),
      );
    });
    await page.reload();
    await expect(entryLink(page)).toHaveAttribute('href', '#/basics');
  });

  test('the hand detail has its own link, to the chart lesson', async ({ page }) => {
    await openRoute(page, 'learn');
    await page.getByRole('grid', { name: 'Starting hands, 13 by 13' }).getByRole('button').first().click();
    const link = page.getByRole('link', { name: 'What do these words mean? Start from the basics' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', '#/basics/chart');
    await expectTouchTarget(link, 'the hand detail link');
    await link.click();
    await expect(page).toHaveURL(/#\/basics\/chart$/);
    await page.getByRole('link', { name: 'Back to the charts' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Opening charts' })).toBeVisible();
  });

  test('does not scroll sideways at phone width', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await openRoute(page, 'learn');
    await expect(entryLink(page)).toBeVisible();
    await expectNoSidewaysScroll(page, 'Learn with the entry');
  });
});

test.describe('landing page and quick guide', () => {
  test('the landing page links to the basics home with its helper line', async ({ page }) => {
    await openRoute(page, 'landing');
    const link = entryLink(page);
    await expect(link).toHaveAttribute('href', '#/basics');
    await expect(page.getByText('New to seat names and charts? Five minutes.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start practising' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'See the charts' })).toBeVisible();
    await expectTouchTarget(link, 'the landing entry');
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: ENTRY })).toBeVisible();
  });

  test('the landing page does not scroll sideways at phone width', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await openRoute(page, 'landing');
    await expect(entryLink(page)).toBeVisible();
    await expectNoSidewaysScroll(page, 'landing with the entry');
  });

  test('the quick guide starts with the lessons and closes when you follow it', async ({ page }) => {
    await openRoute(page, 'learn');
    await page.getByRole('button', { name: 'Quick guide' }).click();
    const guide = page.getByRole('dialog', { name: 'Quick guide' });
    await expect(guide.getByRole('heading', { level: 3 }).first()).toHaveText(ENTRY);
    await expect(guide.getByText('Prefer to learn by doing? The same ideas as short lessons.')).toBeVisible();
    await guide.getByRole('link', { name: 'Open the lessons' }).click();
    await expect(page.getByRole('heading', { level: 1, name: ENTRY })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Quick guide' })).toBeHidden();
  });
});

test.describe('Practise setup', () => {
  test('shows the entry and the first-visit line, and the ticket brings the player back', async ({ page }) => {
    await openRoute(page, 'practise');
    const link = entryLink(page);
    await expect(link).toHaveAttribute('href', '#/basics/seats');
    await expect(page.getByText('Not sure what cutoff or hijack mean? Three minutes.')).toBeVisible();
    await expect(page.getByText('First time here? The basics take about five minutes and make the drill easier.')).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    const ticket = await page.evaluate((key) => sessionStorage.getItem(key), TICKET_KEY);
    expect(JSON.parse(ticket ?? '{}')).toMatchObject({ lessonId: 'seats', route: '/practise', label: 'Practise' });
    await page.getByRole('link', { name: 'Back to Practise' }).click();
    await expect(page.getByRole('heading', { name: 'Set up a session' })).toBeVisible();
    // A lesson was opened, so the first-visit line is gone for good.
    await expect(page.getByText(/^First time here\?/)).toHaveCount(0);
  });

  test('does not scroll sideways at phone width', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await openRoute(page, 'practise');
    await expect(entryLink(page)).toBeVisible();
    await expectNoSidewaysScroll(page, 'Practise setup with the entry');
  });
});

test.describe('search palette', () => {
  async function openPalette(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
  }

  test('has a Basics group with the home and one entry per lesson', async ({ page }) => {
    await openRoute(page, 'landing');
    await openPalette(page);
    const box = page.getByRole('combobox');
    await box.fill('lesson');
    const options = page.getByRole('option');
    await expect(options).toHaveCount(3);
    await expect(options.nth(0)).toContainText('Start from the basics');
    await expect(options.nth(1)).toContainText('Seats and who acts when');
    await expect(options.nth(1)).toContainText('Lesson');
    await expect(options.nth(2)).toContainText('How to read a chart');
    await box.fill('basics');
    await expect(page.getByRole('option', { name: /^Start from the basics/ })).toBeVisible();
    await expect(page.locator('.palette-group', { hasText: 'Basics' })).toBeVisible();
  });

  test('a lesson entry opens that lesson', async ({ page }) => {
    await openRoute(page, 'landing');
    await openPalette(page);
    await page.getByRole('combobox').fill('chart');
    await page.getByRole('option', { name: /^How to read a chart/ }).click();
    await expect(page).toHaveURL(/#\/basics\/chart$/);
    await expect(page.getByRole('heading', { level: 1, name: 'How to read a chart' })).toBeVisible();
  });

  test('the home entry opens the basics home, by keyboard', async ({ page }) => {
    await openRoute(page, 'about');
    await openPalette(page);
    await page.getByRole('combobox').fill('start from the basics');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/basics$/);
    await expect(page.getByRole('heading', { level: 1, name: ENTRY })).toBeVisible();
  });
});
