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

test('at 1440 wide the controls are on the left, the grid in the middle and the hand strength on the right', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1440, 900);

  const grid = page.getByRole('grid');
  await expect(grid).toBeVisible();
  await expect(groups(page)).toBeVisible();
  await expect(tab(page, '13 by 13 grid')).toBeHidden();

  const gridBox = (await grid.boundingBox())!;
  const panelBox = (await groups(page).boundingBox())!;
  const sideBox = (await page.locator('.pf-side').boundingBox())!;
  expect(gridBox.width, 'the grid fills its column').toBeGreaterThanOrEqual(600);
  expect(sideBox.x + sideBox.width, 'controls, then grid').toBeLessThanOrEqual(gridBox.x);
  expect(gridBox.x + gridBox.width, 'grid, then hand-strength panel').toBeLessThanOrEqual(panelBox.x);
  expect(panelBox.width, 'the panel is a compact rectangle').toBeLessThanOrEqual(340);
  await expect(page.locator('.pf-side').getByRole('region', { name: 'Current decision' })).toBeVisible();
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

test('at 1024 wide the grid comes before the line and the decision, with no tab switch', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 1024, 768);
  await expect(tab(page, '13 by 13 grid')).toBeHidden();
  await expect(page.getByRole('grid')).toBeVisible();
  await expect(groups(page)).toBeVisible();
  const gridBox = (await page.getByRole('grid').boundingBox())!;
  const decisionBox = (await decision(page).boundingBox())!;
  expect(decisionBox.y, 'the decision is under the grid').toBeGreaterThanOrEqual(gridBox.y + gridBox.height - 1);
  await expectNoSidewaysScroll(page);
});

test('at 390 wide everything stacks without sideways scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set in the test');
  await open(page, 390, 844);
  await expect(page.getByRole('grid')).toBeVisible();
  await expect(groups(page)).toBeVisible();
  await expectNoSidewaysScroll(page);
});
