import { expect, test } from './fixtures';
import { openRoute } from './helpers';

test('the footer link opens What\'s next with three headings in order and one h1', async ({ page }) => {
  await openRoute(page, 'about');
  await page.getByRole('contentinfo').getByRole('link', { name: "What's next" }).click();
  await expect(page).toHaveURL(/#\/next$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1, name: "What's next" })).toBeVisible();
  await expect(page).toHaveTitle(/^What's next \| /);

  const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(headings).toEqual(['Being worked on now', 'Planned next', 'Ideas for later']);
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(10);
  await expect(page.getByRole('link', { name: 'Feedback on Discord (opens in a new tab)' }).first()).toHaveAttribute('href', 'https://discord.gg/E9R2HHGKnS');
});

test('the About page links to What\'s next', async ({ page }) => {
  await openRoute(page, 'about');
  await page.getByRole('link', { name: "See what's next" }).click();
  await expect(page).toHaveURL(/#\/next$/);
});

test('search finds the page', async ({ page }) => {
  await openRoute(page, 'learn');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('next');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/next$/);
});
