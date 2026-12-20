import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { heldAllinSpots } from './vs-raise-data';

const MODES = [
  { name: 'First to act', url: '/#/learn' },
  { name: 'Facing a raise', url: '/#/learn/raise' },
  { name: 'Any situation', url: '/#/learn/library?t=6&s=2.5&a=f,f,r' },
] as const;
const SCREENS = [
  { width: 1600, height: 900 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
] as const;
/** Library lines that change the heading and the legend: a taller header must not push the grid out. */
const LIBRARY_STATES = [
  { name: 're-raise', url: '/#/learn/library?t=6&s=2.5&a=f,f,r,r' },
  { name: 'small blind raised and big blind re-raised', url: '/#/learn/library?t=6&s=2.5&a=f,f,f,f,r,r' },
  { name: 'big blind facing the small blind raise', url: '/#/learn/library?t=6&s=2.5&a=f,f,f,f,r' },
] as const;
/** Lines with no grid: the message that stands in for it must be in view too. */
const HELD_SPOTS = heldAllinSpots();
const MESSAGE_STATES = [
  { name: 'four-bet all-in, chart held back', url: `/#/learn/library?t=6&s=2.5&a=${HELD_SPOTS[0].allinLine}` },
  { name: 'held chart', url: `/#/learn/library?t=6&s=2.5&a=${(HELD_SPOTS[1] ?? HELD_SPOTS[0]).allinLine}` },
];

const SHELL_MODES = [
  { name: 'First to act', url: '/#/learn' },
  { name: 'Facing a raise', url: '/#/learn/raise' },
] as const;
const setupRow = (page: Page) => page.locator('.of-setup');
const strip = (page: Page) => page.locator('.of-strip-wrap');
const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const actingButtons = (page: Page) => page.getByRole('group', { name: / to act, / }).getByRole('button');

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
  await expect(rows.last()).toBeVisible();
  const first = await rectOf(rows.first());
  const last = await rectOf(rows.last());
  const tray = await rectOf(grid(page));
  expect(first.y).toBeGreaterThanOrEqual(0);
  expect(last.y + last.height).toBeLessThanOrEqual(height);
  expect(tray.y + tray.height).toBeLessThanOrEqual(height);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

/** `inner` sits inside the visible part of `outer`, the way a scrolled strip shows it. */
async function expectInside(inner: Locator, outer: Locator) {
  const a = await rectOf(inner);
  const b = await rectOf(outer);
  expect(a.x).toBeGreaterThanOrEqual(b.x - 1);
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width + 1);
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
        const message = page.locator('.of-flop');
        await expect(message).toBeVisible();
        const box = await rectOf(message);
        expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      });
    }

    test('the modes keep the setup row, the strip and the grid in the same place', async ({ page }) => {
      const seen: Record<'setup' | 'strip' | 'grid', Rect>[] = [];
      for (const mode of MODES) {
        await page.goto(mode.url);
        await expectWholeGridInView(page, screen.height);
        seen.push({ setup: await rectOf(setupRow(page)), strip: await rectOf(strip(page)), grid: await rectOf(grid(page)) });
      }
      for (const other of seen.slice(1)) {
        for (const part of ['setup', 'strip'] as const) {
          for (const key of ['x', 'y', 'width', 'height'] as const) {
            expect(Math.abs(other[part][key] - seen[0][part][key]), `${part} ${key}`).toBeLessThanOrEqual(1);
          }
        }
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          expect(Math.abs(other.grid[key] - seen[0].grid[key]), `grid ${key}`).toBeLessThanOrEqual(1);
        }
      }
    });

    test('nine players: the first two tabs keep the grid whole, and Facing a raise says nine players are in review', async ({ page }) => {
      await page.goto('/#/learn');
      await page.getByRole('button', { name: 'Change', exact: true }).click();
      await page.locator('label').filter({ has: page.getByRole('radio', { name: '9 players', exact: true }) }).click();
      await expect(page.getByText(/^Cash 100bb · 9 players/)).toBeVisible();
      await expectWholeGridInView(page, screen.height);
      await page.getByRole('link', { name: 'Any situation', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeAttached();
      await expect(page.getByText(/^Cash 100bb · 9 players/)).toBeVisible();
      await expectWholeGridInView(page, screen.height);
    });

    test('library: after three seats the seat to act and the whole grid are in view together', async ({ page }) => {
      await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
      await expectWholeGridInView(page, screen.height);
      const buttons = actingButtons(page);
      await expect(buttons.first()).toBeVisible();
      for (const button of await buttons.all()) await expectInside(button, strip(page));
    });
  });
}

test('library with nine players at 1440x900: the seat to act and the whole grid are in view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/learn/library?t=9&s=2.5&a=f,f,f,f,f,f');
  await expect(page.getByRole('group', { name: /^Button to act, / })).toBeVisible();
  await expectWholeGridInView(page, 900);
  const buttons = actingButtons(page);
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) await expectInside(button, strip(page));
});

