import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

const decision = (page: Page) => page.getByRole('region', { name: 'Current decision' });
const groups = (page: Page) => page.getByRole('region', { name: 'Strategy by hand strength' });
const tab = (page: Page, name: string) => page.getByRole('button', { name });

async function open(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await expect(page.getByText('Loading the solved flops')).toBeHidden();
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
}

test('at 1440 wide the grid sits in the middle beside a compact hand-strength panel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1440, 900);

  const grid = page.getByRole('grid');
  await expect(grid).toBeVisible();
  await expect(groups(page)).toBeVisible();
  await expect(tab(page, '13 by 13 grid')).toBeHidden();

  const gridBox = (await grid.boundingBox())!;
  const panelBox = (await groups(page).boundingBox())!;
  expect(gridBox.width, 'the grid fills its column').toBeGreaterThanOrEqual(600);
  expect(Math.abs(gridBox.y - panelBox.y), 'grid and panel start at the same height').toBeLessThanOrEqual(60);
  const railBox = (await page.locator('.explore-rail').boundingBox())!;
  const gridMid = gridBox.x + gridBox.width / 2;
  expect(Math.abs(gridMid - 720), 'grid centre vs page centre').toBeLessThanOrEqual(1440 * 0.15);
  expect(railBox.x + railBox.width, 'info column, then grid').toBeLessThanOrEqual(gridBox.x);
  expect(gridBox.x + gridBox.width, 'grid, then hand-strength panel').toBeLessThanOrEqual(panelBox.x);
  expect(panelBox.width, 'the panel is a compact rectangle').toBeLessThanOrEqual(340);
  expect(panelBox.height, 'the panel is shorter than the info column').toBeLessThan(railBox.height);
  await expectNoSidewaysScroll(page);
});

test('the hand-strength rows keep their numbers as text', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1440, 900);
  const first = groups(page).getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3 }) }).first();
  await expect(first).toContainText(/\d+% of their hands/);
  await expect(groups(page).getByRole('heading', { level: 2, name: 'Strategy by hand strength' })).toBeVisible();
  await groups(page).getByText('What the groups mean').click();
  await expect(groups(page).getByText('Both hole cards pair the board')).toBeVisible();
});

test('at 1024 wide the tab switch picks between the groups and the grid', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1024, 768);
  await expect(groups(page)).toBeVisible();
  await expect(page.getByRole('grid')).toBeHidden();
  await tab(page, '13 by 13 grid').click();
  await expect(page.getByRole('grid')).toBeVisible();
  await expect(groups(page)).toBeHidden();
  await expectNoSidewaysScroll(page);
});

test('at 390 wide everything stacks without sideways scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 390, 844);
  await expect(groups(page)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await tab(page, '13 by 13 grid').click();
  await expect(page.getByRole('grid')).toBeVisible();
  await expectNoSidewaysScroll(page);
});
