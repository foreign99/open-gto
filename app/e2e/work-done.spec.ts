import { expect, test } from './fixtures';
import { openRoute } from './helpers';

test('the work page has one h1, five step sections and the note', async ({ page }) => {
  await openRoute(page, 'work');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1, name: 'The work behind a chart' })).toBeVisible();
  await expect(page).toHaveTitle(/^The work behind a chart \| /);
  const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(headings).toEqual([
    'One six-player tree',
    'The nine-player tree',
    'All four final solves together',
    'After the first three cards',
    'What you see',
    'What these numbers include',
  ]);
});

test('the numbers are on the page and readable as text', async ({ page }) => {
  await openRoute(page, 'work');
  const six = page.getByRole('region', { name: 'One six-player tree' });
  for (const text of ['8,927', '169', '1,508,663', '10,000 to 20,000']) await expect(six).toContainText(text);
  await expect(six.getByRole('listitem').nth(1)).toContainText('times 169');
  await expect(six.getByRole('listitem').nth(2)).toContainText('equals 1,508,663');
  await expect(page.getByRole('region', { name: 'The nine-player tree' })).toContainText('25,465,596');
  await expect(page.getByRole('region', { name: 'All four final solves together' })).toContainText('exactly 315,002,480,000');
  await expect(page.getByRole('region', { name: 'After the first three cards' })).toContainText('at least 157');
  await expect(page.getByRole('region', { name: 'What you see' })).toContainText('11,323');
  await expect(page.getByRole('region', { name: 'What these numbers include' })).toContainText('Figures as of 10 December 2026.');
});

test('the About and What\'s next pages link to it, and it links back', async ({ page }) => {
  await openRoute(page, 'about');
  await page.locator('section[aria-labelledby="about-study"]').getByRole('link', { name: 'The work behind a chart' }).click();
  await expect(page).toHaveURL(/#\/work$/);
  await page.getByRole('main').getByRole('link', { name: 'About the solver' }).click();
  await expect(page).toHaveURL(/#\/about$/);
  await openRoute(page, 'next');
  await page.getByRole('link', { name: 'The work behind a chart' }).click();
  await expect(page).toHaveURL(/#\/work$/);
  await page.getByRole('main').getByRole('link', { name: "What's next" }).click();
  await expect(page).toHaveURL(/#\/next$/);
});

test('the steps stack on a phone and the page does not scroll sideways', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await page.setViewportSize({ width: 360, height: 740 });
  await openRoute(page, 'work');
  const first = page.getByRole('region', { name: 'One six-player tree' }).getByRole('listitem').first();
  const [value, words] = await Promise.all([first.locator('.work-value').boundingBox(), first.locator('.work-words').boundingBox()]);
  expect(words!.y).toBeGreaterThan(value!.y + value!.height - 1);
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
});

test('a link shows a focus ring when reached by keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard check on desktop');
  await openRoute(page, 'work');
  const link = page.getByRole('main').getByRole('link', { name: 'About the solver' });
  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  const outline = await link.evaluate((element) => getComputedStyle(element).outlineStyle + getComputedStyle(element).boxShadow);
  expect(outline).not.toMatch(/^none(none)?$/);
});

test('no inline styles on the page', async ({ page }) => {
  await openRoute(page, 'work');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.locator('main [style]').count()).toBe(0);
});

test('search finds the page', async ({ page }) => {
  await openRoute(page, 'learn');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('work behind');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/work$/);
});
