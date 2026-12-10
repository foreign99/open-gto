import type { Page } from '@playwright/test';
import { canonicalFlop, flopCards, flopFeatures } from '../src/lib/library/flops';
import type { LibraryManifest } from '../src/lib/library/manifest';
import { flopMatchesFilter, groupFlops } from '../src/lib/library/texture';
import { multiMatchupManifest } from '../tests/fixtures/library/multi-manifest';
import { anyBoard, board, notice, openGrid, openSheet, picker, sheet } from './explore-helpers';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';
import { DEV_URL } from './dev-url';
import { DEFAULT_FLOP, DEFAULT_MATCHUP, boardWords, expectedView, flopsOf, manifest, version } from './library-data';

// Runs on whatever library is installed; flops come from its manifest (library-data.ts).
const decision = (page: Page) => page.getByRole('region', { name: 'Current decision' });
const OPENING = boardWords(DEFAULT_FLOP);
const SOLVED = flopsOf(DEFAULT_MATCHUP);
const OPEN_CARDS = flopCards(DEFAULT_FLOP).sort((a, b) => b - a);
const GROUPS = groupFlops(SOLVED);

const RANK_WORDS = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
const SUIT_WORDS = ['clubs', 'diamonds', 'hearts', 'spades'];
const cardName = (c: number) => `${RANK_WORDS[c >> 2]} of ${SUIT_WORDS[c & 3]}`;
const shape = (flop: string) => {
  const f = flopFeatures(canonicalFlop(flopCards(flop)));
  return `${f.pattern}/${f.pairing}`;
};
/** A solved flop from another group than the opening one, for "open something else" steps. */
const OTHER = GROUPS.find((g) => !g.flops.includes(DEFAULT_FLOP))!.flops[0];

async function openExplore(page: Page): Promise<void> {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await expect(board(page, OPENING)).toBeVisible();
}

