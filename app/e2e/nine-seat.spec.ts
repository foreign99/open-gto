import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { freshLoad, openRoute } from './helpers';

const NEW_SEATS = [
  'UTG+1 (under the gun plus one)',
  'UTG+2 (under the gun plus two)',
  'LJ (lojack)',
] as const;

const sentence = (page: Page) => page.getByText(/you raise about (\d+|under 1)% of hands/);
const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });

/** Checks a radio by the start of its name: a seat's name can end with the share it raises. */
async function pick(page: Page, name: string): Promise<void> {
  await page.getByRole('radio', { name }).check({ force: true });
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
}

test('Learn shows a chart for every seat of the nine-player table', async ({ page }) => {
  await openRoute(page, 'learn');
  await expect(page.getByRole('radio', { name: 'LJ (lojack)' })).toHaveCount(0);

  await pick(page, '9 players');
  await expect(page.getByText('in a nine-player cash game')).toBeVisible();
  for (const seat of NEW_SEATS) {
    await pick(page, seat);
    await expect(sentence(page), seat).toBeVisible();
    await expect(grid(page).getByRole('button')).toHaveCount(169);
    await expect(page.getByText('Not available yet')).toHaveCount(0);
  }
  await expect(sentence(page)).toContainText('From the lojack');
  await expect(page.getByText('Five players are still to act behind you.')).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('the table size and a nine-player seat survive a reload, and six players falls back', async ({ page }) => {
  await openRoute(page, 'learn');
  await pick(page, '9 players');
  await pick(page, 'UTG+1 (under the gun plus one)');
  await expect(sentence(page)).toContainText('From under the gun plus one');

  await freshLoad(page, '/#/learn');
  await expect(page.getByRole('radio', { name: '9 players' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'UTG+1 (under the gun plus one)' })).toBeChecked();

  await pick(page, '6 players');
  await expect(page.getByRole('radio', { name: 'UTG+1 (under the gun plus one)' })).toHaveCount(0);
  await expect(sentence(page)).toContainText('From the cutoff');
});

test('the landing table switches to nine players', async ({ page }) => {
  await openRoute(page, 'landing');
  await pick(page, '9 players');
  await pick(page, 'LJ (lojack)');
  await expect(page.getByRole('group', { name: 'Opening chart for the lojack' }).getByRole('button')).toHaveCount(169);
  await expect(page.getByText('of hands raised from the lojack')).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('a nine-player drill deals a seat, grades the answer and keeps its own progress', async ({ page }) => {
  await openRoute(page, 'practise');
  await pick(page, '9 players');
  await pick(page, 'LJ (lojack)');
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();

  await expect(page.getByText('1 of 20')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Table with 9 seats\. Your seat: Lojack\. 3 players have folded/ })).toBeVisible();
  await expect(page.getByText('5 players still to act')).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByRole('button', { name: /^Raise/ }).click();
  await expect(page.locator('[data-grade]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Next/ })).toBeVisible();

  const stored = await page.evaluate(() => window.localStorage.getItem('opengto.progress.v1'));
  const buckets = Object.keys((JSON.parse(stored ?? '{}') as { buckets?: object }).buckets ?? {});
  expect(buckets).toEqual(['9max:LJ@2.5']);
});
