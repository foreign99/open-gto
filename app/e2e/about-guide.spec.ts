import { expect, test } from './fixtures';
import { openRoute } from './helpers';

test('About renders its sections under one h1 and opens the benchmark', async ({ page }) => {
  await openRoute(page, 'about');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  for (const title of [
    'About these charts',
    'How to trust it',
    'The postflop explorer',
    'Licence and credits',
  ]) {
    await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
  }

  // The figures come from the solved flop library's manifest.
  const section = page.getByRole('region', { name: 'The postflop explorer' });
  for (const term of ['Match-ups', 'Flops', 'Accuracy target', 'What was solved']) {
    await expect(section.getByText(term, { exact: true })).toBeVisible();
  }
  await expect(section).not.toContainText('Checking figures');

  const summary = page.getByText('Engine benchmark', { exact: true });
  const details = page.locator('details', { has: summary });
  await expect(details).not.toHaveAttribute('open', '');
  await summary.click();
  await expect(details).toHaveAttribute('open', '');
  // Opening the disclosure must not add a second page title.
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

test('the Quick guide traps focus, closes on Escape and returns focus', async ({ page }) => {
  await openRoute(page, 'learn');
  const opener = page.getByRole('button', { name: 'Quick guide' });
  await opener.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Quick guide' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();

  for (let press = 0; press < 40; press += 1) {
    await page.keyboard.press(press % 7 === 6 ? 'Shift+Tab' : 'Tab');
    const inside = await page.evaluate(() => {
      const panel = document.querySelector('[role="dialog"]');
      return !!panel && panel.contains(document.activeElement);
    });
    expect(inside, `focus is inside the dialog after key press ${press + 1}`).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('the Quick guide closes with its Close button', async ({ page, isMobile }) => {
  await openRoute(page, 'landing');
  await page.getByRole('button', { name: 'Quick guide' }).click();
  const dialog = page.getByRole('dialog', { name: 'Quick guide' });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole('button', { name: 'Close' });
  if (isMobile) await close.tap();
  else await close.click();
  await expect(dialog).toBeHidden();
});
