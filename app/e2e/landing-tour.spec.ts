import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute, pickRadio } from './helpers';

const STEP_MS = 2800;

const seat = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name} `) });
const autoPlay = (page: Page) => page.getByRole('button', { name: 'Auto play' });

async function openBoard(page: Page): Promise<void> {
  await page.clock.install();
  await openRoute(page, 'landing');
  // The tour waits while the board is mostly off screen, as it is below the fold on a phone.
  await page
    .getByRole('region', { name: 'Pick a seat to see its chart' })
    .evaluate((board) => board.scrollIntoView({ block: 'start' }));
  await page.mouse.move(0, 0);
  await expect(seat(page, 'BTN')).toBeChecked();
}

test('the landing table steps through the seats until the visitor picks one', async ({ page }) => {
  await openBoard(page);
  await expect(autoPlay(page)).toHaveAttribute('aria-pressed', 'true');

  await page.clock.runFor(STEP_MS + 100);
  await expect(seat(page, 'SB')).toBeChecked();
  await page.clock.runFor(STEP_MS + 100);
  await expect(seat(page, 'UTG')).toBeChecked();
  await expect(page.getByRole('grid', { name: 'Opening chart for under the gun' })).toBeVisible();

  await pickRadio(page, 'CO (cutoff)');
  await expect(autoPlay(page)).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(0, 0);
  await page.clock.runFor(STEP_MS * 2);
  await expect(seat(page, 'CO')).toBeChecked();

  await autoPlay(page).click();
  await expect(autoPlay(page)).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(0, 0);
  await page.clock.runFor(STEP_MS + 100);
  await expect(seat(page, 'BTN')).toBeChecked();
});

test('the landing table stays put for visitors who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openBoard(page);
  await expect(autoPlay(page)).toHaveAttribute('aria-pressed', 'false');
  await page.clock.runFor(STEP_MS * 2);
  await expect(seat(page, 'BTN')).toBeChecked();
});
