import { expect, test } from './fixtures';
import { expectOnRoute, freshLoad } from './helpers';

test('first visit shows the landing page, then the last mode is reopened', async ({ page }) => {
    await page.goto('/');
  await expectOnRoute(page, 'landing');
  await expect(page.getByRole('link', { name: 'See the charts' })).toBeVisible();

  await page.getByRole('link', { name: 'Start practising' }).click();
  await expect(page).toHaveURL(/#\/practise$/);
  await expectOnRoute(page, 'practise');

  // A new load with an empty hash opens the mode used last.
  await freshLoad(page, '/');
  await expectOnRoute(page, 'practise');

  // The brand mark leads back to the landing page.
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
