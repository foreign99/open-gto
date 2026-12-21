import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readyThreeBet, SUBJECT } from './vs-raise-data';

const THREE_BET = readyThreeBet();
const THREE_BET_URL = `/#/learn/library?t=6&s=2.5&a=${THREE_BET.line}`;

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
      await page.goto(THREE_BET_URL);
      await expect(page.getByRole('group', { name: new RegExp(`^${SUBJECT[THREE_BET.opener]} to act`) })).toBeVisible();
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

// ---------------------------------------------------------------------------
// The strip, the right panel and the scale of the frame
// ---------------------------------------------------------------------------

async function firstOpenCard(page: Page, title: string): Promise<void> {
  const picker = page.getByRole('region', { name: title });
  await picker.locator('button:not([disabled])').first().click();
}

const nowCard = (page: Page) => page.getByRole('group', { name: /to act/ });

/** Flop: the big blind checks, the button bets, the big blind calls. Turn: check, bet, call. River: check. */
async function walkToRiver(page: Page): Promise<void> {
  await page.goto('/#/explore');
  await expect(nowCard(page)).toBeVisible({ timeout: 30_000 });
  await nowCard(page).getByRole('button', { name: /^Bet/ }).first().click();
  await nowCard(page).getByRole('button', { name: /^Call/ }).click();
  await firstOpenCard(page, 'Pick the turn card');
  await expect(nowCard(page)).toBeVisible();
  await nowCard(page).getByRole('button', { name: /^Check/ }).click();
  await nowCard(page).getByRole('button', { name: /^Bet/ }).first().click();
  await nowCard(page).getByRole('button', { name: /^Call/ }).click();
  await firstOpenCard(page, 'Pick the river card');
  await expect(nowCard(page)).toBeVisible({ timeout: 60_000 });
  await nowCard(page).getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByText(/This river was solved just now/)).toBeVisible();
}

async function selectExploreHand(page: Page): Promise<void> {
  // A hand the player holds here: a smaller range leaves the cells in the middle of the grid empty.
  await page.locator('.of-chart button.hand-grid-cell:not([aria-label*="would not hold"])').nth(20).click();
  await expect(page.getByRole('region', { name: 'Selected hand' }).locator('.of-hand-name')).toBeVisible();
}

test('the strip keeps one height from the first screen down to the Explore river', async ({ page }) => {
  test.setTimeout(150_000);
  let first: number | null = null;
  const check = async (where: string) => {
    const height = await stripHeight(page);
    first ??= height;
    expect(height, where).toBe(first);
  };
  await page.goto('/#/learn');
  await gridBox(page);
  await check('learn first to act');
  await page.goto(THREE_BET_URL);
  await gridBox(page);
  await check('learn facing a three-bet');
  await page.goto('/#/learn/raise');
  await gridBox(page);
  await check('learn facing a raise');
  await walkToRiver(page);
  await gridBox(page);
  await check('the explore river');
  expect(first!, 'the strip is compact').toBeLessThanOrEqual(64);
});

test('no two rows of the selected hand share a label, on Learn and on the river', async ({ page }) => {
  test.setTimeout(150_000);
  const labels = async () => page.getByRole('region', { name: 'Selected hand' }).locator('.of-row-name').allInnerTexts();
  await page.goto(THREE_BET_URL);
  await gridBox(page);
  let rows = await labels();
  expect(rows.length).toBeGreaterThan(1);
  expect(new Set(rows).size, rows.join(' | ')).toBe(rows.length);
  await walkToRiver(page);
  await selectExploreHand(page);
  rows = await labels();
  expect(rows.length).toBeGreaterThan(1);
  expect(new Set(rows).size, rows.join(' | ')).toBe(rows.length);
});

