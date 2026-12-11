import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 2, name });
const pick = (page: Page, name: RegExp | string) => page.getByRole('group', { name: /to act$/ }).getByRole('button', { name }).click();
/** Chart rows (the column header counts as one) that end above `viewHeight`. */
const visibleChartRows = (page: Page, viewHeight: number) =>
  page.evaluate((limit) => [...document.querySelectorAll('[role=grid] [role=row]')].filter((r) => r.getBoundingClientRect().bottom <= limit).length, viewHeight);
const THREE_BET_LINE = '#/learn/library?t=6&s=2.5&a=f,f,r,r';
const CO_OPEN_3BET = 'Cutoff raised to 2.5bb and the button re-raised to 7.5bb. Cutoff to act.';

test('walks to a facing-a-three-bet chart and back', async ({ page }) => {
  await page.goto('/#/learn/library');
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeVisible();
  await expect(page).toHaveTitle(/^Any situation \|/);
  await expect(heading(page, 'Under the gun to act.')).toBeVisible();
  await expect(grid(page)).toBeVisible();

  await pick(page, /^Fold \d+\.\d%$/);
  await pick(page, /^Fold /);
  await expect(heading(page, 'Folded to the cutoff. Cutoff to act.')).toBeVisible();
  await pick(page, /^Raise to 2\.5bb \d+\.\d%$/);
  await expect(heading(page, 'Cutoff raised to 2.5bb. Button to act.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Legend', exact: true })).toContainText('Three-bet to 7.5bb');

  await pick(page, /^Three-bet to 7.5bb /);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Legend', exact: true })).toContainText('All-in 100bb');
  await expect(page).toHaveURL(/#\/learn\/library\?t=6&s=2\.5&a=f,f,r,r$/);

  // The opener's first step is folded to what it chose; opening it shows the other actions.
  const toggle = page.getByRole('button', { name: /^Raised to 2.5bb/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  const opening = page.getByRole('group', { name: 'Cutoff, opening' });
  await expect(opening.getByRole('button', { name: /^Raise to 2\.5bb/ })).toHaveAttribute('aria-pressed', 'true');
  await opening.getByRole('button', { name: /^Fold / }).click();
  await expect(heading(page, 'Folded to the button. Button to act.')).toBeVisible();
  await expect(page).toHaveURL(/a=f,f,f$/);
  await expect(page.getByRole('group', { name: 'Cutoff' }).getByRole('button', { name: /^Fold / })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Button to act' }).getByRole('button').first()).toBeFocused();

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(heading(page, 'Under the gun to act.')).toBeVisible();
  await expect(page).toHaveURL(/s=2\.5$/);
});

test('a linked line opens and survives a reload', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await page.reload();
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Raised to 2\.5bb/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Cutoff to act' })).toBeVisible();
});

test('changing an earlier seat drops the rest of the line and moves on to the next seat', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  await page.getByRole('group', { name: 'Hijack' }).getByRole('button', { name: /^Raise to 2\.5bb/ }).click();
  await expect(heading(page, 'Hijack raised to 2.5bb. Cutoff to act.')).toBeVisible();
  await expect(page).toHaveURL(/a=f,r$/);
  await expect(page.getByRole('group', { name: 'Cutoff to act' }).getByRole('button').first()).toBeFocused();
});

test('seat boxes show seats still to come as waiting and folded blinds as folds', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  const boxes = page.locator('.pw-box');
  await expect(boxes).toHaveCount(6);
  await expect(boxes.nth(5)).toContainText('Folds');
  await expect(boxes.nth(5).getByRole('button')).toHaveCount(0);
  await page.goto('/#/learn/library?t=6&s=2.5&a=f');
  await expect(boxes.nth(2)).toContainText('Waiting');
  await expect(boxes.nth(2).getByRole('button')).toHaveCount(0);
  await expect(boxes.nth(1)).toHaveAttribute('data-status', 'acting');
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

test('nine players show nine seat boxes and the fourth seat to act', async ({ page }) => {
  await page.goto('/#/learn/library?t=9&s=2.5&a=f,f,f');
  await expect(page.locator('.pw-box')).toHaveCount(9);
  await expect(page.locator('.pw-box').nth(3)).toHaveAttribute('data-status', 'acting');
  await expect(page.getByRole('img', { name: /^9 players/ })).toBeVisible();
});

test('on a wide screen the table and the seat list are on the left and the grid in the middle', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  const table = (await page.locator('.walk-table').boundingBox())!;
  const row = (await page.locator('.pw-row').boundingBox())!;
  const chart = (await grid(page).boundingBox())!;
  expect(row.x + row.width).toBeLessThanOrEqual(chart.x);
  const scrolling = (await page.locator('.pf-side-scroll').boundingBox())!;
  expect(table.x + table.width).toBeLessThanOrEqual(chart.x);
  expect(table.y + table.height).toBeLessThanOrEqual(scrolling.y);
  expect(table.width).toBeGreaterThanOrEqual(200);
  expect(await visibleChartRows(page, 900)).toBeGreaterThanOrEqual(13);
});

test('at 1280 the table and the seat list are on the left, beside the grid', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  const table = (await page.locator('.walk-table').boundingBox())!;
  const row = (await page.locator('.pw-row').boundingBox())!;
  const chart = (await grid(page).boundingBox())!;
  expect(row.x + row.width).toBeLessThanOrEqual(chart.x);
  expect(table.x + table.width).toBeLessThanOrEqual(chart.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await visibleChartRows(page, 800)).toBeGreaterThanOrEqual(13);
});