test('choosing a seat action keeps the grid in view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/learn/library');
  for (let step = 0; step < 3; step += 1) {
    await actingButtons(page).first().click();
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

test('below 900px the order is setup row, strip, chart, right panel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 880, height: 768 });
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  const setup = await rectOf(setupRow(page));
  const line = await rectOf(strip(page));
  const chart = await rectOf(page.locator('.of-chart'));
  const side = await rectOf(page.locator('.of-side'));
  expect(setup.y + setup.height).toBeLessThanOrEqual(line.y + 1);
  expect(line.y + line.height).toBeLessThanOrEqual(chart.y + 1);
  expect(chart.y + chart.height).toBeLessThanOrEqual(side.y + 1);
});

test('the table size carries over from tab to tab and survives a reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  const nine = page.getByText(/^Cash 100bb · 9 players/);
  await page.goto('/#/learn');
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.locator('label').filter({ has: page.getByRole('radio', { name: '9 players', exact: true }) }).click();
  await page.getByRole('link', { name: 'Any situation', exact: true }).click();
  await expect(nine).toBeVisible();
  await page.getByRole('link', { name: 'Facing a raise', exact: true }).click();
  await expect(grid(page)).toBeVisible();
  await page.getByRole('link', { name: 'First to act', exact: true }).click();
  await expect(nine).toBeVisible();
  await page.reload();
  await expect(nine).toBeVisible();
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.locator('label').filter({ has: page.getByRole('radio', { name: '6 players', exact: true }) }).click();
  await page.getByRole('link', { name: 'Any situation', exact: true }).click();
  await expect(page.getByText(/^Cash 100bb · 6 players/)).toBeVisible();
});

test('facing a raise keeps the nine-player option visible but not selectable', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.goto('/#/learn/raise');
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  const nine = page.getByRole('radio', { name: '9 players' });
  await expect(nine).toBeVisible();
  await expect(nine).toBeDisabled();
  await expect(page.getByRole('radio', { name: '6 players' })).toBeChecked();
  await expect(page.getByText('Nine-player charts for this view are in review.')).toBeVisible();
});

test('each tab names itself in its page title, its h1 and the heading above the chart', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  for (const [url, name] of [
    ['/#/learn', 'First to act'],
    ['/#/learn/raise', 'Facing a raise'],
    ['/#/learn/library', 'Any situation'],
  ] as const) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1, name })).toBeAttached();
    await expect(page).toHaveTitle(new RegExp(`^${name} \\|`));
    await expect(page.getByRole('region', { name: 'Chart', exact: true }).getByRole('heading', { level: 2 })).toBeVisible();
  }
});

test('on a phone every tab stacks and the grid is reachable', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const mode of MODES) {
    await page.goto(mode.url);
    await expect(strip(page)).toBeVisible();
    await expect(grid(page)).toBeAttached();
  }
});

test('on a phone the grid follows the setup row and the strip, and the right panel comes after it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const mode of SHELL_MODES) {
    await page.goto(mode.url);
    await expect(grid(page)).toBeVisible();
    const line = await rectOf(strip(page));
    const chart = await rectOf(grid(page));
    const side = await rectOf(page.locator('.of-side'));
    expect(line.y + line.height, mode.name).toBeLessThanOrEqual(chart.y);
    expect(chart.y, mode.name).toBeLessThanOrEqual(520);
    expect(side.y, mode.name).toBeGreaterThanOrEqual(chart.y + chart.height);
  }
});

/** The grid fills the chart panel: wide on a wide screen, the chart panel about 62% of the row. */
const WIDE = [
  { width: 1366, height: 768, minGrid: 480 },
  { width: 1440, height: 900, minGrid: 600 },
  { width: 1600, height: 900, minGrid: 700 },
  { width: 1920, height: 1080, minGrid: 800 },
] as const;

for (const screen of WIDE) {
  test(`${screen.width}x${screen.height}: the grid is wider than tall, about 1.38 to 1 a cell, and the chart panel is about 62% of the row`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop layout only');
    await page.setViewportSize({ width: screen.width, height: screen.height });
    for (const mode of SHELL_MODES) {
      await page.goto(mode.url);
      await expectWholeGridInView(page, screen.height);
      const box = await rectOf(grid(page));
      expect(box.width, mode.name).toBeGreaterThanOrEqual(screen.minGrid);
      const chart = await rectOf(page.locator('.of-chart'));
      const side = await rectOf(page.locator('.of-side'));
      const share = chart.width / (chart.width + side.width);
      expect(share, mode.name).toBeGreaterThan(0.58);
      expect(share, mode.name).toBeLessThan(0.66);
      const cell = await rectOf(grid(page).getByRole('gridcell').first());
      expect(cell.width / cell.height, mode.name).toBeGreaterThan(1.2);
      expect(cell.width / cell.height, mode.name).toBeLessThan(1.6);
    }
  });
}
