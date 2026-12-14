import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectNoSidewaysScroll, replayToEnd, Taps } from './hands';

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

test.describe('per-seat stacks, units, and board card fixes', () => {
  test('sets per-seat dollar stacks, validates bad values, plays, saves, and replays in dollars', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);

    // Hero seat selection before first action still works as before.
    await taps.seat(6);
    await expect(page.locator('.t2-seat[data-seat="6"]')).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Hand settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Hand settings' });
    await expect(dialog).toBeVisible();

    if (isMobile) {
      await expectNoSidewaysScroll(page, 'settings sheet');
      await expectTouchTargets(page, 'settings sheet');
    }

    // Switch unit to $ and confirm conversion through big blind.
    await dialog.getByRole('button', { name: '$' }).click();
    await expect(dialog.getByLabel('Small blind')).toHaveValue('1');
    await expect(dialog.getByLabel('Big blind')).toHaveValue('2');
    await expect(dialog.getByLabel('UTG stack in dollars')).toHaveValue('200');
    await expect(dialog.locator('.hb-srow-eq').first()).toHaveText('100 BB');
    await expect(dialog.locator('.hb-srow-nm', { hasText: 'BTN' })).toContainText('You');

    // Bad stack shows error and blocks saving.
    await dialog.getByLabel('CO stack in dollars').fill('0');
    await expect(dialog.getByRole('status')).toHaveText('Enter a stack above zero, with at most two decimals.');
    await dialog.getByRole('button', { name: 'Use these' }).click();
    await expect(dialog).toBeVisible();

    // Set all stacks, then customize CO stack.
    await dialog.getByLabel('Same stack for everyone').fill('300');
    await dialog.getByRole('button', { name: 'Set all' }).click();
    await expect(dialog.getByLabel('UTG stack in dollars')).toHaveValue('300');
    await dialog.getByLabel('CO stack in dollars').fill('430');
    await expect(dialog.locator('.hb-srow', { hasText: 'CO' }).locator('.hb-srow-eq')).toHaveText('215 BB');

    await dialog.getByRole('button', { name: 'Use these' }).click();
    await expect(dialog).toHaveCount(0);

    // Table shows per-seat stacks in dollars.
    await expect(page.locator('.t2-seat[data-seat="5"] .st')).toHaveText('$430');
    await expect(page.locator('.t2-seat[data-seat="3"] .st')).toHaveText('$300');

    // Complete setup and play a short hand to fold.
    await taps.cards('As', 'Qs');
    await taps.skipTo(5);
    await taps.preset('p2.5');
    await taps.preset('x3');
    await taps.fold();
    await taps.fold();
    await taps.fold();

    // Result and saved hand show dollar amounts.
    await expect(page.locator('.hb-done')).toContainText('$');
    await page.locator('[data-save]').click();
    await page.locator('[data-replay]').click();
    await replayToEnd(page);
    await expect(page.getByTestId('final-pot')).toContainText('$');
    await expect(page.getByTestId('result')).toContainText('$');

    await page.goto('/#/hands');
    await expect(page.getByTestId('hand-row')).toContainText('Won $');
  });

  test('replaces a board card from table and log without losing actions, supports Escape and Undo, and updates showdown', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);

    // Enter a hand through flop and two flop actions.
    await taps.seat(6);
    await taps.cards('Ah', 'Kd');
    await taps.skipTo(6);
    await taps.preset('p2.5');
    await taps.fold();
    await taps.main();
    await taps.cards('Ks', '7d', '2c');
    await taps.main();
    await taps.preset('b33');

    // Tap flop card K♠ on the table.
    const firstFlopCard = page.locator('[data-board-slot="0"]');
    await firstFlopCard.click();
    await expect(page.getByTestId('who')).toHaveText('Replace K♠ on the flop');
    await expect(page.locator('.hb-cell[data-card="Ks"]')).toHaveAttribute('data-current', 'true');
    await expect(page.locator('.hb-cell[data-card="Ah"]')).toHaveAttribute('data-used', 'true');

    // Escape closes without changing and returns focus to the board card on desktop.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('who')).not.toHaveText('Replace K♠ on the flop');
    if (!isMobile) await expect(firstFlopCard).toBeFocused();

    // Open from the action log's Change button and swap K♠ -> Qs.
    const changeFlop = page.locator('[data-board-change="flop"]');
    await changeFlop.click();
    await expect(page.getByTestId('who')).toHaveText('Replace K♠ on the flop');
    await page.locator('.hb-cell[data-card="Qs"]').click();

    // Actions stay, status line appears with Put it back.
    await expect(page.getByTestId('swap-status')).toContainText('Flop changed from K♠ to Q♠.');
    await expect(page.getByTestId('swap-status')).toContainText('Your 8 actions stay.');
    await expect(page.locator('[data-board-slot="0"] .drill-card')).toHaveAttribute('aria-label', 'Queen of spades');

    // Put it back restores K♠ in one step.
    await page.getByRole('button', { name: 'Put it back' }).click();
    await expect(page.locator('[data-board-slot="0"] .drill-card')).toHaveAttribute('aria-label', 'King of spades');
    await expect(page.getByTestId('swap-status')).toContainText('Put back.');

    // Swap again and revert with Undo.
    await page.locator('[data-board-slot="0"]').click();
    await page.locator('.hb-cell[data-card="Qs"]').click();
    await expect(page.locator('[data-board-slot="0"] .drill-card')).toHaveAttribute('aria-label', 'Queen of spades');
    await page.locator('[data-undo]').click();
    await expect(page.locator('[data-board-slot="0"] .drill-card')).toHaveAttribute('aria-label', 'King of spades');

    // Finish to showdown, enter a manual winner, then replace a board card and verify user returns to showdown.
    await taps.main();
    await taps.cards('5h');
    await taps.main();
    await taps.main();
    await taps.cards('2d');
    await taps.main();
    await taps.main();
    await page.locator('[data-win="2"]').click();
    await expect(page.locator('[data-save]')).toBeVisible();

    await page.locator('[data-board-slot="0"]').click();
    await page.locator('.hb-cell[data-card="As"]').click();
    await expect(page.getByTestId('who')).toHaveText('Showdown');
    await expect(page.locator('[data-win="6"]')).toBeVisible();

    if (isMobile) {
      await expectNoSidewaysScroll(page, 'after board swap on phone');
      await expectTouchTargets(page, 'after board swap on phone');
    }
  });

  test('Put it back reverts a river swap at showdown even while Add cards is open, and only one picker ring shows at a time', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);

    await taps.seat(6);
    await taps.cards('Ah', 'Kd');
    await taps.skipTo(6);
    await taps.preset('p2.5');
    await taps.fold();
    await taps.main();
    await taps.cards('Ks', '7d', '2c');
    await taps.main();
    await taps.main();
    await taps.cards('5h');
    await taps.main();
    await taps.main();
    await taps.cards('2d');
    await taps.main();
    await taps.main();

    // Opening hero-card picker closes board picker so only one card carries the active ring.
    await page.locator('[data-board-slot="4"]').click();
    await expect(page.getByTestId('who')).toHaveText('Replace 2♦ on the river');
    await expect(page.locator('[data-board-slot="4"].is-active')).toHaveCount(1);
    await page.locator('[data-hero-slot="0"]').click();
    await expect(page.getByTestId('who')).toHaveText('Your card 1: pick another');
    await expect(page.locator('[data-board-slot="4"].is-active')).toHaveCount(0);
    await expect(page.locator('[data-hero-slot="0"].is-active')).toHaveCount(1);
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Swap the river 2♦ -> 9♠ at showdown, open "Add cards" for BB, then press "Put it back".
    await page.locator('[data-board-slot="4"]').click();
    await page.locator('.hb-cell[data-card="9s"]').click();
    await expect(page.locator('[data-board-slot="4"] .drill-card')).toHaveAttribute('aria-label', 'Nine of spades');
    await expect(page.getByTestId('swap-status')).toContainText('River changed from 2♦ to 9♠.');

    await page.getByRole('button', { name: /Add .*cards/i }).click();
    await expect(page.getByTestId('who')).toContainText('pick two cards');

    await page.getByRole('button', { name: 'Put it back' }).click();
    await expect(page.locator('[data-board-slot="4"] .drill-card')).toHaveAttribute('aria-label', 'Two of diamonds');
    await expect(page.getByTestId('swap-status')).toContainText('Put back.');
  });

  test('phone widths 390 and 360 have no sideways scroll in settings or board swap', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone width check');
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/#/hands/new');
      await page.getByRole('button', { name: 'Hand settings' }).click();
      await page.getByRole('button', { name: '$' }).click();
      await expectNoSidewaysScroll(page, `settings at ${width}px`);
      await expectTouchTargets(page, `settings at ${width}px`);
      await page.keyboard.press('Escape');
    }
  });
});