test('on a narrower screen the table and the seat list are above the grid', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(`/${THREE_BET_LINE}`);
  const row = (await page.locator('.pw-row').boundingBox())!;
  const table = (await page.locator('.walk-table').boundingBox())!;
  const chart = (await grid(page).boundingBox())!;
  expect(table.y + table.height).toBeLessThanOrEqual(row.y);
  expect(chart.y).toBeGreaterThanOrEqual(row.y + row.height);
});

test('seats still to come are one line, the seat to act is taller, and every action is a small button', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  await expect(page.locator('.pw-box')).toHaveCount(6);
  const heights = await page.locator('.pw-box').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
  expect(heights[5]).toBeLessThan(36);
  expect(heights[3]).toBeGreaterThan(heights[5]);
  const open = page.getByRole('group', { name: 'Under the gun' }).getByRole('button');
  for (const button of await open.all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeLessThanOrEqual(40);
  }
});

test('a line the data cannot follow falls back to its longest valid prefix', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,c,r');
  await expect(heading(page, 'Folded to the cutoff. Cutoff to act.')).toBeVisible();
  await expect(page).toHaveURL(/a=f,f$/);
  await page.goto('/#/learn/library?t=9&s=2&a=f,r');
  await expect(heading(page, 'Folded to under the gun plus one. Under the gun plus one to act.')).toBeVisible();
});

test('a held chart shows why in place of the grid', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=r,f,f,f,f,r');
  await expect(heading(page, 'Under the gun raised to 2.5bb and the big blind re-raised to 10bb. Under the gun to act.')).toBeVisible();
  await expect(page.getByText('This chart is held back and is not shown yet.')).toBeVisible();
  await expect(page.getByText(/^Held because the solve folds A8s here but calls with the weaker A6s/)).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
  await expect(page.getByRole('group', { name: /to act$/ }).getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Under the gun to act' })).toContainText('Chart held back.');
});

test('the small blind raise leads through a big blind step with no chart to the re-raise chart', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,f,f');
  await pick(page, /^Raise to 3bb /);
  await expect(heading(page, 'Small blind raised to 3bb. Big blind to act.')).toBeVisible();
  await expect(page.getByText(/^Not solved yet\. There is no chart for the big blind facing a raise from the small blind/)).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
  const reRaise = page.getByRole('group', { name: /to act$/ }).getByRole('button');
  await expect(reRaise).toHaveCount(1);
  await expect(reRaise).toHaveAccessibleName('Re-raise to 9bb');
  await expect(reRaise).toBeFocused();
  await reRaise.click();
  await expect(heading(page, 'Small blind raised to 3bb and the big blind re-raised to 9bb. Small blind to act.')).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await expect(page).toHaveURL(/a=f,f,f,f,r,r$/);
});

test('pressing a greyed action shows and announces why', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=r');
  // A tap without focus, as on iOS Safari. Playwright will not click an aria-disabled button.
  await page.getByRole('button', { name: /^Call 2\.5bb / }).dispatchEvent('click');
  await expect(page.locator('.pw-hint')).toHaveText(/^Not solved yet\. The data has no chart for a call/);
  await expect(page.locator('.pw-row p[role="status"]')).toHaveText(/^Not solved yet\. The data has no chart for a call/);
  await expect(heading(page, 'Under the gun raised to 2.5bb. Hijack to act.')).toBeVisible();
});

test('a greyed action says why on focus', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=r');
  const call = page.getByRole('button', { name: /^Call 2\.5bb / });
  await expect(call).toHaveAttribute('aria-disabled', 'true');
  await call.focus();
  await expect(page.getByText(/^Not solved yet\. The data has no chart for a call/).first()).toBeVisible();
  await call.press('Enter');
  await expect(heading(page, 'Under the gun raised to 2.5bb. Hijack to act.')).toBeVisible();
});

test('a whole line works from the keyboard and announces each step', async ({ page }) => {
  await page.goto('/#/learn/library');
  const live = page.locator('p.sr-only[aria-live="polite"]');
  const first = page.getByRole('group', { name: /to act$/ }).getByRole('button').first();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(first).toBeFocused();
  await expect(live).toHaveText('Folded to the hijack. Hijack to act.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(live).toHaveText('Folded to the button. Button to act.');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('group', { name: /to act$/ }).getByRole('button', { name: /^Raise to 2\.5bb / })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(live).toHaveText('Button raised to 2.5bb. Small blind to act.');
  await expect(first).toBeFocused();
});

test('the line fits at phone width', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  const list = page.locator('.pw-row');
  expect((await list.boundingBox())!.width).toBeLessThanOrEqual(innerWidth);
  const buttons = page.getByRole('group', { name: 'Cutoff to act' }).getByRole('button');
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const acting = (await page.locator('.pw-box[data-acting]').boundingBox())!;
  const bounds = (await list.boundingBox())!;
  expect(acting.x).toBeGreaterThanOrEqual(bounds.x - 1);
  expect(acting.x + acting.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
  const small = (await page.locator('.walk-table').boundingBox())!;
  expect(small.width).toBeLessThanOrEqual(innerWidth);

});

test('the learn page links to the library', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('link', { name: 'Any situation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeVisible();
});
