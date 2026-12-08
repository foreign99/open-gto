import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute, visibleText } from './helpers';

const BANNED_TERMS = /\b(IP|OOP|SRP|3BP)\b|exploitability/i;
/** An action button is named like "Check, 54% of the time": the name includes the frequency. */
const CHECK_BUTTON = /^Check, \d+% of the time$/;
const decision = (page: Page) => page.getByRole('region', { name: 'Current decision' });

async function expectPlainWords(page: Page): Promise<void> {
  expect(await visibleText(page)).not.toMatch(BANNED_TERMS);
}

/** Clicks "Check" until the picker for the next card appears. Fails if it takes more than a few steps. */
async function checkDownTo(page: Page, picker: string): Promise<void> {
  const target = page.getByRole('region', { name: picker });
  for (let step = 0; step < 4 && !(await target.isVisible()); step += 1) {
    await decision(page).getByRole('button', { name: CHECK_BUTTON }).click();
  }
  await expect(target).toBeVisible();
}

/**
 * The spot list. On narrow screens it is collapsed behind a "Change spot" button, so open it
 * first. Spot buttons are the ones that carry aria-pressed; the toggle itself does not.
 */
async function spotButtons(page: Page): Promise<Locator> {
  // Wait until a spot is loaded and selected: before that the list is briefly shown in full.
  await expect(decision(page)).toBeVisible();
  const region = page.getByRole('region', { name: 'Solved spots' });
  const toggle = region.getByRole('button', { name: 'Change spot' });
  if (await toggle.isVisible()) await toggle.click();
  return region.locator('button[aria-pressed]');
}

test('Explore opens on a real decision in plain words', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(page.getByText('Preview', { exact: true })).toBeVisible();

  const spots = await spotButtons(page);
  await expect(spots).toHaveCount(2);
  await expect(spots.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(spots.first()).toContainText('Button raised, big blind called');
  await expect(spots.first()).toContainText('A♠ 7♦ 2♣');

  await expect(page.getByRole('heading', { name: 'Button to act' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hand groups', pressed: true })).toBeVisible();
  expect(await decision(page).getByRole('button').count()).toBeGreaterThan(1);
  await expect(decision(page).getByRole('button', { name: CHECK_BUTTON })).toBeVisible();
  await expectPlainWords(page);
});

test('stepping through the flop and turn reaches a river solved in the browser', async ({ page }) => {
  test.setTimeout(120_000);
  await openRoute(page, 'explore');
  await expect(page.getByRole('heading', { name: 'Button to act' })).toBeVisible();

  await checkDownTo(page, 'Pick the turn card');
  await expectPlainWords(page);
  await page.getByRole('region', { name: 'Pick the turn card' }).getByRole('button', { name: 'Nine of hearts', exact: true }).click();

  await expect(decision(page)).toBeVisible();
  await checkDownTo(page, 'Pick the river card');
  await page.getByRole('region', { name: 'Pick the river card' }).getByRole('button', { name: 'Four of diamonds', exact: true }).click();

  await expect(page.getByText(/This river was solved just now in your browser/)).toBeVisible({ timeout: 30_000 });
  await expect(decision(page)).toBeVisible();
  expect(await decision(page).getByRole('button').count()).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: /^River 4/ })).toBeVisible();
  await expectPlainWords(page);

  // The very start of the flop is the big blind's decision; the page opened one step later.
  await page.getByRole('button', { name: 'Start of the flop' }).click();
  await expect(page.getByRole('heading', { name: 'Big blind to act' })).toBeVisible();
  await expect(page.getByRole('button', { name: CHECK_BUTTON })).toBeVisible();
});

test('the second spot loads and the grid view has a legend', async ({ page }) => {
  await openRoute(page, 'explore');
  await (await spotButtons(page)).nth(1).click();
  const spots = await spotButtons(page);
  await expect(spots.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(spots.first()).toHaveAttribute('aria-pressed', 'false');
  await expect(spots.nth(1)).toContainText('K♠ Q♦ 8♣');
  await expect(decision(page)).toBeVisible();
  await expectPlainWords(page);

  await page.getByRole('button', { name: '13 by 13 grid' }).click();
  const legend = page.getByRole('region', { name: 'How to read the grid' });
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Lit cell');
  await expect(legend).toContainText('Dimmed cell');
  await expectPlainWords(page);

  await page.getByRole('button', { name: 'Hand groups' }).click();
  await expect(legend).toBeHidden();
});
