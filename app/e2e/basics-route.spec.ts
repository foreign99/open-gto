import { expect, test } from './fixtures';
import { expectOnRoute, openRoute } from './helpers';

test('the basics page has a heading, a page title and a link that works from the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard order is checked on the desktop project');
  await openRoute(page, 'basics');
  await expect(page).toHaveTitle('Start from the basics | GTO Libre Beta');

  const back = page.getByRole('link', { name: 'Back to the charts' });
  for (let presses = 0; presses < 30 && !(await back.evaluate((el) => el === document.activeElement)); presses += 1) {
    await page.keyboard.press('Tab');
  }
  await expect(back).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/learn$/);
  await expectOnRoute(page, 'learn');
});

test('the old page title comes back when the basics page is left', async ({ page }) => {
  await openRoute(page, 'learn');
  const before = await page.title();
  await page.evaluate(() => {
    window.location.hash = '/basics';
  });
  await expectOnRoute(page, 'basics');
  await page.evaluate(() => {
    window.location.hash = '/learn';
  });
  await expectOnRoute(page, 'learn');
  await expect(page).toHaveTitle(before);
});

test('a lesson address that does not exist goes to the list and leaves no history entry', async ({ page }) => {
  await openRoute(page, 'learn');
  await page.evaluate(() => {
    window.location.hash = '/basics/made-hands';
  });
  await expectOnRoute(page, 'basics');
  await expect(page).toHaveURL(/#\/basics$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/learn$/);
});

test('a trailing slash is tidied and the plain address still opens the landing page', async ({ page }) => {
  await page.goto('/#/basics/');
  await expectOnRoute(page, 'basics');
  await expect(page).toHaveURL(/#\/basics$/);
  await page.goto('about:blank');
  await page.goto('/');
  await expectOnRoute(page, 'landing');
});
