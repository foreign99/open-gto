import type { Locator, Page } from '@playwright/test';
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

  for (const [kind, name] of [['3BP', 'three-bet'], ['4BP', 'four-bet']] as const) {
    test(`the river is solved in the browser in a ${name} pot`, async ({ page }) => {
      const pot = pots.find((p) => p.potType === kind);
      test.skip(!pot, `The installed library has no ${name} pot.`);
      test.setTimeout(120_000);
      await openPot(page, pot!);
      await passiveUntil(page, turnPicker(page));
      await turnPicker(page).locator('button:enabled').first().click();
      await passiveUntil(page, riverPicker(page));
      await riverPicker(page).locator('button:enabled').first().click();
      await expect(page.getByText(/This river was solved just now in your browser/)).toBeVisible({ timeout: 60_000 });
      await expect(decision(page)).toBeVisible();
      await expect(page.getByRole('heading', { name: /^River, .+ to act$/ })).toBeVisible();
    });
  }

  test('after a bet called on each street the river still lets the first player bet, all in when little is left', async ({ page }) => {
    test.setTimeout(120_000);
    const roots = await recordRiverRoots(page);
    await openPot(page, threeBet!);
    await toFlopStart(page);
    await betAndCallUntil(page, turnPicker(page));
    await turnPicker(page).locator('button:enabled').first().click();
    await betAndCallUntil(page, riverPicker(page));
    await riverPicker(page).locator('button:enabled').first().click();
    await expect(page.getByText(/This river was solved just now in your browser/)).toBeVisible({ timeout: 60_000 });
    const [root] = await roots();
    // The player who called the turn acts first on the river and may still bet, as in a single-raised pot.
    expect(root.player).toBe('oop');
    expect(root.kinds).toContain('Check');
    // A third of the pot would leave under 0.15 times the pot behind, so the solver makes it all in.
    const third = Math.round(root.pot * 0.33);
    expect((root.stack - third) / (root.pot + 2 * third)).toBeLessThan(0.15);
    expect(root.kinds.filter((k) => k !== 'Check')).toEqual(['AllIn']);
  });

  test('a turn that ends all in deals the river and goes to showdown with no solve', async ({ page }) => {
    test.skip(!fourBet, 'The installed library has no four-bet pot.');
    test.setTimeout(120_000);
    const roots = await recordRiverRoots(page);
    await openPot(page, fourBet!);
    await toFlopStart(page);
    await passiveUntil(page, turnPicker(page));
    await turnPicker(page).locator('button:enabled').first().click();
    await allInUntil(page, riverPicker(page));
    await expect(page.getByText('Both players are all in. Choose a river card.')).toBeVisible();
    await riverPicker(page).locator('button:enabled').first().click();
    await expect(page.getByRole('heading', { name: 'River, the hand ends here' })).toBeVisible();
    await expect(page.getByText(/^Both players are all in, so there is no betting on the river\. The pot of [\d.]+ big blinds goes to the better hand\.$/)).toBeVisible();
    await expect(decision(page)).toHaveCount(0);
    await expect(page.getByText(/This river was solved just now/)).toHaveCount(0);
    expect(await roots()).toEqual([]);
  });
});

const turnPicker = (page: Page) => page.getByRole('region', { name: 'Pick the turn card' });
const riverPicker = (page: Page) => page.getByRole('region', { name: 'Pick the river card' });

interface RiverRoot {
  player: string;
  kinds: string[];
  pot: number;
  stack: number;
}

/** Goes back to the first decision of the flop when the screen opened further in. */
async function toFlopStart(page: Page): Promise<void> {
  const start = page.getByRole('button', { name: 'Start of the flop' });
  await expect(decision(page)).toBeVisible();
  // The button can show for a moment while the new pot replaces the old line, so retry until it is gone.
  await expect(async () => {
    if (await start.isVisible()) await start.click({ timeout: 1_000 });
    await expect(start).toBeHidden({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(decision(page)).toBeVisible();
}

/** Records the first decision of every river the browser solves, from the solver worker's answer. */
async function recordRiverRoots(page: Page): Promise<() => Promise<RiverRoot[]>> {
  await page.addInitScript(() => {
    const roots: unknown[] = [];
    Object.assign(window, { riverRoots: roots });
    const Base = window.Worker;
    window.Worker = class extends Base {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener('message', (event: MessageEvent) => {
          const data = event.data as { type?: string; chunk?: { startingPot: number; effectiveStack: number; nodes: { actingPlayer?: string; actions?: { kind: string }[] }[] } };
          if (data.type !== 'river-complete' || !data.chunk) return;
          const root = data.chunk.nodes[0];
          roots.push({ player: root.actingPlayer, kinds: (root.actions ?? []).map((a) => a.kind), pot: data.chunk.startingPot, stack: data.chunk.effectiveStack });
        });
      }
    };
  });
  return () => page.evaluate(() => (window as unknown as { riverRoots: RiverRoot[] }).riverRoots);
}

/** Until `target` shows: checks first, the next player makes the largest bet shown, and a bet is called. */
async function betAndCallUntil(page: Page, target: Locator): Promise<void> {
  await takeUntil(page, target, [/^Call/, /^Bet/], { checkFirst: true });
}

/** Until `target` shows: goes all in when that is shown, else calls, else bets the most shown. */
async function allInUntil(page: Page, target: Locator): Promise<void> {
  await takeUntil(page, target, [/^All-in/, /^Call/, /^Bet/], { checkFirst: false });
}

/** Takes the first tile matching the earliest pattern; with `checkFirst`, the first player of the street checks. */
async function takeUntil(page: Page, target: Locator, order: RegExp[], { checkFirst }: { checkFirst: boolean }): Promise<void> {
  for (let step = 0; step < 8; step += 1) {
    await expect(decision(page).or(target)).toBeVisible();
    if (await target.isVisible()) return;
    const tiles = decision(page).getByRole('button');
    const check = tiles.filter({ hasText: /^Check/ });
    if (checkFirst && step === 0 && (await check.count()) > 0) {
      await check.first().click();
      continue;
    }
    let taken = false;
    for (const pattern of order) {
      const match = tiles.filter({ hasText: pattern });
      if ((await match.count()) === 0) continue;
      await match.first().click();
      taken = true;
      break;
    }
    if (!taken) await tiles.first().click();
  }
  await expect(target).toBeVisible();
}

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
