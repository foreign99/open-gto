import { expect, test } from './fixtures';
import { decision, notice, showGrid, typeFlop } from './explore-helpers';
import { openRoute } from './helpers';
import { DEFAULT_MATCHUP, expectedView, unsolvedFlop } from './library-data';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
];

for (const { width, height } of SIZES) {
  test(`the flop is three real cards at the start of the strip, with the pot in the panel, at ${width} wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set in the test');
    await page.setViewportSize({ width, height });
    await openRoute(page, 'explore');
    await expect(decision(page)).toBeVisible();
    await showGrid(page);

    const flop = page.locator('.of-strip').getByRole('group', { name: 'Flop cards' });
    await expect(flop.getByRole('img')).toHaveCount(3);
    await expect(page.locator('dl[aria-label="The spot"]').getByText('Pot', { exact: true })).toBeVisible();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

for (const width of [390, 360]) {
  test(`the closest-flop notice fits at ${width} wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set in the test');
    await page.setViewportSize({ width, height: 800 });
    await openRoute(page, 'explore');
    await expect(decision(page)).toBeVisible();
    // A strong notice: the longest one.
    const pick = unsolvedFlop(DEFAULT_MATCHUP, 'strong');
    await typeFlop(page, pick.typed);
    await expect(notice(page)).toContainText('the closest solved flop');
    await expect(page.getByRole('img', { name: `Board: ${expectedView(DEFAULT_MATCHUP, pick.cards).board}` })).toBeVisible();
    await expect(page.getByRole('grid')).toBeVisible();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}
