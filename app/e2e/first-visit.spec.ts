import { expect, test } from './fixtures';
import { expectOnRoute, freshLoad } from './helpers';

test('the plain address shows the landing page on the first visit and on later ones', async ({ page }) => {
    await page.goto('/');
  await expectOnRoute(page, 'landing');
  await expect(page.getByRole('link', { name: 'See the charts' })).toBeVisible();

  await page.getByRole('link', { name: 'Start practicing' }).click();
  await expect(page).toHaveURL(/#\/practice$/);
  await expectOnRoute(page, 'practice');

  // A new load with an empty hash opens the landing page again, not the mode used last.
  await freshLoad(page, '/');
  await expectOnRoute(page, 'landing');

  // The brand mark leads back to the landing page from a mode.
  await page.getByRole('link', { name: 'Start practicing' }).click();
  await expectOnRoute(page, 'practice');
  await page.getByRole('link', { name: 'GTO Libre home' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expectOnRoute(page, 'landing');
});

// The phone notice is shown here (not pre-dismissed), so storage really starts empty.
test.describe('empty storage', () => {
  test.use({ phoneNote: true });
  test('storage is empty at the start of each test', async ({ page }) => {
    await page.goto('/');
    await expectOnRoute(page, 'landing');
    expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
  });
});
