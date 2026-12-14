import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 2, name });
const actingGroup = (page: Page) => page.locator('.hp-seat[data-acting] [role="group"]').last();
const pick = (page: Page, name: RegExp | string) => actingGroup(page).getByRole('button', { name }).click();
const THREE_BET_LINE = '#/learn/library?t=6&s=2.5&a=f,f,r,r';
const CO_OPEN_3BET = 'Cutoff facing a re-raise from the button';

test('walks to a facing-a-three-bet chart and back', async ({ page }) => {
  await page.goto('/#/learn/library');
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeVisible();
  await expect(page).toHaveTitle(/^Any situation \|/);
  await expect(heading(page, 'Under the gun, first to act')).toBeVisible();
  await expect(grid(page)).toBeVisible();

  await pick(page, /^Fold/);
  await pick(page, /^Fold/);
  await expect(heading(page, 'Cutoff, first to act')).toBeVisible();
  await pick(page, /^Raise 2\.5bb/);
  await expect(heading(page, 'Button facing a raise from the cutoff')).toBeVisible();
  await expect(page.locator('.hp-totals-list')).toContainText('3-bet');

  await pick(page, /^3-bet 7\.5bb/);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await expect(page.locator('.hp-totals-list')).toContainText('All-in');
  await expect(page).toHaveURL(/#\/learn\/library\?t=6&s=2\.5&a=f,f,r,r$/);

  const opening = page.getByRole('group', { name: 'Cutoff, opening' });
  await expect(opening.getByRole('button', { name: /^Raise 2\.5bb/ })).toHaveAttribute('aria-pressed', 'true');
  await opening.getByRole('button', { name: /^Fold/ }).click();
  await expect(heading(page, 'Button, first to act')).toBeVisible();
  await expect(page).toHaveURL(/a=f,f,f$/);
  await expect(page.getByRole('group', { name: 'Cutoff' }).getByRole('button', { name: /^Fold/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(actingGroup(page).getByRole('button').first()).toBeFocused();

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(heading(page, 'Under the gun, first to act')).toBeVisible();
  await expect(page).toHaveURL(/s=2\.5$/);
});

test('a linked line opens and survives a reload', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await page.reload();
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Cutoff, opening' }).getByRole('button', { name: /^Raise 2\.5bb/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Cutoff, facing the three-bet' })).toBeVisible();
});

test('changing an earlier seat drops the rest of the line and moves on to the next seat', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  await page.getByRole('group', { name: 'Hijack' }).getByRole('button', { name: /^Raise 2\.5bb/ }).click();
  await expect(heading(page, 'Cutoff facing a raise from the hijack')).toBeVisible();
  await expect(page).toHaveURL(/a=f,r$/);
  await expect(actingGroup(page).getByRole('button').first()).toBeFocused();
});

test('seat rows show seats still to come as waiting and folded blinds after a three-bet', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  const seats = page.locator('.hp-seat');
  await expect(seats).toHaveCount(6);
  await expect(seats.nth(5)).toContainText('Cold four-bet spot. Planned. Folds for now.');
  await expect(seats.nth(5).getByRole('button')).toHaveCount(0);
  await page.goto('/#/learn/library?t=6&s=2.5&a=f');
  await expect(seats.nth(2)).toContainText('Waiting');
  await expect(seats.nth(2).getByRole('button')).toHaveCount(0);
  await expect(seats.nth(1)).toHaveAttribute('data-acting', '');
});

test('the table mirrors the line in words and in the picture', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  const table = page.getByRole('img', { name: /^6 players/ });
  await expect(table).toHaveAccessibleName(/Cutoff: raised to 2\.5 big blinds, 2\.5 big blinds in front, 97\.5 big blinds behind\./);
  await expect(table).toHaveAccessibleName(/Pot 4 big blinds\. Button is to act\.$/);
  await expect(table.locator('.walk-pot')).toHaveText('4bb');
  await expect(table.locator('.walk-bet')).toHaveText(['2.5bb', '0.5bb', '1bb']);
  await expect(table.locator('.seat-table-dealer')).toHaveCount(1);
  await expect(table.locator('.walk-seat[data-acting]')).toHaveCount(1);
  await expect(table.locator('.walk-seat[data-state="folded"]')).toHaveCount(2);
});

