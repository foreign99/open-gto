import { expect, test } from './fixtures';
import { expectOnRoute } from './helpers';

const SIX = 'cash-100bb-6max-BB-vs-BTN-facing-open-2.5';

test.describe('old #/practise addresses', () => {
  test('#/practise opens Practice and the address bar shows #/practice', async ({ page }) => {
    await page.goto('/#/practise');
    await expect(page).toHaveURL(/#\/practice$/);
    await expectOnRoute(page, 'practice');
  });

  test('#/practise/raise keeps the facing-a-raise screen', async ({ page }) => {
    await page.goto('/#/practise/raise');
    await expect(page).toHaveURL(/#\/practice\/raise$/);
    await expectOnRoute(page, 'practice');
  });

  test('#/practise/spot/<chart id> keeps the one-spot drill', async ({ page }) => {
    await page.goto(`/#/practise/spot/${SIX}`);
    await expect(page).toHaveURL((url) => url.hash === `#/practice/spot/${SIX}`);
    await expect(page.locator('.sd-question')).toBeVisible();
  });

  test('a remembered Practice mode saved the old way still opens Practice from an empty address', async ({ page }) => {
    await page.goto('/#/about');
    await page.evaluate(() => window.localStorage.setItem('opengto.lastMode.v1', '/practise'));
    await page.goto('about:blank');
    await page.goto('/#');
    await expect(page).toHaveURL(/#\/practice$/);
    await expectOnRoute(page, 'practice');
  });

  test('the menu links to #/practice', async ({ page }) => {
    await page.goto('/#/learn');
    const link = page.getByRole('link', { name: 'Practice', exact: true }).first();
    await expect(link).toHaveAttribute('href', '#/practice');
  });
});
