import { expect, test } from './fixtures';
import { openRoute } from './helpers';

test('after an answer the chart opens and closes, and the back arrow leaves the session', async ({ page }) => {
  await openRoute(page, 'practise');
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
  await page.getByRole('button', { name: /^Fold/ }).click();

  const seeChart = page.getByRole('button', { name: 'See the chart' });
  await seeChart.click();
  const chart = page.getByRole('dialog', { name: /^Raising first from / });
  await expect(chart).toBeVisible();
  await expect(chart.getByRole('grid')).toBeVisible();
  await expect(chart.getByText(/^Raise to /)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(chart).toBeHidden();
  await expect(seeChart).toBeFocused();
  await expect(page.getByText('You chose Fold.')).toBeVisible();

  await page.getByRole('button', { name: 'Leave this session' }).click();
  await expect(page.getByRole('button', { name: 'Start a 20 hand session' })).toBeVisible();
});
