import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/**
 * One layout on every tab: the chart keeps one size and one place whatever the spot, and the
 * strip of the hand's line keeps its height. Measured at 1440 by 900, the window the layout is
 * drawn for.
 */
test.use({ viewport: { width: 1440, height: 900 } });
test.skip(({ isMobile }) => isMobile, 'The window size is the point of these tests');

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DRILL_CHART = 'cash-100bb-6max-BB-vs-BTN-facing-open-2.5';

async function gridBox(page: Page): Promise<Box> {
  const grid = page.locator('.of-chart .hand-grid');
  await expect(grid).toBeVisible();
  // The grid fills in as a wave; the box itself must not move while that happens.
  await page.waitForTimeout(500);
  const box = await grid.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function boxOnly(page: Page): Promise<Box> {
  const box = await page.locator('.of-chart .of-gridbox').boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function stripHeight(page: Page): Promise<number> {
  const strip = await page.locator('.of-strip-wrap').boundingBox();
  expect(strip).not.toBeNull();
  return strip!.height;
}

function expectSameBox(actual: Box, expected: Box, where: string): void {
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(actual[side] - expected[side]), `${where}: ${side} is ${actual[side]}, the first screen has ${expected[side]}`).toBeLessThanOrEqual(1);
  }
}

const SCREENS: { name: string; open: (page: Page) => Promise<void>; /** The box holds a picker, not the grid: only its place and width are compared. */ picker?: boolean }[] = [
  {
    name: 'first to act',
    open: async (page) => {
      await page.goto('/#/learn');
    },
  },
  {
    name: 'facing a raise',
    open: async (page) => {
      await page.goto('/#/learn/raise');
    },
  },
  {
    name: 'facing a three-bet',
    open: async (page) => {
      await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r,f,f,r');
      await expect(page.getByRole('group', { name: /^Cutoff to act/ })).toBeVisible();
    },
  },
  {
    name: 'the flop screen',
    open: async (page) => {
      await page.goto('/#/explore');
      await expect(page.getByRole('group', { name: /to act/ })).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: 'the flop facing a bet',
    open: async (page) => {
      await page.goto('/#/learn');
      await page.goto('/#/explore');
      const now = page.getByRole('group', { name: /to act/ });
      await expect(now).toBeVisible({ timeout: 30_000 });
      await now.getByRole('button', { name: /^Bet/ }).first().click();
      await expect(page.getByRole('group', { name: /^The big blind to act/ })).toBeVisible();
    },
  },
  {
    name: 'the turn card pick',
    picker: true,
    open: async (page) => {
      await page.getByRole('group', { name: /to act/ }).getByRole('button', { name: /^Call/ }).click();
      await expect(page.locator('.of-runout')).toBeVisible();
    },
  },
  {
    name: 'a drill before answering',
    open: async (page) => {
      await page.goto(`/#/practice/spot/${DRILL_CHART}`);
      await expect(page.locator('.of-cover')).toBeVisible();
    },
  },
  {
    name: 'a drill after answering',
    open: async (page) => {
      await page.goto(`/#/practice/spot/${DRILL_CHART}`);
      await page.getByRole('group', { name: 'Your answer' }).getByRole('button').first().click();
      await expect(page.locator('.of-cover')).toHaveCount(0);
    },
  },
];

test('the grid has the same size and place on every screen, and fits the window', async ({ page }) => {
  let first: Box | null = null;
  for (const screen of SCREENS) {
    await screen.open(page);
    if (screen.picker) {
      const box = await boxOnly(page);
      expect(first).not.toBeNull();
      for (const side of ['x', 'y', 'width'] as const) {
        expect(Math.abs(box[side] - first![side]), `${screen.name}: ${side}`).toBeLessThanOrEqual(1);
      }
      continue;
    }
    const box = await gridBox(page);
    first ??= box;
    expectSameBox(box, first, screen.name);
    expect(box.y + box.height, `${screen.name}: the last row ends inside the window`).toBeLessThanOrEqual(900);
    expect(box.width / box.height, `${screen.name}: cells are wider than tall`).toBeGreaterThan(0.9);
  }
});

test('the strip keeps its height on every screen', async ({ page }) => {
  let first: number | null = null;
  for (const screen of SCREENS) {
    await screen.open(page);
    if (screen.picker) await boxOnly(page);
    else await gridBox(page);
    const height = await stripHeight(page);
    first ??= height;
    expect(height, screen.name).toBe(first);
  }
});

test('the grid does not move after the first action of a hand', async ({ page }) => {
  await page.goto('/#/learn/library');
  const before = await gridBox(page);
  await page.getByRole('group', { name: /^Under the gun to act/ }).getByRole('button', { name: 'Fold' }).click();
  await expect(page.getByRole('group', { name: /^Hijack to act/ })).toBeVisible();
  expectSameBox(await gridBox(page), before, 'after the first fold');
  await page.getByRole('group', { name: /^Hijack to act/ }).getByRole('button', { name: /^Raise/ }).click();
  await expect(page.getByRole('group', { name: /^Cutoff to act/ })).toBeVisible();
  expectSameBox(await gridBox(page), before, 'facing a raise');
});

test('cells are wider than tall, with the hand in the corner and the EV number in the other', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('radio', { name: 'EV', exact: true }).check({ force: true });
  const cell = page.locator('.of-chart .hand-grid-cell[data-hand="AKs"]');
  const box = await cell.boundingBox();
  expect(box!.width / box!.height).toBeGreaterThan(1.25);
  expect(box!.width / box!.height).toBeLessThan(1.5);
  const name = await cell.locator('.hand-grid-hand').boundingBox();
  const ev = await cell.locator('.hand-grid-pct').boundingBox();
  expect(name!.x - box!.x).toBeLessThan(box!.width / 3);
  expect(name!.y - box!.y).toBeLessThan(box!.height / 3);
  expect(box!.x + box!.width - (ev!.x + ev!.width)).toBeLessThan(box!.width / 3);
  expect(box!.y + box!.height - (ev!.y + ev!.height)).toBeLessThan(box!.height / 3);
});
