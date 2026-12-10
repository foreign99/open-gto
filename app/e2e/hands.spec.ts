import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enterHandA, enterHandB, enterHandBAgain, expectNoSidewaysScroll, replayToEnd, Taps } from './hands';

const LIST = '/#/hands';

/** Every button and link in the page is at least 44 px each way, except the card cells and the seats on the table. */
async function expectTouchTargets(page: Page, where: string): Promise<void> {
  const small = await page.evaluate(() => {
    const found: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>('main button, main a[href], .hb-sheet button, .hb-dlg button')) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (element.classList.contains('hb-scrim') || element.classList.contains('hb-cell')) continue;
      if (box.width < 43.5 || box.height < 43.5) {
        found.push(`${element.textContent?.trim() || element.getAttribute('aria-label')} ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    }
    return found;
  });
  expect(small, `${where}: controls under 44 px`).toEqual([]);
}

test.describe('hand builder', () => {
  test('hand A takes 22 taps, saves, survives a reload and replays to the end', async ({ page, isMobile }) => {
    await page.goto(LIST);
    await expect(page.getByRole('heading', { level: 1, name: 'Your hands' })).toBeVisible();
    const taps = new Taps(page, isMobile);
    await enterHandA(page, taps);
    expect(taps.count).toBe(22);

    await page.reload();
    await page.goto(LIST);
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    const row = page.getByTestId('hand-row');
    await expect(row.getByRole('link', { name: /Button against big blind · single raised pot/ })).toBeVisible();
    await expect(row).toContainText('Lost 11.1 BB');
    await expect(row).toContainText('A♥ K♦');
    await expect(row).toContainText('Q♠ 7♦ 2♣ 5♥ 2♦');

    await row.getByRole('link', { name: /^Open/ }).click();
    await expect(page.getByTestId('says')).toHaveText('Start. The blinds are posted.');
    await replayToEnd(page);
    await expect(page.getByTestId('final-pot')).toHaveText('Final pot 22.7 BB');
    await expect(page.getByTestId('result')).toHaveText('You lost 11.1 BB');
    await expect(page.getByTestId('says')).toHaveText('Button calls 6.8.');
  });

  test('hand B takes 17 taps, saves, survives a reload and replays to the end', async ({ page, isMobile }) => {
    await page.goto(LIST);
    const taps = new Taps(page, isMobile);
    await enterHandB(page, taps);
    expect(taps.count).toBe(17);

    await page.reload();
    await page.goto(LIST);
    const row = page.getByTestId('hand-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Won 9 BB');
    await expect(row).toContainText('A♠ Q♠');
    await expect(row.getByRole('link', { name: /Button against cutoff/ })).toBeVisible();
    await row.getByRole('link', { name: /^Open/ }).click();
    await replayToEnd(page);
    await expect(page.getByTestId('final-pot')).toHaveText('Final pot 16.5 BB');
    await expect(page.getByTestId('result')).toHaveText('You won 9 BB');
  });

  test('both hands are listed newest first after a reload; rename and delete work', async ({ page, isMobile }) => {
    await page.goto(LIST);
    await enterHandA(page, new Taps(page, isMobile));
    await page.getByRole('button', { name: 'Record another' }).click();
    await enterHandBAgain(page, new Taps(page, isMobile));
    await page.reload();
    await page.goto(LIST);
    await expect(page.getByTestId('hand-count')).toHaveText('2 hands');
    const rows = page.getByTestId('hand-row');
    await expect(rows.first()).toContainText('A♠ Q♠');
    await expect(rows.nth(1)).toContainText('A♥ K♦');

    await rows.first().getByRole('button', { name: /^Rename/ }).click();
    await page.getByLabel('Title').fill('Three-bet pot, flop');
    await page.getByRole('button', { name: 'Save title' }).click();
    await expect(rows.first().getByRole('link', { name: /Three-bet pot, flop/ })).toBeVisible();
    await expect(rows.first().getByRole('button', { name: /^Rename/ })).toBeFocused();

    await rows.nth(1).getByRole('button', { name: /^Delete/ }).click();
    await expect(page.getByText('Delete this hand from this browser? This cannot be undone.')).toBeVisible();
    await page.getByRole('button', { name: 'Keep it' }).click();
    await expect(page.getByTestId('hand-count')).toHaveText('2 hands');
    await expect(rows.nth(1).getByRole('button', { name: /^Delete/ })).toBeFocused();
    await rows.nth(1).getByRole('button', { name: /^Delete/ }).click();
    await page.getByRole('button', { name: 'Delete hand' }).click();
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    await page.reload();
    await expect(page.getByTestId('hand-count')).toHaveText('1 hand');
    await expect(page.getByTestId('hand-row')).toContainText('Three-bet pot, flop');
  });

  test('replay steps with the keyboard', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard stepping is a desktop feature');
    await page.goto(LIST);
    await enterHandA(page, new Taps(page, false));
    await page.locator('[data-replay]').click();
    const says = page.getByTestId('says');
    await expect(says).toHaveText('Start. The blinds are posted.');
    await page.keyboard.press('ArrowRight');
    await expect(says).toHaveText('Under the gun folds.');
    await page.keyboard.press('End');
    await expect(says).toHaveText('Button calls 6.8.');
    await page.keyboard.press('ArrowLeft');
    await expect(says).toHaveText('Big blind bets 6.8 into 9.1 (75% of the pot).');
    await expect(page.locator('.t2-pot')).toContainText('15.9');
    await page.keyboard.press('Home');
    await expect(says).toHaveText('Start. The blinds are posted.');
    await expect(page.locator('.t2-pot')).toContainText('1.5');
  });

  test('free text is shown as text, never as markup', async ({ page, isMobile }) => {
    const evil = '<img src=x onerror="window.__owned=1"> <b>bold</b>';
    await page.goto(LIST);
    await enterHandB(page, new Taps(page, isMobile));
    await page.reload();
    await page.goto(LIST);
    await page.getByTestId('hand-row').getByRole('button', { name: /^Rename/ }).click();
    await page.getByLabel('Title').fill(evil);
    await page.getByRole('button', { name: 'Save title' }).click();
    await expect(page.getByTestId('hand-row').getByRole('link', { name: evil })).toBeVisible();
    await page.getByTestId('hand-row').getByRole('link', { name: /^Open/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Replay: ${evil}`);
    expect(await page.locator('img[src="x"]').count()).toBe(0);
    expect(await page.locator('main b', { hasText: 'bold' }).count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __owned?: number }).__owned)).toBeUndefined();
  });

  test('a note and tags typed in the save step are shown as text on the replay', async ({ page, isMobile }) => {
    const evil = '<script>window.__owned=1</script> done';
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);
    await taps.seat(6);
    await taps.cards('As', 'Qs');
    await taps.skipTo(5);
    await taps.preset('p2.5');
    await taps.preset('x3');
    await taps.fold();
    await taps.fold();
    await taps.main();
    await taps.cards('Kh', '8c', '3d');
    await taps.main();
    await taps.preset('b33');
    await taps.fold();
    await page.getByText('Add a title, tags or a note').click();
    await page.getByLabel('Note').fill(evil);
    await page.getByRole('button', { name: 'bluff catch' }).click();
    await page.locator('[data-save]').click();
    await page.locator('[data-replay]').click();
    await expect(page.locator('.hb-note-text')).toHaveText(evil);
    await expect(page.getByRole('list', { name: 'Tags' })).toContainText('bluff catch');
    expect(await page.evaluate(() => (window as unknown as { __owned?: number }).__owned)).toBeUndefined();
  });

  test('when the browser blocks its database the list says hands will be lost', async ({ page }) => {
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
  });

  test('the search palette opens the new hand screen and the list', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the palette shortcut is a desktop feature');
    await page.goto('/#/about');
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('combobox').fill('record a hand');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'New hand' })).toBeAttached();
    await expect(page).toHaveURL(/#\/hands\/new$/);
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
    seen.push(await text());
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

  test('no sideways scrolling and no small controls on the three hand screens', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    await page.goto(LIST);
    await expectNoSidewaysScroll(page, 'empty list');
    await enterHandA(page, new Taps(page, true));
    await page.reload();
    await page.goto('/#/hands/new');
    await expectNoSidewaysScroll(page, 'new hand setup');
    await expectTouchTargets(page, 'new hand setup');
    await page.locator('.t2-seat[data-seat="6"]').tap();
    await page.locator('.hb-cell[data-card="Ah"]').tap();
    await page.locator('.hb-cell[data-card="Kd"]').tap();
    await expectNoSidewaysScroll(page, 'new hand action');
    await expectTouchTargets(page, 'new hand action');
    await page.locator('[data-skipto="6"]').tap();
    await expectNoSidewaysScroll(page, 'new hand size control');
    await expectTouchTargets(page, 'new hand size control');
    await page.getByRole('button', { name: 'Other amount' }).tap();
    await expect(page.getByRole('dialog', { name: 'Other amount' })).toBeVisible();
    await expectNoSidewaysScroll(page, 'amount keypad');
    await expectTouchTargets(page, 'amount keypad');
    await page.goto(LIST);
    await expectNoSidewaysScroll(page, 'list with a hand');
    await expectTouchTargets(page, 'list with a hand');
    await page.getByTestId('hand-row').getByRole('link', { name: /^Open/ }).tap();
    await expectNoSidewaysScroll(page, 'replay');
    await expectTouchTargets(page, 'replay');
  });
});
