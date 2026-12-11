import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute, pickRadio } from './helpers';

const LIMITS_START = 'These ranges come from our own computer solve with simplified rules';
const BTN_3_NOTE = '65s shows as a fold while 54s and 76s are raised.';
const CLOSE_TEXT = 'Close decision: raising and folding are within 0.05 big blinds of each other';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });

async function openButtonAtThreeBlinds(page: Page): Promise<void> {
  await openRoute(page, 'learn');
  await pickRadio(page, 'BTN (button)');
  await pickRadio(page, '3 big blinds', { exact: true });
  await expect(page.getByText(/you raise about \d+% of hands/)).toContainText('From the button');
}

test('close hands carry a mark, a name and a legend, and the chart says what it is', async ({ page }) => {
  await openButtonAtThreeBlinds(page);

  const closeCells = grid(page).getByRole('button', { name: /close decision: raising and folding are within 0.05 big blinds of each other$/ });
  await expect(closeCells).toHaveCount(27);
  await expect(grid(page).locator('.hand-grid-close')).toHaveCount(27);
  await expect(grid(page).getByRole('button', { name: /^Six Five suited, fold, close decision/ })).toBeVisible();
  await expect(grid(page).getByRole('button', { name: /^Pair of Aces, always raise$/ })).toBeVisible();

  const legend = page.getByRole('list', { name: 'Close decision key' });
  await expect(legend).toContainText(CLOSE_TEXT);

  const notes = page.getByRole('region', { name: 'Notes on this chart' });
  await expect(notes).toContainText(LIMITS_START);
  await expect(notes).toContainText(BTN_3_NOTE);
});

test('the mark is readable: big enough, in the corner, clear of the hand name', async ({ page }) => {
  await openButtonAtThreeBlinds(page);
  const cell = grid(page).getByRole('button', { name: /^Six Five suited, fold, close decision/ });
  const cellBox = (await cell.boundingBox())!;
  const markBox = (await cell.locator('.hand-grid-close').boundingBox())!;
  expect(cellBox.width).toBeGreaterThanOrEqual(24);
  expect(markBox.width).toBeGreaterThanOrEqual(5);
  expect(markBox.x + markBox.width).toBeLessThanOrEqual(cellBox.x + cellBox.width);
  expect(markBox.y).toBeGreaterThanOrEqual(cellBox.y);
  const nameBox = (await cell.locator('.hand-grid-hand').boundingBox())!;
  // The mark sits above the first line of the name, not across it.
  expect(markBox.y + markBox.height).toBeLessThanOrEqual(nameBox.y + nameBox.height * 0.4);
});

test('a close hand opens with its EV gap and the close line', async ({ page, isMobile }) => {
  await openButtonAtThreeBlinds(page);
  const cell = grid(page).getByRole('button', { name: /^Six Five suited, fold, close decision/ });
  if (isMobile) await cell.tap();
  else await cell.click();

  const detail = page.viewportSize()!.width > 1280 ? page.getByRole('region', { name: 'Selected hand' }) : page.getByRole('dialog');
  await expect(detail).toContainText(`${CLOSE_TEXT}. Either choice is fine.`);
  await expect(detail).toContainText('Folding is worth 0.047 big blinds more than raising');
  await expect(detail).toContainText('The chart folds this hand, but only just.');
});

test('the About these charts link opens the page at that section, not at the top', async ({ page }) => {
  await openButtonAtThreeBlinds(page);
  await page.getByRole('region', { name: 'Notes on this chart' }).getByRole('link', { name: 'About these charts' }).click();
  await expect(page).toHaveURL(/#\/about$/);
  const heading = page.locator('#about-charts');
  await expect(heading).toBeFocused();
  // The page scrolls smoothly: wait for it to stop before reading where it ended up.
  await expect
    .poll(async () => {
      const before = await page.evaluate(() => window.scrollY);
      await page.waitForTimeout(150);
      return before === (await page.evaluate(() => window.scrollY));
    })
    .toBe(true);
  await expect(heading).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
});

test('the small blind chart marks its close hands too', async ({ page }) => {
  await openRoute(page, 'learn');
  await pickRadio(page, 'SB (small blind)');
  await pickRadio(page, '3.5 big blinds', { exact: true });
  await expect(page.getByRole('list', { name: 'Close decision key' })).toBeVisible();
  await expect(grid(page).locator('.hand-grid-close')).toHaveCount(11);
});

test('on desktop the grid stays large and beside the controls, not under them', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout only');
  await openButtonAtThreeBlinds(page);
  const controls = (await page.getByRole('region', { name: 'Chart settings' }).boundingBox())!;
  const box = (await grid(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(controls.x + controls.width);
  // The heading block now reserves room for the in-review note, so the grid is a little smaller at 1280x800.
  expect(box.width).toBeGreaterThanOrEqual(400);
});
