import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { lineStrip } from './helpers';
import { firstHeldAllin } from './vs-raise-data';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 2, name });
/** The card of the seat to act. There is only ever one. */
const actingGroup = (page: Page) => lineStrip(page).getByRole('group', { name: / to act, / });
const pick = (page: Page, name: RegExp | string) => actingGroup(page).getByRole('button', { name }).click();
const tiles = (page: Page) => page.getByRole('group', { name: /^Actions for / });
const pastCard = (page: Page, name: RegExp) => lineStrip(page).getByRole('button', { name });
const THREE_BET_LINE = '#/learn/library?t=6&s=2.5&a=f,f,r,r';
const CO_OPEN_3BET = 'Cutoff facing a re-raise from the button';

test('walks to a facing-a-three-bet chart and back', async ({ page }) => {
  await page.goto('/#/learn/library');
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeAttached();
  await expect(page).toHaveTitle(/^Any situation \|/);
  await expect(heading(page, 'Under the gun, first to act')).toBeVisible();
  await expect(grid(page)).toBeVisible();

  await pick(page, /^Fold/);
  await pick(page, /^Fold/);
  await expect(heading(page, 'Cutoff, first to act')).toBeVisible();
  await pick(page, /^Raise 2\.5bb/);
  await expect(heading(page, 'Button facing a raise from the cutoff')).toBeVisible();
  await expect(tiles(page)).toContainText('3-bet');

  await pick(page, /^3-bet 7\.5bb/);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  await expect(tiles(page)).toContainText('All-in');
  await expect(page).toHaveURL(/#\/learn\/library\?t=6&s=2\.5&a=f,f,r,r$/);

  await pastCard(page, /^Go back to CO raise 2\.5bb/).click();
  await expect(actingGroup(page)).toHaveAccessibleName(/^Cutoff to act/);
  await pick(page, /^Fold/);
  await expect(heading(page, 'Button, first to act')).toBeVisible();
  await expect(page).toHaveURL(/a=f,f,f$/);
  await expect(pastCard(page, /^Go back to UTG, HJ, CO fold/)).toBeVisible();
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
  await expect(pastCard(page, /^Go back to CO raise 2\.5bb/)).toBeVisible();
  await expect(pastCard(page, /^Go back to BTN 3-bet 7\.5bb/)).toBeVisible();
  await expect(actingGroup(page)).toHaveAccessibleName(/^Cutoff to act/);
});

test('changing an earlier seat drops the rest of the line and moves on to the next seat', async ({ page }) => {
  await page.goto(`/${THREE_BET_LINE}`);
  await pastCard(page, /^Go back to UTG, HJ fold/).click();
  await pick(page, /^Fold/);
  await expect(actingGroup(page)).toHaveAccessibleName(/^Hijack to act/);
  await pick(page, /^Raise 2\.5bb/);
  await expect(heading(page, 'Cutoff facing a raise from the hijack')).toBeVisible();
  await expect(page).toHaveURL(/a=f,r$/);
  await expect(actingGroup(page).getByRole('button').first()).toBeFocused();
});

test('seats still to come show as waiting, and the seat to act is the only one with choices', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f');
  await expect(lineStrip(page).getByText('CO, BTN, SB, BB wait')).toBeVisible();
  await expect(actingGroup(page)).toHaveAccessibleName(/^Hijack to act/);
  await expect(lineStrip(page).getByRole('group')).toHaveCount(1);
});

test('the line says what the pot is and what the seat to act faces', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  await expect(actingGroup(page)).toHaveAccessibleName('Button to act, 100bb behind');
  await expect(pastCard(page, /^Go back to CO raise 2\.5bb/)).toBeVisible();
  const spot = page.getByLabel('The spot');
  await expect(spot).toContainText('Pot');
  await expect(spot).toContainText('4bb');
  await expect(spot).toContainText('2.5bb');
});

test('nine players show the fourth seat to act and the seats waiting', async ({ page }) => {
  await page.goto('/#/learn/library?t=9&s=2.5&a=f,f,f');
  await expect(actingGroup(page)).toHaveAccessibleName(/^Lojack to act/);
  await expect(pastCard(page, /^Go back to UTG, UTG\+1, UTG\+2 fold/)).toBeVisible();
  await expect(lineStrip(page).getByText('HJ, CO, BTN, SB, BB wait')).toBeVisible();
  await expect(page.getByText(/^Cash 100bb · 9 players/)).toBeVisible();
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
  const spot = firstHeldAllin();
  await page.goto(`/#/learn/library?t=6&s=2.5&a=${spot.allinLine}`);
  await expect(heading(page, 'No chart for this spot yet')).toBeVisible();
  await expect(page.getByText(/still held for review/).first()).toBeVisible();
  await expect(page.getByText(spot.reason).first()).toBeVisible();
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

test('shows chart notes and the close decision key on opening and facing-a-raise charts', async ({ page }) => {
  for (const url of ['/#/learn/library?t=6&s=2.5', '/#/learn/library?t=6&s=2.5&a=f,f,r,f,f']) {
    await page.goto(url);
    await expect(page.getByRole('list', { name: 'Close decision key' })).toBeVisible();
    await expect(page.getByText(/small white dot in the corner of a cell/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Notes on this chart' })).toBeVisible();
  }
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

test('the line fits at phone width, and the action tiles are 44px touch targets', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await page.goto(`/${THREE_BET_LINE}`);
  await expect(heading(page, CO_OPEN_3BET)).toBeVisible();
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  const buttons = tiles(page).getByRole('button');
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  // The choices on the strip card are smaller, never below the 24px minimum for a touch target.
  for (const button of await actingGroup(page).getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(24);
});

test('the learn page links to the library', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('link', { name: 'Any situation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeVisible();
});
