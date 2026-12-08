import { CHARTS_ARE_PLACEHOLDERS } from './chart-status';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

// Runs against the production preview, which refuses to drill on placeholder charts.
test.skip(!CHARTS_ARE_PLACEHOLDERS, 'the charts are real, so the drill tests cover the preview build');

test('Practise refuses to start on placeholder charts', async ({ page }) => {
  await openRoute(page, 'practise');
  await expect(
    page.getByText('Drills are switched off in this build because the charts are placeholders.'),
  ).toBeVisible();
  await expect(page.getByText('Placeholder charts.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Start a 20 hand session/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Raise/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Fold/ })).toHaveCount(0);
  // The table size can still be changed, but no seat or raise size is on offer.
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: '6 players' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '9 players' })).toBeVisible();
});

test('Learn says the charts are placeholders', async ({ page }) => {
  await openRoute(page, 'learn');
  await expect(page.getByText('Placeholder charts.')).toBeVisible();
  await expect(page.getByRole('grid', { name: 'Starting hands, 13 by 13' }).getByRole('button')).toHaveCount(169);
});

test('the landing page says the charts are placeholders', async ({ page }) => {
  await openRoute(page, 'landing');
  await expect(page.getByText(/^Placeholder charts\./).first()).toBeVisible();
});

test('a stored session never reaches the drill in this build', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('opengto.drillSetup.v1', JSON.stringify({ seat: 'CO', openSizeBb: 2.5 }));
  });
  await openRoute(page, 'practise');
  await expect(page.getByRole('button', { name: /^Raise/ })).toHaveCount(0);
});
