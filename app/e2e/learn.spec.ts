import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { chooseMixedView, freshLoad, openRoute, pickRadio } from './helpers';

const SEATS = [
  { short: 'UTG', radio: 'UTG (under the gun)' },
  { short: 'HJ', radio: 'HJ (hijack)' },
  { short: 'CO', radio: 'CO (cutoff)' },
  { short: 'BTN', radio: 'BTN (button)' },
  { short: 'SB', radio: 'SB (small blind)' },
] as const;
const SIZES = ['2', '2.5', '3'] as const;

const sentence = (page: Page) => page.getByText(/you raise about (\d+|under 1)% of hands/);
const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });

async function pickSeat(page: Page, radio: string): Promise<void> {
  await pickRadio(page, radio);
}

/** The size radios read "2 big blinds" for most seats; the small blind raises half a blind more. */
async function pickSize(page: Page, size: string, small: boolean): Promise<void> {
  const raiseTo = small ? String(Number(size) + 0.5) : size;
  await pickRadio(page, `${raiseTo} big blinds`, { exact: true });
}

async function openingPercent(page: Page): Promise<number> {
  const text = (await sentence(page).textContent()) ?? '';
  const match = /about (\d+)%/.exec(text);
  if (!match) throw new Error(`No percentage in "${text}"`);
  return Number(match[1]);
}

test('switching seat and raise size changes the opening percentage sentence', async ({ page }) => {
  await openRoute(page, 'learn');
  await expect(sentence(page)).toBeVisible();

  await pickSeat(page, 'UTG (under the gun)');
  await expect(sentence(page)).toContainText('From under the gun');
  const utg = await openingPercent(page);

  await pickSeat(page, 'BTN (button)');
  await expect(sentence(page)).toContainText('From the button');
  const btn = await openingPercent(page);
  expect(btn).toBeGreaterThan(utg);

  await pickSize(page, '2', false);
  const small = await openingPercent(page);
  await pickSize(page, '3', false);
  const big = await openingPercent(page);
  // A bigger raise never opens more hands.
  expect(big).toBeLessThanOrEqual(small);
  await expect(page.getByText('Raise size: 3 big blinds')).toBeVisible();
});

test('all five seats and three sizes show a chart', async ({ page }) => {
  await openRoute(page, 'learn');
  for (const seat of SEATS) {
    await pickSeat(page, seat.radio);
    for (const size of SIZES) {
      await pickSize(page, size, seat.short === 'SB');
      await expect(sentence(page), `${seat.short} at ${size}`).toBeVisible();
      await expect(grid(page).getByRole('button')).toHaveCount(169);
      await expect(page.getByText('Not available yet')).toHaveCount(0);
    }
  }
});

test('a hand opens a dialog that names it', async ({ page, isMobile }) => {
  await openRoute(page, 'learn');
  const cell = page.getByRole('button', { name: /^King Ten suited, / });
  if (isMobile) await cell.tap();
  else await cell.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'King Ten suited' })).toBeVisible();
  await expect(dialog).toContainText('KTs');
  await expect(dialog).toContainText('Combinations');

  if (isMobile) {
    await dialog.getByRole('button', { name: 'Close' }).tap();
    await expect(dialog).toBeHidden();
  } else {
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(cell).toBeFocused();
  }
});

test('arrow keys move through the grid, which is one tab stop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard behaviour is checked on desktop');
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
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('the exact percentages switch changes what the cells say', async ({ page }) => {
  await openRoute(page, 'learn');
  await chooseMixedView(page);
  const cell = grid(page).getByRole('button').first();
  const before = await cell.getAttribute('aria-label');
  expect(before).not.toMatch(/raise \d+%/);

  const toggle = page.getByRole('switch', { name: 'Show exact percentages' });
  await toggle.check();
  await expect(cell).toHaveAttribute('aria-label', /, raise (\d+%|under 1%)$/);
  await toggle.uncheck();
  await expect(cell).toHaveAttribute('aria-label', before ?? '');
});

test('the legend names two states in Simplified and three in Mixed', async ({ page }) => {
  await openRoute(page, 'learn');
  const legend = page.getByRole('list', { name: 'Legend' });
  await expect(legend).toContainText('Raise');
  await expect(legend).toContainText('Fold');
  await expect(legend).not.toContainText('Sometimes raise');
  await chooseMixedView(page);
  for (const label of ['Always raise', 'Sometimes raise', 'Fold']) {
    await expect(legend).toContainText(label);
  }
  await expect(page.getByRole('link', { name: 'How was this computed?' })).toHaveAttribute('href', '#/about');
});

test('the chosen seat and size survive a reload', async ({ page }) => {
  await openRoute(page, 'learn');
  await pickSeat(page, 'UTG (under the gun)');
  await pickSize(page, '3', false);
  await expect(page.getByText('Raise size: 3 big blinds')).toBeVisible();
  const before = await openingPercent(page);

  await freshLoad(page, '/#/learn');
  await expect(page.getByRole('radio', { name: 'UTG (under the gun)' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '3 big blinds', exact: true })).toBeChecked();
  expect(await openingPercent(page)).toBe(before);
  const stored = await page.evaluate(() => window.localStorage.getItem('opengto.learn.v1'));
  expect(JSON.parse(stored ?? '{}')).toMatchObject({ seat: 'UTG', openSizeBb: 3 });
});
