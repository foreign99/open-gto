import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enterHandA, enterHandB, Taps } from './hands';

const LIST = '/#/hands';

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth, `${where}: page is ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

/** Every button and link in the page is at least 44 px each way. Card cells may be 26 wide; seats have a 44 px hit area. */
async function expectTouchTargets(page: Page, where: string): Promise<void> {
  const small = await page.evaluate(() => {
    const found: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('main button, main a[href]')) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const cell = element.classList.contains('hand-picker-cell');
      const seat = element.classList.contains('seat-table-seat');
      const minWidth = cell ? 26 : seat ? 36 : 44;
      const minHeight = seat ? 36 : 44;
      if (box.width < minWidth - 0.5 || box.height < minHeight - 0.5) {
        found.push(`${element.textContent?.trim() || element.getAttribute('aria-label')} ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    }
    return found;
  });
  expect(small, `${where}: controls under the minimum size`).toEqual([]);
}

async function replayToEnd(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'End', exact: true }).click();
}

test.describe('hand builder', () => {
  test('hand A takes no more than 26 taps, saves, survives a reload and replays to the end', async ({ page, isMobile }) => {
    await page.goto(LIST);
    await expect(page.getByRole('heading', { level: 1, name: 'Your hands' })).toBeVisible();
    const taps = new Taps(page, isMobile);
    await enterHandA(page, taps);
    expect(taps.count).toBeLessThanOrEqual(26);

    await page.reload();
    await page.goto(LIST);
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    const row = page.getByTestId('hand-row');
    await expect(row.getByRole('link', { name: /A♥ K♦, button against big blind/ }).first()).toBeVisible();
    await expect(row).toContainText('Lost 11.1 BB');
    await expect(row).toContainText('Board: Q♠ 7♦ 2♣ 5♥ 2♦');

    await row.getByRole('link', { name: /^Open/ }).click();
    await expect(page.getByTestId('says')).toHaveText('Start. The blinds are posted.');
    await replayToEnd(page);
    await expect(page.getByTestId('final-pot')).toHaveText('Final pot 22.7 BB');
    await expect(page.getByTestId('result')).toHaveText('You lost 11.1 BB');
    await expect(page.getByTestId('says')).toHaveText('Button calls 6.8.');
  });

  test('hand B takes no more than 21 taps, saves, survives a reload and replays to the end', async ({ page, isMobile }) => {
    await page.goto(LIST);
    const taps = new Taps(page, isMobile);
    await enterHandB(page, taps);
    expect(taps.count).toBeLessThanOrEqual(21);

    await page.reload();
    await page.goto(LIST);
    const row = page.getByTestId('hand-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Won 9 BB');
    await expect(row).toContainText('A♠ Q♠, button against cutoff');
    await row.getByRole('link', { name: /^Open/ }).click();
    await replayToEnd(page);
    await expect(page.getByTestId('final-pot')).toHaveText('Final pot 16.5 BB');
    await expect(page.getByTestId('result')).toHaveText('You won 9 BB');
  });

  test('both hands are listed newest first after a reload; rename and delete work', async ({ page, isMobile }) => {
    await page.goto(LIST);
    await enterHandA(page, new Taps(page, isMobile));
    await page.getByRole('button', { name: 'Record another' }).click();
    await enterHandBNoList(page, isMobile);
    await page.reload();
    await page.goto(LIST);
    await expect(page.getByTestId('hand-count')).toHaveText('2 hands');
    const rows = page.getByTestId('hand-row');
    await expect(rows.first()).toContainText('A♠ Q♠');
    await expect(rows.nth(1)).toContainText('A♥ K♦');

    await rows.first().getByRole('button', { name: /^Rename/ }).click();
    await page.getByLabel('Title').fill('Three-bet pot, flop');
    await page.getByRole('button', { name: 'Save title' }).click();
    await expect(rows.first().getByRole('link', { name: 'Three-bet pot, flop' }).first()).toBeVisible();

    await rows.nth(1).getByRole('button', { name: /^Delete/ }).click();
    await expect(page.getByText('Delete this hand from this browser? This cannot be undone.')).toBeVisible();
    await page.getByRole('button', { name: 'Keep it' }).click();
    await expect(page.getByTestId('hand-count')).toHaveText('2 hands');
    await rows.nth(1).getByRole('button', { name: /^Delete/ }).click();
    await page.getByRole('button', { name: 'Delete hand' }).click();
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    await page.reload();
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    await expect(page.getByTestId('hand-row')).toContainText('Three-bet pot, flop');
  });

  test('replay steps with the keyboard and jumps to a street', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard stepping is a desktop feature');
    await page.goto(LIST);
    await enterHandA(page, new Taps(page, false));
    await page.getByRole('button', { name: 'Replay this hand' }).click();
    const says = page.getByTestId('says');
    await expect(says).toHaveText('Start. The blinds are posted.');
    await page.keyboard.press('ArrowRight');
    await expect(says).toHaveText('Under the gun folds.');
    await page.keyboard.press('End');
    await expect(says).toHaveText('Button calls 6.8.');
    await page.keyboard.press('ArrowLeft');
    await expect(says).toHaveText('Big blind bets 6.8 into 9.1 (75% of the pot).');
    await expect(page.locator('.hand-pot')).toHaveText('Pot 15.9 BB');
    await page.getByRole('button', { name: 'Flop', exact: true }).click();
    await expect(says).toHaveText('The flop: Q♠ 7♦ 2♣.');
    await expect(page.locator('.hand-pot')).toHaveText('Pot 5.5 BB');
    await page.keyboard.press('Home');
    await expect(says).toHaveText('Start. The blinds are posted.');
  });

  test('hand B can be entered with the keyboard alone, from the first action to the save', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the keyboard flow is a desktop feature');
    await page.goto('/#/hands/new');
    await page.getByRole('radio', { name: 'Button', exact: true }).focus();
    await page.getByRole('radio', { name: 'Button', exact: true }).press('Space');
    await page.keyboard.type('asqs');
    await page.getByRole('button', { name: 'Start the action', exact: true }).press('Enter');
    const says = page.getByTestId('says');
    const key = (k: string) => page.keyboard.press(k);
    await expect(says).toHaveText('Under the gun to act.');
    await key('f');
    await expect(says).toHaveText('Under the gun folds. Hijack to act.');
    await key('f');
    await expect(says).toHaveText('Hijack folds. Cutoff to act.');
    await key('r');
    await key('2');
    await expect(says).toHaveText('Cutoff raises to 2.5. Button to act.');
    await key('r');
    await key('1');
    await expect(says).toHaveText('Button raises to 7.5. Small blind to act.');
    await key('f');
    await key('f');
    await expect(says).toHaveText('Big blind folds. Cutoff to act.');
    await key('c');
    await expect(says).toHaveText('Cutoff calls 5. Pick the flop.');
    await page.keyboard.type('kh8c3d');
    await expect(says).toHaveText('Cutoff to act.');
    await key('x');
    await expect(says).toHaveText('Cutoff checks. Button to act.');
    await key('b');
    await key('2');
    await expect(says).toHaveText('Button bets 5.4 into 16.5 (33% of the pot). Cutoff to act.');
    await key('f');
    await expect(page.getByRole('status').filter({ hasText: 'Hand complete. You won 9 BB.' })).toBeVisible();
    await key('Backspace');
    await expect(says).toHaveText('Button bets 5.4 into 16.5 (33% of the pot). Cutoff to act.');
    await page.keyboard.press('Control+z');
    await expect(says).toHaveText('Cutoff checks. Button to act.');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(says).toHaveText('Cutoff to act.');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId('strip')).toHaveText('Flop. Pot 16.5 BB');
  });

  test('free text is shown as text, never as markup', async ({ page, isMobile }) => {
    const evil = '<img src=x onerror="window.__owned=1"> <b>bold</b>';
    await page.goto(LIST);
    const taps = new Taps(page, isMobile);
    await enterHandB(page, taps);
    await page.reload();
    await page.goto(LIST);
    await page.getByTestId('hand-row').getByRole('button', { name: /^Rename/ }).click();
    await page.getByLabel('Title').fill(evil);
    await page.getByRole('button', { name: 'Save title' }).click();
    await expect(page.getByTestId('hand-row').getByRole('link', { name: evil }).first()).toBeVisible();
    await page.getByTestId('hand-row').getByRole('link', { name: /^Open/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(evil);
    expect(await page.locator('img[src="x"]').count()).toBe(0);
    expect(await page.locator('main b').count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __owned?: number }).__owned)).toBeUndefined();
  });

  test('when the browser blocks its database the list says hands will be lost', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the same page logic runs on both projects');
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        value: {
          open() {
            throw new Error('blocked');
          },
        },
      });
    });
    await page.goto(LIST);
    await expect(page.getByRole('alert').filter({ hasText: 'This browser is not letting GTO Libre save.' })).toBeVisible();
    await enterHandA(page, new Taps(page, false));
    await page.goto(LIST);
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
  });

  test('the search palette opens the new hand screen and the list', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the palette shortcut is a desktop feature');
    await page.goto('/#/about');
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('combobox').fill('record a hand');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'New hand' })).toBeVisible();
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('combobox').fill('your hands');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Your hands' })).toBeVisible();
  });

  test('no dash punctuation appears in the visible text of the hand screens', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the same text is checked once, on desktop');
    const dashes = /—|–| -- /;
    const text = () => page.locator('body').innerText();
    await page.goto(LIST);
    const seen = [await text()];
    await enterHandA(page, new Taps(page, false));
    await page.goto(LIST);
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    seen.push(await text());
    await page.getByTestId('hand-row').getByRole('link', { name: /^Open/ }).click();
    await expect(page.getByTestId('says')).toBeVisible();
    seen.push(await text());
    await page.keyboard.press('End');
    seen.push(await text());
    await page.goto('/#/hands/new');
    seen.push(await text());
    for (const shown of seen) expect(shown.split(String.fromCharCode(10)).filter((line) => dashes.test(line))).toEqual([]);
  });

  test('an unknown hand id goes back to the list', async ({ page }) => {
    await page.goto('/#/hands/doesnotexist');
    await expect(page.getByRole('heading', { level: 1, name: 'Your hands' })).toBeVisible();
    await expect(page).toHaveURL(/#\/hands$/);
  });

  test('no sideways scrolling on the three hand screens', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await page.goto(LIST);
    await expectNoSidewaysScroll(page, 'empty list');
    const taps = new Taps(page, true);
    await enterHandA(page, taps);
    await page.reload();
    await page.goto('/#/hands/new');
    await expectNoSidewaysScroll(page, 'new hand setup');
    await expectTouchTargets(page, 'new hand setup');
    await page.getByRole('radio', { name: 'Button', exact: true }).tap();
    await page.getByRole('button', { name: 'Ace of hearts', exact: true }).tap();
    await page.getByRole('button', { name: 'King of diamonds', exact: true }).tap();
    await page.getByRole('button', { name: 'Start the action', exact: true }).tap();
    await expectNoSidewaysScroll(page, 'new hand action');
    await expectTouchTargets(page, 'new hand action');
    await page.getByRole('button', { name: 'Button: skip the action to this seat' }).tap();
    await page.getByRole('button', { name: 'Raise', exact: true }).tap();
    await expectNoSidewaysScroll(page, 'new hand size control');
    await expectTouchTargets(page, 'new hand size control');
    await page.goto(LIST);
    await expectNoSidewaysScroll(page, 'list with a hand');
    await expectTouchTargets(page, 'list with a hand');
    await page.getByTestId('hand-row').getByRole('link', { name: /^Open/ }).tap();
    await expectNoSidewaysScroll(page, 'replay');
    await expectTouchTargets(page, 'replay');
  });
});

/** Hand B from the "Record another" state, where the list link is not on the page. */
async function enterHandBNoList(page: Page, touch: boolean): Promise<void> {
  const taps = new Taps(page, touch);
  await taps.on(page.getByRole('radio', { name: 'Button', exact: true }));
  await taps.cards('Ace of spades', 'Queen of spades');
  await taps.button('Start the action');
  await taps.skipTo('Cutoff');
  await taps.button('Raise');
  await taps.preset(/^Raise to 2\.5, /);
  await taps.button('Raise');
  await taps.preset(/^3 times the bet, 7\.5 big blinds/);
  await taps.button('Fold');
  await taps.button('Fold');
  await taps.button('Call 5');
  await taps.cards('King of hearts', 'Eight of clubs', 'Three of diamonds');
  await taps.button('Check');
  await taps.button('Bet');
  await taps.preset(/^33% of the pot, 5\.4 big blinds/);
  await taps.button('Fold');
  await taps.button('Save hand');
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
}
