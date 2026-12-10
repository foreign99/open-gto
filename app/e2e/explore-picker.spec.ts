import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { LibraryManifest } from '../src/lib/library/manifest';
import { multiMatchupManifest } from '../tests/fixtures/library/multi-manifest';
import { anyBoard, board, notice, openGrid, openSheet, picker, sheet } from './explore-helpers';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

// Runs on the pilot library: BTN vs BB, five solved flops. Explore opens on K♣ 9♦ 3♥.
const decision = (page: Page) => page.getByRole('region', { name: 'Current decision' });
const OPENING = 'king of clubs, nine of diamonds, three of hearts';
const SOLVED = [
  'king of clubs, nine of diamonds, three of hearts',
  'king of diamonds, king of clubs, nine of hearts',
  'queen of clubs, nine of clubs, six of clubs',
  'eight of clubs, six of diamonds, four of hearts',
  'king of clubs, jack of clubs, nine of diamonds',
];

async function openExplore(page: Page): Promise<void> {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
}

test('a flop picked with the card grid by mouse', async ({ page }) => {
  await openExplore(page);
  const grid = await openGrid(page, 'Third');
  await expect(grid.getByRole('button', { name: 'King of clubs, already in the flop' })).toBeDisabled();
  await grid.getByRole('button', { name: 'Three of spades', exact: true }).click();
  await expect(grid).toBeHidden();
  await expect(sheet(page).getByRole('button', { name: /^Third card: three of spades/ })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Show this flop' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(board(page, 'king of clubs, nine of diamonds, three of spades')).toBeVisible();
  await expect(notice(page)).toHaveText('');
});

test('a flop picked with the card grid by keyboard', async ({ page, isMobile }) => {
  await openExplore(page);
  const grid = await openGrid(page, 'Third');
  // The grid opens with the focus on the card the slot holds.
  await expect(grid.getByRole('button', { name: 'Three of hearts', exact: true })).toBeFocused();
  // Wide: a row for each suit. Phone: a row for each rank, four across. Either way: the two of spades.
  if (isMobile) {
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
  } else {
    await page.keyboard.press('ArrowRight');
    await expect(grid.getByRole('button', { name: 'Two of hearts', exact: true })).toBeFocused();
    await page.keyboard.press('ArrowUp');
  }
  await expect(grid.getByRole('button', { name: 'Two of spades', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(grid).toBeHidden();
  const slot = sheet(page).getByRole('button', { name: /^Third card: two of spades/ });
  await expect(slot).toBeFocused();
  await sheet(page).getByRole('button', { name: 'Show this flop' }).focus();
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeHidden();
  await expect(notice(page)).toHaveText('Showing K♣ 9♦ 3♥, the closest solved flop to K♣ 9♦ 2♠.');
  await expect(board(page, OPENING)).toBeVisible();
});

test('Escape closes the grid, then the dialog, and focus goes back', async ({ page }) => {
  await openExplore(page);
  const phone = await page.getByRole('button', { name: 'Change flop' }).isVisible();
  const opener = phone ? page.getByRole('button', { name: 'Change flop' }) : picker(page).getByRole('button', { name: /^Third card/ });
  const grid = await openGrid(page, 'Third');

  await page.keyboard.press('Escape');
  await expect(grid).toBeHidden();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: /^Third card/ })).toBeFocused();

  // Tab never reaches the page behind the dialog: it stays in the dialog or leaves for the browser.
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => {
      const active = document.activeElement;
      return active === null || active === document.body || active.closest('dialog') !== null;
    });
    expect(inside).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await expect(opener).toBeFocused();
});

test('a solved flop chosen from the list opens', async ({ page }) => {
  await openExplore(page);
  const dialog = await openSheet(page);
  for (const heading of ['King high', 'Low and connected', 'Paired', 'Three of one suit']) {
    await expect(dialog.getByRole('heading', { name: heading })).toBeVisible();
  }
  await expect(dialog.getByRole('button', { name: OPENING })).toHaveAttribute('aria-current', 'true');
  await dialog.getByRole('button', { name: 'queen of clubs, nine of clubs, six of clubs' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(board(page, 'queen of clubs, nine of clubs, six of clubs')).toBeVisible();
  await expect(notice(page)).toHaveText('');
});

test('the solved list filters by ranks and by group', async ({ page }) => {
  await openExplore(page);
  const dialog = await openSheet(page);
  const count = dialog.getByRole('status').filter({ hasText: /solved flop/ });
  await expect(count).toHaveText('5 of 5 solved flops');
  await dialog.getByLabel('Filter').fill('k9');
  await expect(count).toHaveText('3 of 5 solved flops');
  await dialog.getByLabel('Filter').fill('paired');
  await expect(count).toHaveText('1 of 5 solved flops');
  await expect(dialog.getByRole('button', { name: 'king of diamonds, king of clubs, nine of hearts' })).toBeVisible();
  await dialog.getByLabel('Filter').fill('zzz');
  await expect(count).toHaveText('No solved flop matches.');
});

test('Random solved flop opens another solved flop', async ({ page }) => {
  await openExplore(page);
  const phone = await page.getByRole('button', { name: 'Change flop' }).isVisible();
  if (phone) await openSheet(page);
  const random = (phone ? sheet(page) : picker(page)).getByRole('button', { name: 'Random solved flop' });
  await random.click();
  await expect(sheet(page)).toBeHidden();
  await expect(notice(page)).toHaveText('');
  const shown = await anyBoard(page).getAttribute('aria-label');
  expect(SOLVED.map((s) => `Board: ${s}`)).toContain(shown);
  expect(shown).not.toBe(`Board: ${OPENING}`);
});

test('the flop on screen stays, dimmed, with a progress bar while the next one loads', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/files/btn-vs-bb/8c6d4h.spot', async (route) => {
    await gate;
    await route.continue();
  });
  await openExplore(page);
  const dialog = await openSheet(page);
  await dialog.getByRole('button', { name: 'eight of clubs, six of diamonds, four of hearts' }).click();

  await expect(page.getByRole('progressbar', { name: 'Loading this flop' })).toBeVisible();
  await expect(page.locator('.explore-board')).toHaveAttribute('data-dimmed', 'true');
  await expect(board(page, OPENING)).toBeVisible();

  release();
  await expect(page.getByRole('progressbar')).toBeHidden();
  await expect(board(page, 'eight of clubs, six of diamonds, four of hearts')).toBeVisible();
  await expect(page.locator('.explore-board')).not.toHaveAttribute('data-dimmed', 'true');
});

