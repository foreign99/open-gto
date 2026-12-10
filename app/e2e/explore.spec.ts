import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { DecodedChunkNode, DecodedNodeAction, PostflopActionKind } from '@schema/postflop.types';
import { describeCellStrategy, findFirstMixedDecision } from '../src/lib/postflop';
import { expect, test } from './fixtures';
import { board, notice, picker, typeFlop } from './explore-helpers';
import { openRoute, visibleText } from './helpers';

// Runs on the pilot library installed with scripts/install-library.mjs (BTN vs BB, five flops).
const BANNED_TERMS = /\b(IP|OOP|SRP|3BP)\b|exploitability/i;
const CHECK_BUTTON = /^Check, \d+% of the time$/;
const CALL_BUTTON = /^Call, \d+% of the time$/;
const decision = (page: Page) => page.getByRole('region', { name: 'Current decision' });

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

test('Explore opens a solved flop for the button against the big blind', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(board(page, 'king of clubs, nine of diamonds, three of hearts')).toBeVisible();
  await expect(picker(page).getByRole('button', { name: 'Button', pressed: true })).toBeVisible();
  await expect(decision(page).getByRole('heading', { name: /to act$/ })).toBeVisible();
  await expect(notice(page)).toHaveText('');
  await expect(page.getByRole('region', { name: 'About this solve' })).toContainText('a third of the pot or three quarters');
  await expectPlainWords(page);
});

test('a suit-relabelled flop opens the same solve in the suits typed, with no notice', async ({ page }) => {
  await openRoute(page, 'explore');
  const exact = await actionNames(page);
  await openFlop(page, 'Ks9h3c');
  await expect(board(page, 'king of spades, nine of hearts, three of clubs')).toBeVisible();
  await expect(notice(page)).toHaveText('');
  expect(await actionNames(page)).toEqual(exact);

  // Turn and river on the relabelled flop: the stored turn comes back in the typed suits.
  test.setTimeout(120_000);
  await checkDownTo(page, 'Pick the turn card');
  await page.getByRole('region', { name: 'Pick the turn card' }).getByRole('button', { name: 'Two of spades', exact: true }).click();
  await expect(board(page, 'king of spades, nine of hearts, three of clubs, two of spades')).toBeVisible();
  await checkDownTo(page, 'Pick the river card');
  await page.getByRole('region', { name: 'Pick the river card' }).getByRole('button', { name: 'Four of diamonds', exact: true }).click();
  await expect(page.getByText(/This river was solved just now in your browser/)).toBeVisible({ timeout: 30_000 });
  await expectPlainWords(page);
});

test('an unsolved flop opens the closest solved flop and says so', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await openFlop(page, 'Ks8d3h');
  await expect(notice(page)).toHaveText(
    'Showing K♣ 9♦ 3♥, the closest solved flop to K♠ 8♦ 3♥.',
  );
  await expect(board(page, 'king of clubs, nine of diamonds, three of hearts')).toBeVisible();
  await expect(decision(page)).toBeVisible();

  await expect(notice(page)).toHaveAttribute('data-level', 'mild');

  await openFlop(page, 'Kh9d3d');
  await expect(notice(page)).toHaveText(
    'No solved flop for this match-up has the same suits and pairing as K♥ 9♦ 3♦ yet. Try another flop.',
  );
});

test('a flop with a different high card gets a stronger notice', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await openFlop(page, 'Ac9d3h');
  await expect(notice(page)).toHaveText(
    'Showing K♣ 9♦ 3♥, the closest solved flop to A♣ 9♦ 3♥. It has a different high card. Treat it as a rough guide.',
  );
  await expect(notice(page)).toHaveAttribute('data-level', 'strong');
  await expect(board(page, 'king of clubs, nine of diamonds, three of hearts')).toBeVisible();
});

test('a bad flop gets a plain message', async ({ page }) => {
  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await openFlop(page, 'Ks9d');
  await expect(picker(page).getByRole('alert')).toHaveText('Use three cards, like Kh8c4d.');
  await openFlop(page, 'KsKs3h');
  await expect(picker(page).getByRole('alert')).toHaveText('That flop has the same card twice.');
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

  await openRoute(page, 'explore');
  await expect(decision(page)).toBeVisible();
  await openFlop(page, 'Qc9c6c');
  await expect(board(page, 'queen of clubs, nine of clubs, six of clubs')).toBeVisible();
  await page.getByRole('button', { name: '13 by 13 grid' }).click();
  await expect(page.getByRole('button', { name: describeCellStrategy(hand, freqs, actions), exact: true })).toBeVisible();
});

test('a file that fails its check is not used, and Try again recovers', async ({ page }) => {
  let corrupt = true;
  await page.route('**/library/**/Kc9d3h.spot', async (route) => {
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
