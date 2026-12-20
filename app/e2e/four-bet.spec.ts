import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';
import { lineStrip, openSetupMenu, seatToAct } from './helpers';

/**
 * Walks a hand to the two four-bet charts: the three-bettor facing the sized four-bet, then the
 * opener facing the all-in. The pair of seats is read from the data, so a new export that holds
 * different charts back does not change what is tested.
 */
// Screenshots for review are taken at the window the layout is drawn for.
if (process.env.FOUR_BET_SHOTS) test.use({ viewport: { width: 1440, height: 900 } });

const dataset = JSON.parse(readFileSync(new URL('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json', import.meta.url), 'utf8'));
const status = JSON.parse(readFileSync(new URL('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json', import.meta.url), 'utf8'));

interface Chart {
  id: string;
  situation: string;
  heroSeat: string;
  villainSeat: string;
  totals: Record<string, number | undefined>;
}
const charts = dataset.charts as Chart[];
const isReady = (chart: Chart | undefined): chart is Chart => chart !== undefined && status.charts[chart.id]?.ready === true;
const offers = (chart: Chart, action: string) => (chart.totals[action] ?? 0) >= 0.05;
const find = (situation: string, hero: string, villain: string) => charts.find((c) => c.situation === situation && c.heroSeat === hero && c.villainSeat === villain);

const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const SUBJECT: Record<string, string> = { UTG: 'Under the gun', HJ: 'Hijack', CO: 'Cutoff', BTN: 'Button', SB: 'Small blind', BB: 'Big blind' };
const phrase = (seat: string) => (seat === 'UTG' ? 'under the gun' : `the ${SUBJECT[seat].toLowerCase()}`);

/** The first facing-3bet chart whose four-bet, all-in and the two charts after them are all ready and offered. */
const threeBet = charts.find((three) => {
  const four = find('facing-4bet', three.villainSeat, three.heroSeat);
  const five = find('facing-5bet-allin', three.heroSeat, three.villainSeat);
  return isReady(three) && offers(three, 'raise') && isReady(four) && offers(four, 'allin') && offers(four, 'call') && isReady(five) && offers(five, 'call');
});

/** The opener raises, the seats between fold, the three-bettor re-raises: the opener is to act. */
function lineToThreeBet(opener: string, bettor: string): string {
  const [o, b] = [SEATS.indexOf(opener), SEATS.indexOf(bettor)];
  return SEATS.slice(0, b + 1)
    .map((_, i) => (i < o ? 'f' : i === o || i === b ? 'r' : 'f'))
    .join(',');
}

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const title = (page: Page, text: string) => page.getByRole('heading', { level: 2, name: text });
const chip = (page: Page, seat: string, text: RegExp) => seatToAct(page, SUBJECT[seat]).getByRole('button', { name: text });

async function openThreeBet(page: Page): Promise<void> {
  expect(threeBet, 'the data has a facing-3bet chart whose four-bet line is ready and offered').toBeDefined();
  const { heroSeat: opener, villainSeat: bettor } = threeBet!;
  await page.goto(`/#/learn/library?t=6&s=2.5&a=${lineToThreeBet(opener, bettor)}`);
  await expect(title(page, `${SUBJECT[opener]} facing a re-raise from ${phrase(bettor)}`)).toBeVisible();
  await expect(grid(page)).toBeVisible();
}

test('a hand walks from the three-bet to the four-bet chart and on to the all-in chart', async ({ page }, testInfo) => {
  await openThreeBet(page);
  const { heroSeat: opener, villainSeat: bettor } = threeBet!;

  await chip(page, opener, /^4-bet/).click();
  await expect(title(page, `${SUBJECT[bettor]} facing a four-bet from ${phrase(opener)}`)).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'In review' })).toBeVisible();
  await expect(seatToAct(page, SUBJECT[bettor]).getByRole('button')).toHaveText([/^Fold/, /^Call/, /^All-in/]);
  await expect(page.getByRole('region', { name: 'By hand type' })).toBeVisible();
  if (process.env.FOUR_BET_SHOTS) await page.screenshot({ path: `${process.env.FOUR_BET_SHOTS}/facing-4bet-${testInfo.project.name}.png` });

  await chip(page, bettor, /^All-in/).click();
  await expect(title(page, `${SUBJECT[opener]} facing an all-in from ${phrase(bettor)}`)).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await expect(seatToAct(page, SUBJECT[opener]).getByRole('button')).toHaveText([/^Fold/, /^Call/]);
  await expect(lineStrip(page).getByRole('button', { name: new RegExp(`^Go back to ${bettor} all-in`) })).toBeVisible();
  if (process.env.FOUR_BET_SHOTS) await page.screenshot({ path: `${process.env.FOUR_BET_SHOTS}/facing-5bet-allin-${testInfo.project.name}.png` });

  await chip(page, opener, /^Call/).click();
  await expect(title(page, 'All-in before the flop')).toBeVisible();
});

