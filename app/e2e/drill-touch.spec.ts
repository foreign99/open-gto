import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

const finished = (page: Page) => page.getByRole('heading', { name: 'Session finished' });
const raiseButton = (page: Page) => page.getByRole('button', { name: /^Raise/ });
const foldButton = (page: Page) => page.getByRole('button', { name: /^Fold/ });
const nextButton = (page: Page) => page.getByRole('button', { name: /^Next/ });

/** The element is fully inside the viewport and does not overlap the bottom navigation. */
async function expectClear(page: Page, target: Locator, what: string): Promise<void> {
  const box = await target.boundingBox();
  const nav = await page.getByRole('navigation', { name: 'Modes' }).boundingBox();
  const viewport = page.viewportSize();
  if (!box || !nav || !viewport) throw new Error(`No box for ${what}`);
  expect(box.x, `${what} left edge`).toBeGreaterThanOrEqual(0);
  expect(box.y, `${what} top edge`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${what} right edge`).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height, `${what} bottom edge`).toBeLessThanOrEqual(viewport.height);
  expect(box.y + box.height, `${what} above the bottom navigation`).toBeLessThanOrEqual(nav.y + 0.5);
}

test('a touch session: buttons stay in view and clear of the bottom bar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the touch session runs on the phone project');
  await openRoute(page, 'practise');
  await page.getByRole('button', { name: 'Start a 20 hand session' }).tap();
  await expect(page.getByText('1 of 20')).toBeVisible();

  let answered = 0;
  for (let guard = 0; guard < 60; guard += 1) {
    await expect(raiseButton(page).or(finished(page))).toBeVisible();
    if (await finished(page).isVisible()) break;

    await expectClear(page, raiseButton(page), 'Raise');
    await expectClear(page, foldButton(page), 'Fold');
    await (answered % 2 === 0 ? raiseButton(page) : foldButton(page)).tap();
    answered += 1;

    await expect(page.locator('[data-grade]').first()).toBeVisible();
    await expect(nextButton(page)).toBeVisible();
    await expectClear(page, nextButton(page), 'Next');
    await nextButton(page).tap();
  }

  await expect(finished(page)).toBeVisible();
  expect(answered).toBeGreaterThanOrEqual(20);
  await expect(page.getByRole('heading', { name: 'Hands to review' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New session' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change seat or size' })).toBeVisible();
});
