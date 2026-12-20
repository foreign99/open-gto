import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { DecodedChunkNode, DecodedNodeAction, PostflopActionKind } from '@schema/postflop.types';
import { describeCellStrategy, findFirstMixedDecision } from '../src/lib/postflop';
import { expect, test } from './fixtures';
import { board, decision, notice, openPicker, showGrid, typeFlop } from './explore-helpers';
import { openRoute, visibleText } from './helpers';
import {
  DEFAULT_FLOP,
  DEFAULT_MATCHUP,
  boardWords,
  expectedView,
  relabelled,
  serveFixtureLibrary,
  unsolvedFlop,
} from './library-data';
import { flopCards } from '../src/lib/library/flops';
import { raiserTitle } from '../src/lib/library/matchup';

// Runs on whatever library scripts/install-library.mjs installed; flops come from its manifest.
const BANNED_TERMS = /\b(IP|OOP|SRP|3BP)\b|exploitability/i;
const CHECK_BUTTON = /^Check, [\d.<]+% of the range/;
const CALL_BUTTON = /^Call, [\d.<]+% of the range/;

async function expectPlainWords(page: Page): Promise<void> {
  expect(await visibleText(page)).not.toMatch(BANNED_TERMS);
}

const openFlop = typeFlop;

async function actionNames(page: Page): Promise<string[]> {
  await expect(decision(page)).toBeVisible();
  return decision(page).getByRole('button').allInnerTexts();
}

/**
 * Takes the passive action (check, else call) until the picker for the next card appears. Some
 * library nodes have no check: an action used under 3% of the time is merged into its neighbour.
 */
async function checkDownTo(page: Page, region: string): Promise<void> {
  const target = page.getByRole('region', { name: region });
  for (let step = 0; step < 6 && !(await target.isVisible()); step += 1) {
    await expect(decision(page)).toBeVisible();
    const check = decision(page).getByRole('button', { name: CHECK_BUTTON });
    const call = decision(page).getByRole('button', { name: CALL_BUTTON });
    const next = (await check.count()) > 0 ? check : (await call.count()) > 0 ? call : decision(page).getByRole('button').first();
    await next.click();
  }
  await expect(target).toBeVisible();
}

const RANKS = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const cardName = (c: number) => `${RANKS[c >> 2]} of ${SUITS[c & 3]}`;
/** The first card in this list that is not already dealt. */
const freeCard = (dealt: number[], from: number[]) => from.find((c) => !dealt.includes(c))!;

test('Explore opens the default solved flop of the default match-up', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(board(page, boardWords(DEFAULT_FLOP))).toBeVisible();
  await page.getByRole('button', { name: 'Spots', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Spots' }).getByRole('button', { name: raiserTitle(DEFAULT_MATCHUP), pressed: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(decision(page)).toBeVisible();
  await expect(notice(page)).toHaveText('');
  await expect(page.getByRole('region', { name: 'About this solve' })).toContainText('a third of the pot or three quarters');
  await expectPlainWords(page);
});

test('a suit-relabelled flop opens the same solve in the suits typed, with no notice', async ({ page }) => {
  test.setTimeout(120_000);
  await openRoute(page, 'explore');
  const exact = await actionNames(page);
  const typed = relabelled(DEFAULT_FLOP);
  await openFlop(page, typed);
  await expect(board(page, boardWords(typed))).toBeVisible();
  await expect(notice(page)).toHaveText('');
  expect(await actionNames(page)).toEqual(exact);

  // Turn and river on the relabelled flop: the stored turn comes back in the typed suits.
  const flop = flopCards(typed);
  const turn = freeCard(flop, [3, 0, 2, 1]); // a two of spades, clubs, hearts or diamonds
  await checkDownTo(page, 'Pick the turn card');
  await page.getByRole('region', { name: 'Pick the turn card' }).getByRole('button', { name: cardName(turn), exact: true }).click();
  await expect(board(page, `${boardWords(typed)}, ${cardName(turn).toLowerCase()}`)).toBeVisible();
  const river = freeCard([...flop, turn], [9, 8, 10, 11]); // a four
  await checkDownTo(page, 'Pick the river card');
  await page.getByRole('region', { name: 'Pick the river card' }).getByRole('button', { name: cardName(river), exact: true }).click();
  await expect(page.getByText(/This river was solved just now in your browser/)).toBeVisible({ timeout: 30_000 });
  await expectPlainWords(page);
});

for (const level of ['mild', 'strong'] as const) {
  test(`an unsolved flop opens the closest solved flop with a ${level} notice`, async ({ page }) => {
    const pick = unsolvedFlop(DEFAULT_MATCHUP, level);
    const want = expectedView(DEFAULT_MATCHUP, pick.cards);
    await openRoute(page, 'explore');
    await expect(decision(page)).toBeVisible();
    await openFlop(page, pick.typed);
    await expect(notice(page)).toContainText(want.text);
    await expect(notice(page)).toHaveAttribute('data-level', level);
    if (level === 'strong') await expect(notice(page)).toContainText('Treat it as a rough guide.');
    else await expect(notice(page)).toHaveText(want.text);
    await expect(board(page, want.board)).toBeVisible();
    await expect(decision(page)).toBeVisible();
  });
}

test('a bad flop gets a plain message', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await openFlop(page, 'Ks9d');
  await expect((await openPicker(page)).getByRole('alert')).toHaveText('Use three cards, like Kh8c4d.');
  await openFlop(page, 'KsKs3h');
  await expect((await openPicker(page)).getByRole('alert')).toHaveText('That flop has the same card twice.');
});

