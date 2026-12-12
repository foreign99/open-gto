import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

const badge = (page: Page) => page.getByRole('link', { name: 'Beta: what that means' });

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
];

async function expectHeaderIntact(page: Page, width: number) {
  const head = (await page.locator('header.shell-top').boundingBox())!;
  expect(head.height, 'the header does not wrap').toBeLessThanOrEqual(73);
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, 'no sideways scroll').toBeLessThanOrEqual(innerWidth);
  for (const control of [
    page.getByRole('button', { name: 'Search' }),
    page.getByRole('button', { name: 'Quick guide' }),
    page.getByRole('link', { name: 'About', exact: true }).first(),
    badge(page),
    page.getByRole('link', { name: 'GTO Libre home' }),
  ]) {
    const box = (await control.boundingBox())!;
    expect(box.x, 'inside the window, left').toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, 'inside the window, right').toBeLessThanOrEqual(width);
  }
  const logo = (await page.getByRole('link', { name: 'GTO Libre home' }).boundingBox())!;
  const pill = (await badge(page).boundingBox())!;
  expect(pill.x, 'the badge sits after the wordmark').toBeGreaterThanOrEqual(logo.x + logo.width - 1);
  expect(Math.abs(pill.y + pill.height / 2 - (logo.y + logo.height / 2)), 'centered on the wordmark').toBeLessThanOrEqual(4);
}

for (const size of SIZES) {
  test(`the Beta badge is in the header on landing, Learn and Explore at ${size.width} wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set in the test');
    await page.setViewportSize({ width: size.width, height: size.height });
    for (const route of ['landing', 'learn', 'explore'] as const) {
      await openRoute(page, route);
      await expect(badge(page)).toBeVisible();
      await expect(badge(page)).toHaveText('Beta');
      await expect(page.getByRole('link', { name: 'GTO Libre home' })).toBeVisible();
      await expectHeaderIntact(page, size.width);
    }
  });
}

test('the badge leads to the beta section of About, also when About is already open', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop project only');
  await openRoute(page, 'learn');
  await badge(page).click();
  await expect(page).toHaveURL(/#\/about$/);
  const heading = page.getByRole('heading', { level: 2, name: 'This is a beta' });
  await expect(heading).toBeVisible();
  await expect(heading).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(heading).not.toBeInViewport();
  await badge(page).click();
  await expect(heading).toBeInViewport();
});

test('the badge has a visible focus state', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop project only');
  await openRoute(page, 'landing');
  await badge(page).focus();
  const outline = await badge(page).evaluate((el) => getComputedStyle(el).outlineStyle + '|' + getComputedStyle(el).boxShadow);
  expect(outline).not.toBe('none|none');
});

test('the About page shows the beta section with its three lists', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop project only');
  await openRoute(page, 'about');
  const section = page.locator('section[aria-labelledby="beta"]');
  await expect(section.getByRole('heading', { level: 2, name: 'This is a beta' })).toBeVisible();
  await expect(section).toContainText('GTO Libre is open for testing while the solves are still running.');
  for (const list of ['Ready', 'In review', 'Not ready yet']) {
    await expect(section.getByRole('heading', { level: 3, name: list, exact: true })).toBeVisible();
  }
  await expect(section).toContainText('Nine-player charts for facing a raise.');
  await expect(section).toContainText('Found a chart that looks wrong? Tell us on Discord through the Feedback link at the bottom of any page.');
  await expect(section.getByRole('link', { name: 'The work behind a chart' })).toBeVisible();
  const text = (await section.innerText()).replace(/\s+/g, ' ');
  expect(text).not.toMatch(/—|--/);
});

test('the tab title carries Beta', async ({ page }) => {
  await openRoute(page, 'learn');
  await expect(page).toHaveTitle(/^First to act \| GTO Libre Beta$/);
});

for (const width of [320, 360, 375, 390]) {
  test(`the wordmark keeps its shape and the header controls stay on screen at ${width} wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set in the test');
    await page.setViewportSize({ width, height: 800 });
    await openRoute(page, 'learn');
    const logo = (await page.getByTestId('logo-rest').boundingBox())!;
    expect(Math.abs(logo.width / logo.height - 140.2 / 32), 'the logo is not squeezed').toBeLessThan(0.05);
    const actions = (await page.locator('.shell-actions').boundingBox())!;
    expect(actions.x + actions.width).toBeLessThanOrEqual(width - 12);
  });
}
