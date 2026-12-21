import type { Locator, Page } from '@playwright/test';
import { NO_LIVE_RIVER } from '../src/lib/library/describe';
import { availablePots } from '../src/lib/library/manifest';
import { hasOtherPlayers, inTableOrder, openersOf, potLine, spotLabel, usesPlainLabels, type Pot } from '../src/lib/library/matchup';
import { seatTitle } from '../src/lib/postflop';
import { anyBoard, decision, openPicker, pickMatchup } from './explore-helpers';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';
import { manifest } from './library-data';

// Runs on whatever library is installed. It skips itself when that library has no three-bet pot
// (version v1-1 has single-raised pots only).
const pots = availablePots(manifest);
const plain = usesPlainLabels(pots);
const threeBet = pots.find((p) => p.potType === '3BP');
const fourBet = pots.find((p) => p.potType === '4BP');
const threeBetOpeners = () => openersOf(pots, '3BP');
const KIND_BUTTON = { SRP: 'Single-raised', '3BP': 'Three-bet', '4BP': 'Four-bet' } as const;

async function openPot(page: Page, pot: Pot): Promise<void> {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await pickMatchup(page, spotLabel(pot, plain));
  await expect(page.locator('.of-chip')).toContainText(potLine(pot));
  await expect(decision(page)).toBeVisible();
  await expect(anyBoard(page).first()).toBeVisible();
}

test.describe('three-bet and four-bet pots', () => {
  test.skip(!threeBet, 'The installed library has no three-bet pot.');

  test('a three-bet pot shows its line, the In review tag and its own note', async ({ page }) => {
    await openPot(page, threeBet!);
    await expect(page.locator('.of-chip')).toContainText(/raised, .+ re-raised, .+ called/);
    await expect(page.getByRole('button', { name: 'In review', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'About this solve' })).toContainText('another player re-raised, and the first player called');
    await expect(page.getByRole('region', { name: 'About this solve' })).not.toContainText('the big blind calls');
  });

  test('a four-bet pot shows its line, the In review tag and its own note', async ({ page }) => {
    test.skip(!fourBet, 'The installed library has no four-bet pot.');
    await openPot(page, fourBet!);
    await expect(page.locator('.of-chip')).toContainText(/raised, .+ re-raised, .+ four-bet, .+ called/);
    await expect(page.getByRole('button', { name: 'In review', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'About this solve' })).toContainText('the first player four-bet');
  });

  test('pot kind, who raised and who re-raised are three steps, and the panel stays open', async ({ page }) => {
    await openRoute(page, 'explore');
    await expect(decision(page)).toBeVisible();
    const picker = await openPicker(page);
    const kinds = picker.getByRole('group', { name: 'Pot', exact: true });
    await expect(kinds.getByRole('button', { name: KIND_BUTTON.SRP, pressed: true })).toBeVisible();
    await kinds.getByRole('button', { name: KIND_BUTTON['3BP'] }).click();
    // Still open, on a phone too: no second Change press.
    await expect(kinds.getByRole('button', { name: KIND_BUTTON['3BP'], pressed: true })).toBeVisible();
    const openers = threeBetOpeners();
    await expect(picker.getByRole('group', { name: 'Who raised' }).getByRole('button')).toHaveText(openers.map((o) => seatTitle(o)));
    // The button stays the opener when the kind changes, as it is the default opener. A library where
    // the big blind is the other player in every pot leaves nothing to pick, so it has no third group.
    const first = inTableOrder(pots.filter((p) => p.potType === '3BP' && p.opener === 'btn'));
    const others = picker.getByRole('group', { name: 'Who re-raised' });
    if (hasOtherPlayers(pots)) await expect(others.getByRole('button')).toHaveText(first.map((p) => seatTitle(p.other)));
    else await expect(others).toHaveCount(0);
    await picker.getByRole('group', { name: 'Who raised' }).getByRole('button', { name: seatTitle(openers.at(-1)!), exact: true }).click();
    await expect(picker).toBeVisible();
    await expect(page.locator('.of-chip')).toContainText('re-raised');
    await expect(page.locator('.of-chip')).toContainText(seatTitle(openers.at(-1)!));
  });

  test('the open panel fits the window and does not grow the page', async ({ page, isMobile }) => {
    test.skip(isMobile || pots.length < 10, 'checked on the desktop project with the full library');
    for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(size);
      await openRoute(page, 'explore');
      await expect(decision(page)).toBeVisible();
      const height = () => page.evaluate(() => document.documentElement.scrollHeight);
      const closed = await height();
      await openPicker(page);
      for (const kind of [KIND_BUTTON['3BP'], KIND_BUTTON['4BP'], KIND_BUTTON.SRP]) {
        await page.getByRole('group', { name: 'Pot', exact: true }).getByRole('button', { name: kind }).click();
        const box = (await page.locator('.of-pop').boundingBox())!;
        expect(box.y + box.height, `panel bottom at ${size.height} high`).toBeLessThanOrEqual(size.height);
        await expect(page.getByRole('button', { name: 'Random solved flop' }).first()).toBeInViewport();
      }
      expect(await height()).toBeLessThanOrEqual(closed + 20);
    }
  });

  test('the river is not solved live in a three-bet pot, and the page says so', async ({ page }) => {
    test.setTimeout(120_000);
    await openPot(page, threeBet!);
    const turnPicker = page.getByRole('region', { name: 'Pick the turn card' });
    const sentence = page.getByText(NO_LIVE_RIVER, { exact: true }).first();
    await passiveUntil(page, turnPicker);
    await turnPicker.locator('button:enabled').first().click();
    await passiveUntil(page, sentence);
    await expect(sentence).toBeVisible();
    await expect(page.getByRole('region', { name: 'Pick the river card' })).toHaveCount(0);
  });
});

/** Takes passive actions until `target` shows. */
async function passiveUntil(page: Page, target: Locator): Promise<void> {
  for (let step = 0; step < 8; step += 1) {
    await expect(decision(page).or(target)).toBeVisible();
    if (await target.isVisible()) return;
    await passive(page);
  }
}

/** Takes the first action of the seat to act that is not a bet or a raise: check, else call, else the first. */
async function passive(page: Page): Promise<void> {
  await expect(decision(page)).toBeVisible();
  const choices = decision(page).getByRole('button');
  const named = choices.filter({ hasText: /^(Check|Call)/ });
  await ((await named.count()) > 0 ? named.first() : choices.first()).click();
}
