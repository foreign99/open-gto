import { expect, test } from './fixtures';
import { openRoute } from './helpers';

test.use({ phoneNote: true });

const TEXT = 'The phone layout is still catching up. For now GTO Libre works best on a computer or tablet.';
const note = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Phone layout' });

test('the notice is shown on a phone under the top bar, on the landing page and on Learn', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone project only');
  for (const route of ['landing', 'learn'] as const) {
    await openRoute(page, route);
    await expect(note(page)).toBeVisible();
    await expect(note(page)).toContainText(TEXT);
    const header = (await page.locator('header.shell-top').boundingBox())!;
    const box = (await note(page).boundingBox())!;
    expect(box.y, 'directly under the top bar').toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(box.y).toBeLessThanOrEqual(header.y + header.height + 16);
    expect(await page.locator('.phone-note[role], .phone-note [role="alert"], .phone-note [aria-live]').count(), 'not a live region').toBe(0);
    const button = (await note(page).getByRole('button', { name: 'Got it' }).boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.width).toBeGreaterThanOrEqual(44);
  }
});

test('the notice is hidden on desktop widths', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop project only');
  await openRoute(page, 'landing');
  await expect(note(page)).toBeHidden();
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(note(page)).toBeHidden();
});

test('Got it hides the notice and it stays hidden after a reload', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone project only');
  await openRoute(page, 'landing');
  await note(page).getByRole('button', { name: 'Got it' }).click();
  await expect(note(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});

test('with storage blocked the notice can still be dismissed for the session', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone project only');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await openRoute(page, 'landing');
  await expect(note(page)).toBeVisible();
  await note(page).getByRole('button', { name: 'Got it' }).click();
  await expect(note(page)).toHaveCount(0);
});

test('the notice adds only its own height to the Learn grid top and keeps the bottom bar clear', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone project only');
  await openRoute(page, 'learn');
  const grid = page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
  const withNote = (await grid.boundingBox())!.y;
  const height = (await note(page).boundingBox())!.height;
  const margin = 8;
  await note(page).getByRole('button', { name: 'Got it' }).click();
  await expect(note(page)).toHaveCount(0);
  const without = (await grid.boundingBox())!.y;
  expect(withNote - without).toBeLessThanOrEqual(height + margin + 1);
  const dock = (await page.locator('.shell-dock').boundingBox())!;
  expect(dock.y + dock.height).toBeLessThanOrEqual(844 + 1);
});