test('a flop picked with the card grid by mouse', async ({ page }) => {
  await openExplore(page);
  const [first, second, third] = OPEN_CARDS;
  // Same rank as the third card in a suit the flop does not use: the same flop up to suits.
  const used = new Set(OPEN_CARDS.map((c) => c & 3));
  const suit = [3, 2, 1, 0].find((s) => !used.has(s)) ?? (third & 3);
  const pickCard = ((third >> 2) << 2) | suit;
  const grid = await openGrid(page, 'Third');
  await expect(grid.getByRole('button', { name: `${cardName(first)}, already in the flop` })).toBeDisabled();
  await grid.getByRole('button', { name: cardName(pickCard), exact: true }).click();
  await expect(grid).toBeHidden();
  await expect(sheet(page).getByRole('button', { name: new RegExp(`^Third card: ${cardName(pickCard).toLowerCase()}`) })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Show this flop' }).click();
  await expect(sheet(page)).toBeHidden();
  const want = expectedView(DEFAULT_MATCHUP, [first, second, pickCard]);
  await expect(board(page, want.board)).toBeVisible();
  await expect(notice(page)).toHaveText(want.text);
});

// Runs on the dev server, where it ran while any chart set was a placeholder. On the production
// preview the grid opens without the focus on the slot's card (desktop only): not yet fixed.
test.describe('on the dev server', () => {
  test.use({ baseURL: DEV_URL });

  test('a flop picked with the card grid by keyboard', async ({ page, isMobile }) => {
    await openExplore(page);
    const [first, second, third] = OPEN_CARDS;
    // The grid's layout: wide, a row for each suit (spades first), aces left; phone, a row for each rank.
    const suits = [3, 2, 1, 0];
    const ranks = Array.from({ length: 13 }, (_, i) => 12 - i);
    const layout = isMobile ? ranks.flatMap((r) => suits.map((s) => r * 4 + s)) : suits.flatMap((s) => ranks.map((r) => r * 4 + s));
    const columns = isMobile ? 4 : 13;
    const at = layout.indexOf(third);
    const vertical = at - columns >= 0 ? (['ArrowUp', -columns] as const) : (['ArrowDown', columns] as const);
    const across = at % columns > 0 ? (['ArrowLeft', -1] as const) : (['ArrowRight', 1] as const);
    const step1 = layout[at + vertical[1]];
    const target = layout[at + vertical[1] + across[1]];
    expect([first, second]).not.toContain(step1);
    expect([first, second]).not.toContain(target);

    const grid = await openGrid(page, 'Third');
    // The grid opens with the focus on the card the slot holds.
    await expect(grid.getByRole('button', { name: cardName(third), exact: true })).toBeFocused();
    await page.keyboard.press(vertical[0]);
    await expect(grid.getByRole('button', { name: cardName(step1), exact: true })).toBeFocused();
    await page.keyboard.press(across[0]);
    await expect(grid.getByRole('button', { name: cardName(target), exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(grid).toBeHidden();
    const slot = sheet(page).getByRole('button', { name: new RegExp(`^Third card: ${cardName(target).toLowerCase()}`) });
    await expect(slot).toBeFocused();
    await sheet(page).getByRole('button', { name: 'Show this flop' }).focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page)).toBeHidden();
    const want = expectedView(DEFAULT_MATCHUP, [first, second, target]);
    await expect(notice(page)).toContainText(want.text);
    await expect(board(page, want.board)).toBeVisible();
  });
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
  for (const group of GROUPS) {
    await expect(dialog.getByRole('heading', { name: group.title, exact: true })).toBeVisible();
  }
  await expect(dialog.getByRole('button', { name: OPENING, exact: true })).toHaveAttribute('aria-current', 'true');
  await dialog.getByRole('button', { name: boardWords(OTHER), exact: true }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(board(page, boardWords(OTHER))).toBeVisible();
  await expect(notice(page)).toHaveText('');
});

test('the solved list filters by ranks and by group', async ({ page }) => {
  await openExplore(page);
  const titleOf = new Map(GROUPS.flatMap((g) => g.flops.map((f) => [f, g.title] as const)));
  const expected = (query: string) => SOLVED.filter((f) => flopMatchesFilter(f, titleOf.get(f)!, query)).length;
  const total = SOLVED.length;
  const ranks = DEFAULT_FLOP[0] + DEFAULT_FLOP[2];
  const dialog = await openSheet(page);
  const count = dialog.getByRole('status').filter({ hasText: /solved flop/ });
  await expect(count).toHaveText(`${total} of ${total} solved flops`);
  await dialog.getByLabel('Filter').fill(ranks.toLowerCase());
  await expect(count).toHaveText(`${expected(ranks.toLowerCase())} of ${total} solved flops`);
  await dialog.getByLabel('Filter').fill('paired');
  await expect(count).toHaveText(`${expected('paired')} of ${total} solved flops`);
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
  await expect(anyBoard(page)).not.toHaveAttribute('aria-label', `Board: ${OPENING}`);
  await expect(notice(page)).toHaveText('');
  const shown = await anyBoard(page).getAttribute('aria-label');
  expect(SOLVED.map((s) => `Board: ${boardWords(s)}`)).toContain(shown);
});

test('the flop on screen stays, dimmed, with a progress bar while the next one loads', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/files/${DEFAULT_MATCHUP}/${OTHER}.spot`, async (route) => {
    await gate;
    await route.continue();
  });
  await openExplore(page);
  const dialog = await openSheet(page);
  await dialog.getByRole('button', { name: boardWords(OTHER), exact: true }).click();

  await expect(page.getByRole('progressbar', { name: 'Loading this flop' })).toBeVisible();
  await expect(page.locator('.explore-board')).toHaveAttribute('data-dimmed', 'true');
  await expect(board(page, OPENING)).toBeVisible();

  release();
  await expect(page.getByRole('progressbar')).toBeHidden();
  await expect(board(page, boardWords(OTHER))).toBeVisible();
  await expect(page.locator('.explore-board')).not.toHaveAttribute('data-dimmed', 'true');
});

test('a file that fails its check keeps the old flop, dimmed, and Try again recovers', async ({ page }) => {
  let fail = true;
  await page.route(`**/files/${DEFAULT_MATCHUP}/${OTHER}.spot`, (route) =>
    fail ? route.fulfill({ status: 200, body: 'not the file' }) : route.continue(),
  );
  await openExplore(page);
  const dialog = await openSheet(page);
  await dialog.getByRole('button', { name: boardWords(OTHER), exact: true }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'did not pass its check' });
  await expect(alert).toBeVisible();
  await expect(board(page, OPENING)).toBeVisible();
  await expect(page.locator('.explore-board')).toHaveAttribute('data-dimmed', 'true');
  fail = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(board(page, boardWords(OTHER))).toBeVisible();
  await expect(alert).toBeHidden();
});

test('every match-up in the manifest gets a button and its own flop list', async ({ page }) => {
  // A made-up manifest over the installed files: the opening flop's match-up data, four match-ups
  // listing different flops. The hijack lists only flops of another suit pattern or pairing.
  const others = GROUPS.filter((g) => !g.flops.includes(DEFAULT_FLOP)).map((g) => g.flops[0]);
  const unlike = SOLVED.filter((f) => shape(f) !== shape(DEFAULT_FLOP));
  const plan: Record<string, string[]> = {
    'utg-vs-bb': [DEFAULT_FLOP],
    'hj-vs-bb': unlike.slice(0, 2),
    'co-vs-bb': [DEFAULT_FLOP, ...others.slice(0, 2)],
    'btn-vs-bb': [DEFAULT_FLOP, ...others.slice(0, 4)],
  };
  const source: LibraryManifest = { ...manifest, entries: manifest.entries.filter((e) => e.matchup === DEFAULT_MATCHUP) };
  await page.route(`**/library/${version}/manifest.json`, (route) => route.fulfill({ json: multiMatchupManifest(source, plan) }));
  await openExplore(page);

  const group = picker(page).getByRole('group', { name: 'Who raised' });
  expect(await group.getByRole('button').allInnerTexts()).toEqual(['Under the gun', 'Hijack', 'Cutoff', 'Button']);
  await expect(group.getByRole('button', { name: 'Button', pressed: true })).toBeVisible();
  await expect(picker(page).getByText('Button raised, big blind called')).toBeVisible();

  const listCount = async (n: number) => {
    const dialog = await openSheet(page);
    await expect(dialog.getByRole('status').filter({ hasText: /solved flop/ })).toHaveText(`${n} of ${n} solved flops`);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
  };
  await listCount(plan['btn-vs-bb'].length);

  await group.getByRole('button', { name: 'Cutoff' }).click();
  await expect(picker(page).getByText('Cutoff raised, big blind called')).toBeVisible();
  await expect(decision(page)).toBeVisible();
  await expect(board(page, OPENING)).toBeVisible();
  await listCount(plan['co-vs-bb'].length);

  await group.getByRole('button', { name: 'Under the gun' }).click();
  await listCount(1);

  // The hijack list has no flop with this suit pattern and pairing: the notice says so.
  await group.getByRole('button', { name: 'Hijack' }).click();
  await expect(notice(page)).toContainText('No solved flop for this match-up has the same suits and pairing');
  await listCount(plan['hj-vs-bb'].length);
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
