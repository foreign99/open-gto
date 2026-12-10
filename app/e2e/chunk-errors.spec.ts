import { expect, test } from '@playwright/test';

// These tests make a request fail on purpose, so the browser logs a failed load. They use the
// plain Playwright test, not the fixture that fails on console errors.

test('a screen chunk that does not load shows a message, and Try again loads it', async ({ page }) => {
  await page.route('**/VsRaiseLearnScreen*', (route) => route.abort());
  await page.goto('/#/learn/raise');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('This page did not load');
  await page.unroute('**/VsRaiseLearnScreen*');
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Charts after a raise' })).toBeVisible();
});

test('the spots chunk failing does not blank the app', async ({ page }) => {
  await page.route('**/SpotsScreen*', (route) => route.abort());
  await page.goto('/#/spots');
  await expect(page.getByRole('alert')).toContainText('This page did not load');
  await expect(page.getByRole('link', { name: 'About' }).first()).toBeVisible();
});

test('chart data that does not load shows the retry state on the practice screen', async ({ page }) => {
  await page.route('**/cash-6max-100bb-vs-raise-2.5*', (route) => route.abort());
  await page.goto('/#/practise/raise');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('The charts did not load');
  await page.unroute('**/cash-6max-100bb-vs-raise-2.5*');
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: /Start a 20 hand session/ })).toBeVisible();
});
