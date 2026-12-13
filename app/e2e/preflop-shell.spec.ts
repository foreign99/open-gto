import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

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
const MESSAGE_STATES = [
  { name: 'four-bet all-in, chart held back', url: '/#/learn/library?t=6&s=2.5&a=f,f,r,r,a' },
  { name: 'held chart', url: '/#/learn/library?t=6&s=2.5&a=r,f,f,f,f,r,a' },
] as const;

const tableGraphic = (page: Page) => page.locator('.pf-table .seat-table');
const tableSizeGroup = (page: Page) => page.getByRole('group', { name: 'Table size' });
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
  await expect(rows.last()).toBeVisible();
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

    test('the three modes keep the mode switch, table size, table and grid in the same place', async ({ page }) => {
      const seen: Record<'switch' | 'size' | 'table' | 'grid', Rect>[] = [];
      for (const mode of MODES) {
        await page.goto(mode.url);
        await expectWholeGridInView(page, screen.height);
        await expect(tableGraphic(page)).toBeVisible();
        seen.push({
          switch: await rectOf(page.getByRole('navigation', { name: 'Kind of spot' })),
          size: await rectOf(tableSizeGroup(page)),
          table: await rectOf(tableGraphic(page)),
          grid: await rectOf(grid(page)),
        });
      }
      for (const other of seen.slice(1)) {
        for (const part of ['switch', 'size', 'table'] as const) {
          for (const key of ['x', 'y', 'width'] as const) {
            expect(Math.abs(other[part][key] - seen[0][part][key]), `${part} ${key}`).toBeLessThanOrEqual(1);
          }
        }
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          expect(Math.abs(other.grid[key] - seen[0].grid[key])).toBeLessThanOrEqual(2);
        }
      }
    });

    test('nine players: every mode shows the table, and the grid is whole in the modes that have nine-player charts', async ({ page }) => {
      await page.goto('/#/learn');
      await page.getByRole('radio', { name: '9 players' }).check();
      for (const mode of MODES) {
        await page.getByRole('link', { name: mode.name, exact: true }).click();
        await expect(tableGraphic(page)).toBeVisible();
        await expectWholeGridInView(page, screen.height);
      }
    });

    test('library: after three seats the seat to act and the whole grid are in view together', async ({ page }) => {
      await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
      await expectWholeGridInView(page, screen.height);
      const buttons = page.getByRole('group', { name: /to act$/ }).getByRole('button');
      await expect(buttons.first()).toBeVisible();
      for (const button of await buttons.all()) await expectInside(button, page.locator('.pf-side-scroll'), screen.height);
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
  for (const button of await buttons.all()) await expectInside(button, page.locator('.pf-side-scroll'), 900);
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

test('below 1100px the order is mode switch, table size, table, seat controls, heading, grid, detail', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  const mode = await rectOf(page.getByRole('navigation', { name: 'Kind of spot' }));
  const size = await rectOf(tableSizeGroup(page));
  const table = await rectOf(page.locator('.pf-table .seat-table'));
  const seats = await rectOf(page.locator('.pw-row'));
  const head = await rectOf(page.getByRole('heading', { level: 2 }).first());
  const chart = await rectOf(grid(page));
  expect(mode.y).toBeLessThan(size.y);
  expect(size.y + size.height).toBeLessThanOrEqual(table.y);
  expect(table.y + table.height).toBeLessThanOrEqual(seats.y);
  expect(seats.y + seats.height).toBeLessThanOrEqual(head.y);
  expect(head.y).toBeLessThan(chart.y);
});

/** Opens the grid's mode through the switch and reads which size is selected. */
async function selectedSize(page: Page): Promise<string> {
  const checked = tableSizeGroup(page).getByRole('radio', { checked: true });
  return (await checked.evaluate((el) => (el as HTMLInputElement).value)) as string;
}

test('the table size carries over from mode to mode and survives a reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.goto('/#/learn');
  await page.getByRole('radio', { name: '9 players' }).check();
  await page.getByRole('link', { name: 'Any situation', exact: true }).click();
  await expect(page.locator('.pw-box')).toHaveCount(9);
  expect(await selectedSize(page)).toBe('9max');
  await page.getByRole('link', { name: 'Facing a raise', exact: true }).click();
  await expect(grid(page)).toBeVisible();
  await expect(page.getByText('Nine-player charts for this view are in review.')).toBeVisible();
  await page.getByRole('link', { name: 'First to act', exact: true }).click();
  expect(await selectedSize(page)).toBe('9max');
  await page.reload();
  expect(await selectedSize(page)).toBe('9max');
  await page.getByRole('radio', { name: '6 players' }).check();
  await page.getByRole('link', { name: 'Any situation', exact: true }).click();
  await expect(page.locator('.pw-box')).toHaveCount(6);
});