interface RefAction {
  kind: PostflopActionKind;
  amount: number;
  potPct: number;
  aggFreq: number;
  child: number;
}
interface RefNode {
  type: DecodedChunkNode['type'];
  actions?: RefAction[];
}

test('a grid cell shows the frequencies the library tool reads for it', async ({ page }) => {
  // tests/fixtures/library: Q♣9♣6♣, written by scripts/library-reference.mjs from the tool's decoder
  const ref = JSON.parse(readFileSync(new URL('../tests/fixtures/library/reference.json', import.meta.url), 'utf8')) as {
    flop: { nodes: RefNode[] };
    cells: Record<string, Record<string, number[]>>;
  };
  const toAction = (a: RefAction): DecodedNodeAction => ({
    kind: a.kind,
    amount: a.amount,
    potPct: a.potPct,
    aggFreqPct: a.aggFreq * 100,
    childNodeIdx: a.child,
    label: '',
  });
  const nodes = ref.flop.nodes.map((n) => ({ ...n, actions: (n.actions ?? []).map(toAction) })) as unknown as DecodedChunkNode[];
  const open = findFirstMixedDecision(nodes).nodeIdx;
  const cells = ref.cells[open];
  expect(cells, `reference cells for node ${open}`).toBeDefined();
  // a mixed hand whose rounding is not on a knife edge
  const [hand, freqs] = Object.entries(cells).find(
    ([, f]) => f.filter((x) => x >= 5).length >= 2 && f.every((x) => Math.abs((x % 1) - 0.5) > 0.05),
  )!;
  const actions = (nodes[open] as { actions: DecodedNodeAction[] }).actions;

  // The committed fixture library (that one flop) stands in for the installed one.
  await serveFixtureLibrary(page);
  await openRoute(page, 'explore');
  await expect(board(page, 'queen of clubs, nine of clubs, six of clubs')).toBeVisible();
  await expect(decision(page)).toBeVisible();
  await showGrid(page);
  await expect(page.getByRole('button', { name: describeCellStrategy(hand, freqs, actions), exact: true })).toBeVisible();
});

test('a file that fails its check is not used, and Try again recovers', async ({ page }) => {
  let corrupt = true;
  await page.route(`**/library/**/${DEFAULT_MATCHUP}/${DEFAULT_FLOP}.spot`, async (route) => {
    if (!corrupt) return route.continue();
    return route.fulfill({ status: 200, body: Buffer.from('not the file'), contentType: 'application/octet-stream' });
  });
  await openRoute(page, 'explore');
  const alert = page.getByRole('alert').filter({ hasText: 'did not pass its check' });
  await expect(alert).toBeVisible();
  await expect(decision(page)).toBeHidden();
  corrupt = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(decision(page)).toBeVisible();
});
