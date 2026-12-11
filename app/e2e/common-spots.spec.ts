import type { Locator, Page } from '@playwright/test';
import type { CommonSpotsContent, Spot } from '@schema/spots.types';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

const spotsFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('../src/content/spots/common-spots.json', import.meta.url)), 'utf8'),
) as CommonSpotsContent;

const ORDER = ['ak-top-pair', 'ak-misses-dry-flop', 'pair-under-the-board', 'straight-draw-as-raiser', 'middle-pair-facing-bet', 'flush-draw-facing-bet', 'top-pair-on-the-turn', 'middle-pair-facing-turn-bet'];
const PROGRESS_KEY = 'opengto.spots.v1';

function spot(id: string): Spot {
  const found = spotsFile.spots.find((entry) => entry.id === id);
  if (!found) throw new Error(`no spot ${id}`);
  return found;
}

async function openSpot(page: Page, id: string): Promise<void> {
  await page.goto(`/#/spots/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: /^Spot \d of 8$/ })).toBeVisible();
}

/** Picks an answer the way a person does: tap its row. */
async function tapAnswer(page: Page, name: string | RegExp): Promise<void> {
  const radio = page.getByRole('radio', { name });
  await page.locator('label').filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

function reveal(page: Page): Locator {
  return page.locator('section.spot-reveal');
}

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

test('the list shows eight spots in three groups, in the learner order', async ({ page }) => {
  await page.goto('/#/spots');
  await expect(page.getByRole('heading', { level: 1, name: 'Common spots' })).toBeVisible();
  const groups = page.locator('section.spots-group');
  await expect(groups).toHaveCount(3);
  await expect(groups.locator('h2')).toHaveText(['You raised: bet or check the flop', 'Big blind facing a flop bet', 'The turn']);
  await expect(groups.nth(0).locator('a.spot-card')).toHaveCount(4);
  await expect(groups.nth(1).locator('a.spot-card')).toHaveCount(2);
  await expect(groups.nth(2).locator('a.spot-card')).toHaveCount(2);
  const hrefs = await page.locator('a.spot-card').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs).toEqual(ORDER.map((id) => `#/spots/${id}`));
  await expect(page.locator('a.spot-card').first()).toContainText(spot('ak-top-pair').title);
  await expect(page.locator('a.spot-card').first()).toContainText('Not done');
});

test('answering by tap shows the reveal with the content headline frequency, and the board sits above the question', async ({ page }) => {
  const entry = spot('ak-top-pair');
  await openSpot(page, entry.id);
  const board = await page.getByRole('img', { name: /^Board: / }).first().boundingBox();
  const question = await page.getByRole('heading', { name: entry.question.ask }).boundingBox();
  expect(board && question && board.y + board.height <= question.y, 'the board is above the question').toBe(true);
  // The title is the answer, so it is not on the page before the pick.
  await expect(page.getByText(entry.title)).toHaveCount(0);

  await expect(page.getByRole('button', { name: 'Show the answer' })).toBeDisabled();
  await tapAnswer(page, /^Bet a third of the pot/);
  await page.getByRole('button', { name: 'Show the answer' }).click();

  await expect(reveal(page)).toBeFocused();
  await expect(reveal(page).getByRole('heading', { name: entry.title })).toBeVisible();
  const top = Math.round(100 * entry.answer.freq.main[entry.answer.mostFrequent]);
  await expect(reveal(page).getByRole('img', { name: new RegExp(`Bet a third of the pot \\(1\\.8 bb\\) ${top}%`) })).toBeVisible();
  await expect(reveal(page)).toContainText('What the solve does most');
  await expect(reveal(page)).toContainText('You picked bet a third of the pot.');
  await expect(reveal(page)).toContainText('Value gap');
  await expect(reveal(page)).toContainText(entry.explanation.text.slice(0, 40).replace(/[♠♥♦♣]/g, ''));
});

test('answering by keyboard: a number picks, Enter confirms, and a rare pick is graded rarely played', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard path, checked on desktop');
  const entry = spot('straight-draw-as-raiser');
  await openSpot(page, entry.id);
  await page.keyboard.press('1');
  await expect(page.getByRole('radio', { name: 'Check' })).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(reveal(page)).toBeFocused();
  await expect(reveal(page)).toContainText('Rarely played');
  await expect(reveal(page)).toContainText('The solve plays it 1% of the time');
  // Never "either choice is fine" for an action played under a quarter of the time.
  await expect(reveal(page)).not.toContainText(/either choice|close spot/i);
});

test('an action the solve plays at least a quarter of the time is also played', async ({ page }) => {
  const entry = spot('flush-draw-facing-bet');
  await openSpot(page, entry.id);
  await tapAnswer(page, /^Raise to 4\.6 bb/);
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(reveal(page)).toContainText('Also played');
  await expect(reveal(page)).toContainText('This is a close spot');
});