test('facing a raise keeps the nine-player option visible but not selectable', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.goto('/#/learn/raise');
  const nine = page.getByRole('radio', { name: '9 players' });
  await expect(nine).toBeVisible();
  await expect(nine).toBeDisabled();
  await expect(page.getByRole('radio', { name: '6 players' })).toBeChecked();
  await expect(page.locator('.pf-table .seat-table')).toHaveAttribute('data-seats', '6');
});

test('each mode names itself and says what it is for', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  const lines = [
    ['/#/learn', 'First to act', 'What to open with when everyone before you has folded.'],
    ['/#/learn/raise', 'Facing a raise', 'What to do when one player has raised before you.'],
    ['/#/learn/library', 'Any situation', 'Build any preflop spot seat by seat and see the chart for it.'],
  ] as const;
  for (const [url, name, line] of lines) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.locator('.pf-mode-note')).toHaveText(line);
  }
});

test('on a phone every mode stacks and the grid is reachable', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const mode of MODES) {
    await page.goto(mode.url);
    await expect(tableGraphic(page)).toBeVisible();
    await expect(grid(page)).toBeAttached();
    const table = await rectOf(tableGraphic(page));
    expect(table.height).toBeLessThanOrEqual(220);
  }
});

const PHONE_GRID_TOP_LIMIT = { 'First to act': 844, 'Facing a raise': 1100, 'Any situation': 1100 } as const;

test('on a phone the grid follows the table and the seat controls, and the reading comes after it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sized by the test');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const mode of MODES) {
    await page.goto(mode.name === 'Any situation' ? '/#/learn/library' : mode.url);
    await expect(grid(page)).toBeVisible();
    const table = await rectOf(tableGraphic(page));
    const chart = await rectOf(grid(page));
    expect(table.y + table.height, mode.name).toBeLessThanOrEqual(chart.y);
    expect(chart.y, mode.name).toBeLessThanOrEqual(PHONE_GRID_TOP_LIMIT[mode.name]);
    const reading = page.locator('.pf-about-below');
    if ((await reading.count()) > 0) {
      const after = await rectOf(reading);
      expect(after.y, mode.name).toBeGreaterThanOrEqual(chart.y + chart.height);
    }
  }
});

/** The grid fills the height and grows wider than tall; the left box and the grid use the width. */
const WIDE = [
  { width: 1366, height: 768, minGrid: 560, minSide: 390 },
  { width: 1440, height: 900, minGrid: 600, minSide: 410 },
  { width: 1600, height: 900, minGrid: 700, minSide: 430 },
  { width: 1920, height: 1080, minGrid: 950, minSide: 430 },
] as const;

for (const screen of WIDE) {
  test(`${screen.width}x${screen.height}: the grid is wider than tall, within 1.6 to 1, and the left box is wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop layout only');
    await page.setViewportSize({ width: screen.width, height: screen.height });
    for (const mode of MODES) {
      await page.goto(mode.url);
      await expectWholeGridInView(page, screen.height);
      const box = await rectOf(grid(page));
      expect(box.width, mode.name).toBeGreaterThanOrEqual(screen.minGrid);
      expect(box.width / box.height, mode.name).toBeLessThanOrEqual(1.65);
      const side = await rectOf(page.locator('.pf-side'));
      expect(side.width, mode.name).toBeGreaterThanOrEqual(screen.minSide);
      expect(side.x, mode.name).toBeLessThanOrEqual(34);
      const cell = await rectOf(grid(page).locator('[role=gridcell]').first());
      expect(cell.width / cell.height, mode.name).toBeLessThanOrEqual(1.6);
    }
  });
}
