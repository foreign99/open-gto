import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

const SIZES = [
  { width: 1440, height: 900, minCard: 80 },
  { width: 390, height: 844, minCard: 52 },
  { width: 360, height: 640, minCard: 52 },
];

async function openGridView(page: Page): Promise<void> {
  await openRoute(page, 'explore');
  await expect(page.getByRole('heading', { name: 'Button to act' })).toBeVisible();
  await page.getByRole('button', { name: '13 by 13 grid' }).click();
  await expect(page.getByRole('grid')).toBeVisible();
}

for (const { width, height, minCard } of SIZES) {
  test(`the board leads the scenario at ${width} wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set in the test');
    await page.setViewportSize({ width, height });
    await openGridView(page);

    const board = page.getByRole('img', { name: 'Board: ace of spades, seven of diamonds, two of clubs' });
    await expect(board).toBeVisible();
    const boardBox = (await board.boundingBox())!;
    const area = (await page.locator('.explore-layout').boundingBox())!;
    const grid = (await page.getByRole('grid').boundingBox())!;

    const boardMid = boardBox.x + boardBox.width / 2;
    const areaMid = area.x + area.width / 2;
    expect(Math.abs(boardMid - areaMid), 'board is centred in the content area').toBeLessThanOrEqual(8);
    expect(boardBox.y + boardBox.height, 'board is above the grid').toBeLessThanOrEqual(grid.y);

    const card = (await board.locator('.drill-card').first().boundingBox())!;
    expect(card.width, 'card width').toBeGreaterThanOrEqual(minCard);

    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

test('empty turn and river slots keep the row the same size', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openRoute(page, 'explore');
  await expect(page.getByRole('heading', { name: 'Button to act' })).toBeVisible();
  const row = page.locator('.board-row');
  expect((await row.boundingBox())!.width).toBeGreaterThan(5 * 80);
  await expect(row.locator('.board-slot')).toHaveCount(2);
});
