import { expect, test } from './fixtures';
import { openSetupMenu } from './helpers';

test.skip(({ isMobile }) => !isMobile, 'The menu closes by itself on a phone only');

test('the Change menu closes once a choice is made in it', async ({ page }) => {
  await page.goto('/#/learn');
  await openSetupMenu(page, 'Change');
  const settings = page.getByRole('group', { name: 'Table settings' });
  await expect(settings).toBeVisible();
  await page.locator('label').filter({ has: page.getByRole('radio', { name: '9 players', exact: true }) }).click();
  await expect(settings).toBeHidden();
  await expect(page.locator('.of-chip')).toContainText('9 players');
});
