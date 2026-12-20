import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { chooseMixedView, freshLoad, openRoute, pickSetting, pickSpot, tileShare } from './helpers';

const SEATS = [
  { short: 'UTG', spot: 'UTG first to act', seat: 'Under the gun' },
  { short: 'HJ', spot: 'HJ first to act', seat: 'Hijack' },
  { short: 'CO', spot: 'CO first to act', seat: 'Cutoff' },
  { short: 'BTN', spot: 'BTN first to act', seat: 'Button' },
  { short: 'SB', spot: 'SB first to act', seat: 'Small blind' },
] as const;
const SIZES = ['2', '2.5', '3'] as const;

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const chip = (page: Page) => page.getByText(/^Cash 100bb · \d players · opens to /);
const selected = (page: Page) => page.getByRole('region', { name: 'Selected hand' });

/** The size radios name what the table opens to, the same for every seat. */
async function pickSize(page: Page, size: string): Promise<void> {
  await pickSetting(page, `${size} big blinds`);
}

/** How much of the range the seat opens with, read from the Raise tile. */
const openingPercent = (page: Page) => tileShare(page, /^Raise/);

test('switching seat and raise size changes the share the Raise tile shows', async ({ page }) => {
  await openRoute(page, 'learn');
  await expect(page.getByRole('heading', { level: 2, name: /, first to act$/ })).toBeVisible();

  await pickSpot(page, 'UTG first to act');
  await expect(page.getByRole('heading', { level: 2, name: 'Under the gun, first to act' })).toBeVisible();
  const utg = await openingPercent(page);

  await pickSpot(page, 'BTN first to act');
  await expect(page.getByRole('heading', { level: 2, name: 'Button, first to act' })).toBeVisible();
  const btn = await openingPercent(page);
  expect(btn).toBeGreaterThan(utg);

  await pickSize(page, '2');
  await expect(chip(page)).toContainText('opens to 2bb');
  const small = await openingPercent(page);
  await pickSize(page, '3');
  const big = await openingPercent(page);
  // A bigger raise never opens more hands.
  expect(big).toBeLessThanOrEqual(small);
  await expect(chip(page)).toContainText('opens to 3bb');
});

test('all five seats and three sizes show a chart', async ({ page }) => {
  await openRoute(page, 'learn');
  for (const seat of SEATS) {
    await pickSpot(page, seat.spot);
    for (const size of SIZES) {
      await pickSize(page, size);
      await expect(page.getByRole('heading', { level: 2, name: `${seat.seat}, first to act` }), `${seat.short} at ${size}`).toBeVisible();
      await expect(grid(page).getByRole('button')).toHaveCount(169);
      await expect(page.getByText('Not available yet')).toHaveCount(0);
    }
  }
});

test('a hand shows its numbers in the right panel', async ({ page }) => {
  await openRoute(page, 'learn');
  const cell = page.getByRole('button', { name: /^King Ten suited, / });
  await cell.click();
  await expect(cell).toHaveAttribute('aria-pressed', 'true');
  await expect(selected(page).getByRole('heading', { name: /KTs/ })).toBeVisible();
  await expect(selected(page)).toContainText('Raise');
  await expect(selected(page)).toContainText('Fold');
});

test('arrow keys move through the grid, which is one tab stop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard behavior is checked on desktop');
  await openRoute(page, 'learn');
  const cells = grid(page).getByRole('button');
  await expect(cells).toHaveCount(169);
  await expect(grid(page).locator('button[tabindex="0"]')).toHaveCount(1);

  await cells.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(cells.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(cells.nth(14)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(cells.nth(13)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(cells.nth(0)).toBeFocused();
  await page.keyboard.press('End');
  await expect(cells.nth(12)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(selected(page).getByRole('heading', { name: /A2s/ })).toBeVisible();
});

test('Mixed splits a cell, and the right panel gives the exact shares of the hand', async ({ page }) => {
  await openRoute(page, 'learn');
  await chooseMixedView(page);
  const cell = grid(page).getByRole('button').first();
  await cell.click();
  const items = selected(page).getByRole('listitem');
  await expect(items.first()).toContainText(/\d+%/);
  await expect(page.getByText('Show exact percentages')).toHaveCount(0);
});

test('the chart line names the view: Simplified shows the most played action, Mixed the split', async ({ page }) => {
  await openRoute(page, 'learn');
  const chart = page.getByRole('region', { name: 'Chart', exact: true });
  await expect(chart).toContainText('Each hand shows its most played action');
  await chooseMixedView(page);
  await expect(chart).toContainText('Each hand is split by how often the solver takes each action');
  await expect(page.getByRole('link', { name: 'How was this computed?' })).toHaveAttribute('href', '#/about');
});

test('the chosen seat and size survive a reload', async ({ page }) => {
  await openRoute(page, 'learn');
  await pickSpot(page, 'UTG first to act');
  await pickSize(page, '3');
  await expect(chip(page)).toContainText('opens to 3bb');
  const before = await openingPercent(page);

  await freshLoad(page, '/#/learn');
  await expect(page.getByRole('heading', { level: 2, name: 'Under the gun, first to act' })).toBeVisible();
  await expect(chip(page)).toContainText('opens to 3bb');
  expect(await openingPercent(page)).toBe(before);
  const stored = await page.evaluate(() => window.localStorage.getItem('opengto.learn.v1'));
  expect(JSON.parse(stored ?? '{}')).toMatchObject({ seat: 'UTG', openSizeBb: 3 });
});
