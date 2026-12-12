import { expect, test } from './fixtures';

// SUPPORT_ENABLED is false in this build, so nothing about support shows anywhere.
test('no support link in the footer and no support section on About', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Feedback on Discord (opens in a new tab)' })).toBeVisible();
  await expect(page.getByRole('link', { name: /support/i })).toHaveCount(0);
  await page.goto('/#/about');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Support the project' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /support/i })).toHaveCount(0);
});