test('a variation swaps the board and the numbers in place', async ({ page }) => {
  const entry = spot('ak-top-pair');
  await openSpot(page, entry.id);
  await expect(page.getByRole('tab', { name: 'Wet flop' })).toHaveCount(0);
  await tapAnswer(page, /^Check/);
  await page.getByRole('button', { name: 'Show the answer' }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('img', { name: 'Board: king of spades, nine of spades, eight of diamonds' })).toBeVisible();
  await expect(panel.getByRole('img', { name: /Bet a third of the pot \(1\.8 bb\) 57%/ })).toBeVisible();
  await expect(panel).toContainText('this is a close decision');
});

test('the second spot variation tab can be reached by the arrow keys', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard path, checked on desktop');
  const entry = spot('ak-misses-dry-flop');
  await openSpot(page, entry.id);
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect(reveal(page)).toBeFocused();
  await page.getByRole('tab', { name: 'Wet flop' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Tighter raiser' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('under the gun');
});

test('progress survives a reload', async ({ page }) => {
  await page.goto('/#/spots');
  await expect(page.locator('a.spot-card:has(.spot-card-done)')).toHaveCount(0);
  await openSpot(page, 'pair-under-the-board');
  await tapAnswer(page, /^Bet a third of the pot/);
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(reveal(page)).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toContain('pair-under-the-board');
  await page.goto('about:blank');
  await page.goto('/#/spots');
  const done = page.locator('a.spot-card:has(.spot-card-done)');
  await expect(done).toHaveCount(1);
  await expect(done).toHaveAttribute('href', '#/spots/pair-under-the-board');
  await expect(page.getByRole('status')).toContainText('1 of 8 done');
});

test('a held row shows only as a sentence inside spot 7, and spot 7 has no tab for it', async ({ page }) => {
  await openSpot(page, 'top-pair-on-the-turn');
  await tapAnswer(page, /^Check/);
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'The 2♦ turn instead' })).toBeVisible();
  await expect(page.getByRole('link', { name: /blank/i })).toHaveCount(0);
});

test('previous and next move through the learner order', async ({ page }) => {
  await openSpot(page, 'ak-top-pair');
  await expect(page.getByRole('link', { name: 'Previous spot' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Next spot' }).click();
  await expect(page).toHaveURL(/#\/spots\/ak-misses-dry-flop$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Spot 2 of 8');
  await page.getByRole('link', { name: 'Previous spot' }).click();
  await expect(page).toHaveURL(/#\/spots\/ak-top-pair$/);
});

test('an unknown spot goes back to the list', async ({ page }) => {
  await page.goto('/#/spots/no-such-spot');
  await expect(page.getByRole('heading', { level: 1, name: 'Common spots' })).toBeVisible();
  await expect(page).toHaveURL(/#\/spots$/);
});

for (const width of [390, 360]) {
  test(`no sideways scroll and touch targets of 40 px at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#/spots');
    await expect(page.getByRole('heading', { level: 1, name: 'Common spots' })).toBeVisible();
    await expectNoSidewaysScroll(page, 'list');
    for (const id of ORDER) {
      await openSpot(page, id);
      await expectNoSidewaysScroll(page, `${id}, question`);
      for (const target of [page.getByRole('radio').first(), page.getByRole('button', { name: 'Show the answer' })]) {
        const box = await (target.locator('xpath=ancestor-or-self::*[self::label or self::button][1]')).boundingBox();
        expect(box?.height ?? 0, `${id} touch target`).toBeGreaterThanOrEqual(40);
      }
      await page.getByRole('radio').first().locator('xpath=ancestor::label').click();
      await page.getByRole('button', { name: 'Show the answer' }).click();
      await expect(reveal(page)).toBeVisible();
      await expectNoSidewaysScroll(page, `${id}, answer`);
      const tabs = page.getByRole('tab');
      for (let index = 0; index < (await tabs.count()); index += 1) {
        await tabs.nth(index).click();
        const box = await tabs.nth(index).boundingBox();
        expect(box?.height ?? 0, `${id} tab`).toBeGreaterThanOrEqual(40);
        await expectNoSidewaysScroll(page, `${id}, variation ${index + 1}`);
      }
    }
  });
}

test('the search palette and the Learn screen both lead to the common spots', async ({ page, isMobile }) => {
  await page.goto('/#/learn');
  await page.getByRole('link', { name: 'Common spots' }).first().click();
  await expect(page).toHaveURL(/#\/spots$/);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('combobox').fill('common spots');
  await expect(page.getByRole('option', { name: /Common spots: situations after the flop/ })).toBeVisible();
  await page.keyboard.press('Escape');
  const nav = page.getByRole('navigation', { name: isMobile ? 'Modes' : 'Main' });
  await expect(nav.getByRole('link', { name: 'Learn', exact: true })).toHaveAttribute('aria-current', 'page');
});