test('a file that fails its check keeps the old flop, dimmed, and Try again recovers', async ({ page }) => {
  let fail = true;
  await page.route('**/files/btn-vs-bb/8c6d4h.spot', (route) => (fail ? route.fulfill({ status: 200, body: 'not the file' }) : route.continue()));
  await openExplore(page);
  const dialog = await openSheet(page);
  await dialog.getByRole('button', { name: 'eight of clubs, six of diamonds, four of hearts' }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'did not pass its check' });
  await expect(alert).toBeVisible();
  await expect(board(page, OPENING)).toBeVisible();
  await expect(page.locator('.explore-board')).toHaveAttribute('data-dimmed', 'true');
  fail = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(board(page, 'eight of clubs, six of diamonds, four of hearts')).toBeVisible();
  await expect(alert).toBeHidden();
});

test('every match-up in the manifest gets a button and its own flop list', async ({ page }) => {
  const real = JSON.parse(readFileSync(new URL('../public/library/pilot-1/manifest.json', import.meta.url), 'utf8')) as LibraryManifest;
  await page.route('**/library/pilot-1/manifest.json', (route) => route.fulfill({ json: multiMatchupManifest(real) }));
  await openExplore(page);

  const group = picker(page).getByRole('group', { name: 'Who raised' });
  expect(await group.getByRole('button').allInnerTexts()).toEqual(['First seat', 'Hijack', 'Cutoff', 'Button']);
  await expect(group.getByRole('button', { name: 'Button', pressed: true })).toBeVisible();
  await expect(picker(page).getByText('Button raised, big blind called')).toBeVisible();

  const listCount = async (text: string) => {
    const dialog = await openSheet(page);
    await expect(dialog.getByRole('status').filter({ hasText: /solved flop/ })).toHaveText(text);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
  };
  await listCount('5 of 5 solved flops');

  await group.getByRole('button', { name: 'Cutoff' }).click();
  await expect(picker(page).getByText('Cutoff raised, big blind called')).toBeVisible();
  await expect(decision(page)).toBeVisible();
  await expect(board(page, OPENING)).toBeVisible();
  await listCount('3 of 3 solved flops');

  await group.getByRole('button', { name: 'First seat' }).click();
  await listCount('1 of 1 solved flops');

  // The hijack list has no flop with this suit pattern and pairing: the notice says so.
  await group.getByRole('button', { name: 'Hijack' }).click();
  await expect(notice(page)).toContainText('No solved flop for this match-up has the same suits and pairing');
  await listCount('2 of 2 solved flops');
});

const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
];

for (const { width, height } of SIZES) {
  test(`the board leads, nothing scrolls sideways and targets are big enough at ${width} wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set in the test');
    await page.setViewportSize({ width, height });
    await openExplore(page);
    const noSideways = async (where: string) => {
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth, where).toBeLessThanOrEqual(innerWidth);
    };

    // Order down the page: board, then the controls, then the rail.
    const layout = (await page.locator('.explore-layout').boundingBox())!;
    const boardBox = (await anyBoard(page).boundingBox())!;
    const pickerBox = (await picker(page).boundingBox())!;
    const railBox = (await page.locator('.explore-rail').boundingBox())!;
    expect(boardBox.y - layout.y, 'board is the first thing in the content area').toBeLessThanOrEqual(2);
    expect(boardBox.y + boardBox.height, 'controls are under the board').toBeLessThanOrEqual(pickerBox.y + 1);
    expect(pickerBox.y + pickerBox.height, 'the rail is under the controls').toBeLessThanOrEqual(railBox.y + 1);
    await noSideways('page');

    // Touch targets in the controls.
    for (const control of await picker(page).locator('button:visible, input:visible').all()) {
      const box = (await control.boundingBox())!;
      const name = (await control.getAttribute('aria-label')) ?? (await control.innerText());
      expect(box.height, `${name} height`).toBeGreaterThanOrEqual(39.5);
      expect(box.width, `${name} width`).toBeGreaterThanOrEqual(39.5);
    }

    // The picker open on a card grid, then on the solved list.
    const grid = await openGrid(page, 'Third');
    const cells = await grid.getByRole('button').all();
    expect(cells).toHaveLength(52);
    for (const cell of cells) {
      const box = (await cell.boundingBox())!;
      expect(box.width, 'cell width').toBeGreaterThanOrEqual(39.5);
      expect(box.height, 'cell height').toBeGreaterThanOrEqual(39.5);
    }
    const dialogBox = (await sheet(page).boundingBox())!;
    expect(dialogBox.x).toBeGreaterThanOrEqual(0);
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(width);
    expect(await sheet(page).evaluate((el) => el.scrollWidth <= el.clientWidth), 'dialog does not scroll sideways').toBe(true);
    await noSideways('picker with grid');

    await page.keyboard.press('Escape');
    for (const item of await sheet(page).locator('.solved-item').all()) {
      expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(39.5);
    }
    await noSideways('picker with list');
  });
}