test('nine players show nine seat rows and the fourth seat to act', async ({ page }) => {
  await page.goto('/#/learn/library?t=9&s=2.5&a=f,f,f');
  await expect(page.locator('.hp-seat')).toHaveCount(9);
  await expect(page.locator('.hp-seat').nth(3)).toHaveAttribute('data-acting', '');
  await expect(page.getByRole('img', { name: /^9 players/ })).toBeVisible();
});

test('a line the data cannot follow falls back to its longest valid prefix', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,c,r');
  await expect(heading(page, 'Cutoff, first to act')).toBeVisible();
  await expect(page).toHaveURL(/a=f,f$/);
  await page.goto('/#/learn/library?t=9&s=2&a=f,r');
  await expect(heading(page, 'No chart for this spot yet')).toBeVisible();
  await expect(page.getByText(/At nine players only the opening charts are solved/).first()).toBeVisible();
});

test('a held chart shows why in place of the grid', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=r,f,f,f,f,r,a');
  await expect(heading(page, 'No chart for this spot yet')).toBeVisible();
  await expect(page.getByText(/still held for review/).first()).toBeVisible();
  await expect(page.getByText(/Held because four-bet pots are simplified/).first()).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
});

test('browser back and forward move between navigated lines', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  await expect(heading(page, 'Button facing a raise from the cutoff')).toBeVisible();
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await page.goBack();
  await expect(heading(page, 'Button facing a raise from the cutoff')).toBeVisible();
  await page.goForward();
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
});

test('shows chart notes and close decision legend on opening and facing-a-raise charts', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5');
  await expect(page.getByRole('list', { name: 'Close decision key' })).toBeVisible();
  await expect(page.getByText(/small white dot in the corner of a cell/)).toBeVisible();
  await page.locator('summary.hp-notes-toggle').click();
  await expect(page.getByRole('region', { name: 'Notes on this chart' })).toBeVisible();

  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r,f,f');
  await expect(page.getByRole('list', { name: 'Close decision key' })).toBeVisible();
  await expect(page.getByText(/small white dot in the corner of a cell/)).toBeVisible();
  await page.locator('summary.hp-notes-toggle').click();
  await expect(page.getByRole('region', { name: 'Notes on this chart' })).toBeVisible();
});

test('the small blind raise leads to the big blind chart and on to the re-raise chart', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,f,f');
  await pick(page, /^Raise 3bb/);
  await expect(heading(page, 'Big blind facing a raise from the small blind')).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await pick(page, /^3-bet 9bb/);
  await expect(heading(page, 'Small blind facing a re-raise from the big blind')).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await expect(page).toHaveURL(/a=f,f,f,f,r,r$/);
});

test('a whole line works from the keyboard and announces each step', async ({ page }) => {
  await page.goto('/#/learn/library');
  const live = page.locator('p.sr-only[aria-live="polite"]');
  const first = () => actingGroup(page).getByRole('button').first();
  await first().focus();
  await page.keyboard.press('Enter');
  await expect(first()).toBeFocused();
  await expect(live).toContainText('Hijack to act.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Button to act.');
  await page.keyboard.press('Tab');
  await expect(actingGroup(page).getByRole('button', { name: /^Raise 2\.5bb/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Small blind to act.');
  await expect(first()).toBeFocused();
});

test('the line fits at phone width with 44px touch targets', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  const buttons = actingGroup(page).getByRole('button');
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
});

test('the learn page links to the library', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('link', { name: 'Any situation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeVisible();
});
