import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

const SIZES = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
];
const decision = (page: Page) => page.getByRole('region', { name: 'Current decision' });
const grid = (page: Page) => page.getByRole('grid', { name: /Strategy for every starting hand|Starting hands, 13 by 13/ });

async function gridBox(page: Page) {
  await expect(grid(page)).toBeVisible();
  await page.waitForTimeout(400);
  return (await grid(page).boundingBox())!;
}

async function expectWholeGridInView(page: Page, height: number, label: string) {
  const box = await gridBox(page);
  expect(box.y, `${label}: grid top`).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, `${label}: grid bottom`).toBeLessThanOrEqual(height + 1);
}

async function pickFirst(page: Page) {
  const buttons = decision(page).getByRole('button');
  await buttons.first().click();
}

for (const size of SIZES) {
  test(`Explore has the Learn grid box at ${size.width}x${size.height}, whole in view in every state`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sized by the test');
    await page.setViewportSize(size);

    await openRoute(page, 'learn');
    const learn = await gridBox(page);

    await openRoute(page, 'explore');
    await expect(decision(page)).toBeVisible();
    const explore = await gridBox(page);
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(explore[key] - learn[key]), `grid ${key}: Explore ${explore[key]} vs Learn ${learn[key]}`).toBeLessThanOrEqual(2);
    }
    // Reported for the record.
    console.log(`GRID ${size.width}x${size.height} learn=${Math.round(learn.width)}x${Math.round(learn.height)} explore=${Math.round(explore.width)}x${Math.round(explore.height)}`);

    await expectWholeGridInView(page, size.height, 'flop');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);

    // Step through the line, as many decisions as there are, with a long action list on the way.
    for (let step = 0; step < 4; step += 1) {
      if (!(await decision(page).isVisible())) break;
      await pickFirst(page);
      if (await decision(page).isVisible()) await expectWholeGridInView(page, size.height, `step ${step + 1}`);
    }

    // The left and right boxes scroll inside themselves, not the page.
    const side = await page.locator('.pf-side').evaluate((el) => ({ h: el.getBoundingClientRect().height }));
    expect(side.h).toBeLessThanOrEqual(size.height);
  });
}

test('on a phone the settings, then the grid, then the line and the decision, with no sideways scroll', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone project only');
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  const g = await gridBox(page);
  const d = (await decision(page).boundingBox())!;
  expect(g.y, 'the grid starts within the first screen').toBeLessThan(844);
  expect(d.y, 'the decision comes after the grid').toBeGreaterThan(g.y + g.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
