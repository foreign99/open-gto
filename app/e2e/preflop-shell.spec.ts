import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const MODES = [
  { name: 'Opening', url: '/#/learn' },
  { name: 'After a raise', url: '/#/learn/raise' },
  { name: 'Preflop library', url: '/#/learn/library?t=6&s=2.5&a=f,f,r' },
] as const;
const SCREENS = [
  { width: 1600, height: 900 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
] as const;
/** Library lines that change the heading and the legend: a taller header must not push the grid out. */
const LIBRARY_STATES = [
  { name: 're-raise', url: '/#/learn/library?t=6&s=2.5&a=f,f,r,r' },
  { name: 'small blind raised and big blind re-raised', url: '/#/learn/library?t=6&s=2.5&a=f,f,f,f,r,r' },
] as const;
/** Lines with no grid: the message that stands in for it must be in view too. */
const MESSAGE_STATES = [
  { name: 'four-bet all-in, chart held back', url: '/#/learn/library?t=6&s=2.5&a=f,f,r,r,a' },
  { name: 'held chart', url: '/#/learn/library?t=6&s=2.5&a=r,r' },
  { name: 'big blind with no chart', url: '/#/learn/library?t=6&s=2.5&a=f,f,f,f,r' },
] as const;

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function rectOf(locator: Locator): Promise<Rect> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no box');
  return box;
}

/** The first row (the rank labels) and the last row of the grid, whole inside the window. */
async function expectWholeGridInView(page: Page, height: number) {
  await expect(grid(page)).toBeVisible();
  const rows = grid(page).getByRole('row');
  const first = await rectOf(rows.first());
  const last = await rectOf(rows.last());
  const tray = await rectOf(grid(page));
  expect(first.y).toBeGreaterThanOrEqual(0);
  expect(last.y + last.height).toBeLessThanOrEqual(height);
  expect(tray.y + tray.height).toBeLessThanOrEqual(height);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

/** `inner` sits inside the visible part of `outer`, the way a scrolled column shows it. */
async function expectInside(inner: Locator, outer: Locator, height: number) {
  const a = await rectOf(inner);
  const b = await rectOf(outer);
  expect(a.y).toBeGreaterThanOrEqual(Math.max(b.y, 0) - 1);
  expect(a.y + a.height).toBeLessThanOrEqual(Math.min(b.y + b.height, height) + 1);
}

for (const screen of SCREENS) {
  test.describe(`${screen.width}x${screen.height}`, () => {
    test.beforeEach(async ({ page, isMobile }) => {
      test.skip(isMobile, 'checked on the desktop project');
      await page.setViewportSize(screen);
    });

    for (const mode of MODES) {
      test(`${mode.name}: the whole grid is in view without scrolling`, async ({ page }) => {
        await page.goto(mode.url);
        await expectWholeGridInView(page, screen.height);
      });
    }

    for (const state of LIBRARY_STATES) {
      test(`library, ${state.name}: the whole grid is in view without scrolling`, async ({ page }) => {
        await page.goto(state.url);
        await expectWholeGridInView(page, screen.height);
      });
    }

    for (const state of MESSAGE_STATES) {
      test(`library, ${state.name}: the message is in view without scrolling`, async ({ page }) => {
        await page.goto(state.url);
        await expect(grid(page)).toHaveCount(0);
        const message = page.locator('.pf-grid-slot .learn-unavailable');
        await expect(message).toBeVisible();
        const box = await rectOf(message);
        expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      });
    }

    test('the three modes keep the mode switch and the grid in the same place', async ({ page }) => {
      const seen: { switch: Rect; grid: Rect }[] = [];
      for (const mode of MODES) {
        await page.goto(mode.url);
        await expectWholeGridInView(page, screen.height);
        seen.push({ switch: await rectOf(page.getByRole('navigation', { name: 'Kind of spot' })), grid: await rectOf(grid(page)) });
      }
      for (const other of seen.slice(1)) {
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          expect(Math.abs(other.switch[key] - seen[0].switch[key])).toBeLessThanOrEqual(1);
          expect(Math.abs(other.grid[key] - seen[0].grid[key])).toBeLessThanOrEqual(2);
        }
      }
    });

    test('library: after three seats the seat to act and the whole grid are in view together', async ({ page }) => {
      await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
      await expectWholeGridInView(page, screen.height);
      const buttons = page.getByRole('group', { name: /to act$/ }).getByRole('button');
      await expect(buttons.first()).toBeVisible();
      for (const button of await buttons.all()) await expectInside(button, page.locator('.pf-side'), screen.height);
    });
  });
}

test('library with nine players (the data has no re-raise lines at nine) at 1440x900: the seat to act and the whole grid are in view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/learn/library?t=9&s=2.5&a=f,f,f,f,f,f');
  await expect(page.locator('.pw-box')).toHaveCount(9);
  await expectWholeGridInView(page, 900);
  const buttons = page.getByRole('group', { name: /to act$/ }).getByRole('button');
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) await expectInside(button, page.locator('.pf-side'), 900);
});

test('choosing a seat action keeps the grid in view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/learn/library');
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('group', { name: /to act$/ }).getByRole('button').first().click();
    await expectWholeGridInView(page, 768);
  }
});

for (const mode of MODES) {
  test(`${mode.name}: no sideways scroll at 360px`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sized by the test');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(mode.url);
    await expect(grid(page)).toBeVisible();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

test('below 1100px the order is mode switch, seat controls, heading, grid, detail', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  const mode = await rectOf(page.getByRole('navigation', { name: 'Kind of spot' }));
  const seats = await rectOf(page.locator('.pw-row'));
  const head = await rectOf(page.getByRole('heading', { level: 2 }).first());
  const chart = await rectOf(grid(page));
  const table = await rectOf(page.locator('.walk-table'));
  expect(mode.y).toBeLessThan(seats.y);
  expect(seats.y + seats.height).toBeLessThanOrEqual(head.y);
  expect(head.y).toBeLessThan(chart.y);
  expect(chart.y + chart.height).toBeLessThanOrEqual(table.y);
});