test('a call of the four-bet ends at the flop, and a fold ends the hand', async ({ page }) => {
  await openThreeBet(page);
  const { heroSeat: opener, villainSeat: bettor } = threeBet!;
  await chip(page, opener, /^4-bet/).click();
  await chip(page, bettor, /^Call/).click();
  await expect(title(page, 'To the flop')).toBeVisible();
  await expect(page.locator('.of-flop').getByText(/in a four-bet pot/)).toBeVisible();

  await openThreeBet(page);
  await chip(page, opener, /^4-bet/).click();
  await chip(page, bettor, /^Fold/).click();
  await expect(title(page, `${SUBJECT[opener]} wins the pot`)).toBeVisible();
});

test('the four-bet charts open from their addresses', async ({ page }) => {
  const four = find('facing-4bet', threeBet!.villainSeat, threeBet!.heroSeat)!;
  await page.goto(`/#/learn/raise/${four.id}`);
  await expect(title(page, `${SUBJECT[four.heroSeat]} facing a four-bet from ${phrase(four.villainSeat)}`)).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(four.id));

  const five = find('facing-5bet-allin', threeBet!.heroSeat, threeBet!.villainSeat)!;
  await page.goto(`/#/learn/raise/${five.id}`);
  await expect(title(page, `${SUBJECT[five.heroSeat]} facing an all-in from ${phrase(five.villainSeat)}`)).toBeVisible();
  await expect(grid(page)).toBeVisible();
});

test('the Spots menu lists the four-bet spots the data reaches, and each one opens its chart', async ({ page }) => {
  await page.goto('/#/learn/library');
  await expect(grid(page)).toBeVisible();
  await openSetupMenu(page, 'Spots');
  const menu = page.getByRole('group', { name: 'Spots' });
  const fourBets = menu.getByRole('button', { name: /^[A-Z]+ facing a [A-Z]+ four-bet$/ });
  const allIns = menu.getByRole('button', { name: /^[A-Z]+ facing a [A-Z]+ all-in$/ });
  expect(await fourBets.count(), 'the menu has a four-bet spot').toBeGreaterThan(0);
  await fourBets.first().click();
  await expect(page.getByRole('heading', { level: 2, name: /facing a four-bet from/ })).toBeVisible();
  await expect(grid(page)).toBeVisible();
  await openSetupMenu(page, 'Spots');
  expect(await allIns.count(), 'the menu has an all-in after a four-bet spot').toBeGreaterThan(0);
  await allIns.first().click();
  await expect(page.getByRole('heading', { level: 2, name: /facing an all-in from/ })).toBeVisible();
  await expect(grid(page)).toBeVisible();
});

/** A held chart of the two new kinds that the hand walk would reach if it were ready. */
const heldAfterReadyLine = charts.find((c) => {
  if (status.charts[c.id]?.ready === true) return false;
  if (c.situation === 'facing-4bet') {
    const three = find('facing-3bet', c.villainSeat, c.heroSeat);
    return isReady(three) && offers(three, 'raise');
  }
  if (c.situation !== 'facing-5bet-allin') return false;
  const three = find('facing-3bet', c.heroSeat, c.villainSeat);
  const four = find('facing-4bet', c.villainSeat, c.heroSeat);
  return isReady(three) && offers(three, 'raise') && isReady(four) && offers(four, 'allin');
});

test('a held chart of the new kinds is not opened and says it is held', async ({ page }) => {
  test.skip(!heldAfterReadyLine, 'No held four-bet chart sits behind a ready line in this data');
  await page.goto(`/#/learn/raise/${heldAfterReadyLine!.id}`);
  await expect(title(page, 'No chart for this spot yet')).toBeVisible();
  await expect(page.getByText(/still held for review/).first()).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
});