/** Every hand type label stays inside its column and clear of the value after it. */
async function typeLabelProblems(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.of-type-label')].flatMap((label) => {
      const top = label.parentElement!.querySelector<HTMLElement>('.of-type-top')!;
      const a = label.getBoundingClientRect();
      const b = top.getBoundingClientRect();
      const problems: string[] = [];
      if (label.scrollWidth > label.clientWidth + 1) problems.push(`${label.textContent} is clipped`);
      const overlaps = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      if (overlaps) problems.push(`${label.textContent} overlaps its value`);
      if (b.right > window.innerWidth) problems.push(`${label.textContent} value runs off the window`);
      return problems;
    }),
  );
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
  [2560, 1300],
] as const) {
  test(`hand type labels stay in their column on Learn and Explore at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/#/learn');
    await expect(page.getByRole('region', { name: 'By hand type' }).locator('.of-type-label').first()).toBeVisible();
    expect(await typeLabelProblems(page)).toEqual([]);
    await page.goto('/#/explore');
    await expect(nowCard(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('region', { name: 'Strategy by hand strength' }).locator('.of-type-label').first()).toBeVisible();
    expect(await typeLabelProblems(page)).toEqual([]);
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

for (const [width, height] of [
  [1440, 900],
  [1330, 700],
] as const) {
  test(`the last grid row is inside the window at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const url of ['/#/learn', '/#/explore']) {
      await page.goto(url);
      const box = await gridBox(page);
      expect(box.y + box.height, `${url}: the last row ends inside the window`).toBeLessThanOrEqual(height);
    }
  });
}

test('the setup chip starts in the same place on Learn and Explore', async ({ page }) => {
  const place = async () => {
    const chip = await page.locator('.of-chip').boundingBox();
    const spots = await page.getByRole('button', { name: 'Spots', exact: true }).boundingBox();
    return [chip!.x, spots!.x];
  };
  await page.goto('/#/learn');
  const learn = await place();
  await page.goto('/#/explore');
  await expect(nowCard(page)).toBeVisible({ timeout: 30_000 });
  const explore = await place();
  expect(Math.abs(learn[0] - explore[0])).toBeLessThanOrEqual(1);
  expect(learn[1] > learn[0] && explore[1] > explore[0], 'Spots follows the chip').toBe(true);
});

test('on a wide window the text, the controls and the bars grow with the grid', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1300 });
  await page.goto('/#/learn');
  await gridBox(page);
  await expect(page.getByRole('region', { name: 'Selected hand' }).locator('.of-row-name').first()).toBeVisible();
  const sizes = await page.evaluate(() => {
    const px = (selector: string) => parseFloat(getComputedStyle(document.querySelector(selector)!).fontSize);
    const side = document.querySelector('.of-side')!.getBoundingClientRect();
    const tracks = [...document.querySelectorAll('.of-side .of-bar-track')].map((t) => t.getBoundingClientRect());
    return {
      cell: px('.of-chart .hand-grid-cell'),
      body: px('.of-side .of-row-name'),
      heading: px('.of-side .of-sec-h'),
      control: px('.of-chart .of-seg span'),
      tilePct: px('.of-tile-pct'),
      thinnest: Math.min(...tracks.map((t) => t.height)),
      widest: Math.max(...tracks.map((t) => t.width)) / side.width,
      tracks: tracks.length,
    };
  });
  expect(sizes.tracks).toBeGreaterThan(3);
  expect(sizes.cell, 'hand label in a cell').toBeGreaterThanOrEqual(18);
  expect(sizes.body, 'body text of the right panel').toBeGreaterThanOrEqual(15);
  expect(sizes.heading, 'section heading').toBeGreaterThanOrEqual(17);
  expect(sizes.control, 'chart header control').toBeGreaterThanOrEqual(15);
  expect(sizes.tilePct, 'tile percent').toBeGreaterThanOrEqual(30);
  expect(sizes.thinnest, 'bar height').toBeGreaterThanOrEqual(14);
  expect(sizes.widest, 'the widest bar, as a share of the panel').toBeLessThanOrEqual(0.45);
});

test('at 1440 the text stays at 13px or more', async ({ page }) => {
  await page.goto('/#/learn');
  await gridBox(page);
  const sizes = await page.evaluate(() => ({
    body: parseFloat(getComputedStyle(document.querySelector('.of-side .of-facts')!).fontSize),
    control: parseFloat(getComputedStyle(document.querySelector('.of-btn')!).fontSize),
  }));
  expect(sizes.body).toBeGreaterThanOrEqual(13);
  expect(sizes.control).toBeGreaterThanOrEqual(13);
});
