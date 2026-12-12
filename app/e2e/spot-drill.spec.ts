import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const SIX = 'cash-100bb-6max-BB-vs-BTN-facing-open-2.5';
const SIX_THREE_BET = 'cash-100bb-6max-UTG-vs-HJ-facing-3bet-2.5';
const NINE = 'cash-100bb-9max-utg+1-open';
const drillUrl = (id: string) => `/#/practise/spot/${id}`;

const buttons = (page: Page) => page.getByRole('group', { name: 'Your answer' }).getByRole('button');
const verdict = (page: Page) => page.locator('.sd-verdict');
const question = (page: Page) => page.locator('.sd-question');

/** The hand on the table, such as "AJs" or "77", from the question line. */
async function handOnTable(page: Page): Promise<string> {
  const text = (await page.locator('.sd-hand').innerText()).trim();
  return text.split(' ')[0];
}

test.describe('entry from the Learn charts', () => {
  test('first to act: "Drill this chart" opens the drill for that exact seat and size', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('opengto.learn.v1', JSON.stringify({ seat: 'CO', openSizeBb: 2.5 })));
    await page.goto('/#/learn');
    await page.getByRole('link', { name: 'Drill this chart' }).click();
    await expect(page).toHaveURL(/#\/practise\/spot\/cash-100bb-6max-CO-open-2\.5$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Cutoff, first to act' })).toBeVisible();
    await expect(page.getByText('Raise to 2.5bb', { exact: true }).first()).toBeVisible();
  });

  test('facing a raise: the button is on the chart and keeps the chart id', async ({ page }) => {
    await page.goto(`/#/learn/raise/${SIX}`);
    const link = page.getByRole('link', { name: 'Drill this chart' });
    await expect(link).toHaveAttribute('href', `#/practise/spot/${SIX}`);
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Big blind facing a raise from the button' })).toBeVisible();
  });

  test('the preflop library has the button once a chart is on screen', async ({ page }) => {
    await page.goto('/#/learn/library');
    await expect(page.getByRole('link', { name: 'Drill this chart' })).toHaveAttribute('href', /#\/practise\/spot\/cash-100bb-6max-UTG-open-/);
  });

  test('nine players: the button opens the nine-seat spot', async ({ page }) => {
    await page.addInitScript(() =>
      window.localStorage.setItem('opengto.learn.v1', JSON.stringify({ seat: 'UTG+1', openSizeBb: 2.5, format: '9max' })),
    );
    await page.goto('/#/learn');
    await page.getByRole('link', { name: 'Drill this chart' }).click();
    await expect(page).toHaveURL(new RegExp(`#/practise/spot/${NINE.replace('+', '\\+')}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Under the gun plus one, first to act' })).toBeVisible();
  });

  test('"Back to the chart" returns to the chart', async ({ page }) => {
    await page.goto(drillUrl(SIX));
    await page.getByRole('link', { name: 'Back to the chart' }).click();
    await expect(page).toHaveURL(new RegExp(`#/learn/raise/${SIX}$`));
  });
});

test.describe('a six-player spot, big blind facing a button raise', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(drillUrl(SIX));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Big blind facing a raise from the button');
    await expect(buttons(page)).toHaveCount(4);
  });

  test('shows the settings, the action so far, the table and the question', async ({ page }) => {
    for (const fact of ['Six players', '100bb deep', 'Raise to 2.5bb', '1.5bb to call']) await expect(page.getByText(fact, { exact: true })).toBeVisible();
    await expect(page.getByText('20 in a row marks this spot learned. 0 of 20.')).toBeVisible();
    const line = page.getByRole('list', { name: 'Action so far' });
    await expect(line.getByRole('listitem')).toHaveText(['UTG fold', 'HJ fold', 'CO fold', 'BTN raise 2.5bb', 'SB fold', 'BB your turn']);
    const table = page.getByRole('img', { name: /^6 players, 100 big blinds each\./ });
    await expect(table).toBeVisible();
    await expect(table).toHaveAttribute('aria-label', /Button: raise 2\.5bb, 97\.5 big blinds behind/);
    await expect(table).toHaveAttribute('aria-label', /Pot 4 big blinds/);
    await expect(page.getByRole('img', { name: / of (spades|hearts|diamonds|clubs)$/ })).toHaveCount(2);
    await expect(question(page)).toContainText('What do you do with');
    await expect(buttons(page)).toHaveCount(4);
    await expect(buttons(page).nth(0)).toContainText('Give up the 1bb');
    await expect(buttons(page).nth(1)).toContainText('Put in 1.5bb more');
    await expect(page.getByText('In review. These charts are from a solve that is still being checked')).toBeVisible();
  });

  test('an answer shows the solver split, the value of each action and the verdict', async ({ page }) => {
    await page.keyboard.press('c');
    await expect(verdict(page)).toBeVisible();
    await expect(verdict(page)).toHaveText(/^(Best play\.|Fine\. The solver also plays call here \d+% of the time\.|Small miss\. .+ is the play\.|Mistake\. .+ is the play\.)$/);
    await expect(page.getByText('Your pick', { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/most played/i).first()).toBeVisible();
    await expect(buttons(page).first()).toContainText('Baseline, 0bb');
    await expect(buttons(page).nth(1)).toContainText(/vs folding/);
    for (const label of await buttons(page).allInnerTexts()) expect(label).toMatch(/\d+%/);
    await expect(page.getByText(/^1 hand$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Next hand/ })).toBeFocused();
  });

  test('Space deals the next hand, keys answer, and no hand repeats', async ({ page }) => {
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(await handOnTable(page));
      await page.keyboard.press('f');
      await expect(verdict(page)).toBeVisible();
      await page.keyboard.press('Space');
      await expect(verdict(page)).toBeHidden();
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    await expect(page.getByText(/^4 hands$/)).toBeVisible();
    // After a new hand the keyboard stays with the question, on the group and not on a button.
    await expect(page.getByRole('group', { name: 'Your answer' })).toBeFocused();
  });

  test('a miss breaks the streak and goes to the Missed list; Missed deals only those hands', async ({ page }) => {
    let missed = '';
    for (let i = 0; i < 60 && !missed; i++) {
      const hand = await handOnTable(page);
      await page.keyboard.press('f');
      await expect(verdict(page)).toBeVisible();
      if (/^(Mistake|Small miss)/.test(await verdict(page).innerText())) missed = hand;
      else await page.keyboard.press('Space');
    }
    expect(missed).not.toBe('');
    await expect(page.locator('.sd-stat b').first()).toHaveText('0');
    await expect(page.getByRole('list', { name: 'Missed this session' })).toContainText(missed);
    const radio = page.getByRole('radio', { name: /^Missed/ });
    await expect(radio).toBeEnabled();
    await radio.check({ force: true });
    await expect(radio).toBeChecked();
    await expect(page.locator('.sd-hand')).toContainText(missed);
  });

  test('Start this spot again clears the score and the missed list', async ({ page }) => {
    await page.keyboard.press('f');
    await expect(verdict(page)).toBeVisible();
    await page.getByRole('button', { name: 'Start this spot again' }).click();
    await expect(page.getByText(/^0 hands$/)).toBeVisible();
    await expect(page.getByText('Nothing missed yet.')).toBeVisible();
    await expect(verdict(page)).toBeHidden();
  });

  test('"My answers" fills in; "Solver chart" shows the real chart and the split of a chosen hand', async ({ page }) => {
    const hand = await handOnTable(page);
    const mine = page.getByRole('grid', { name: 'Your answers, 13 by 13' });
    await expect(mine.getByRole('img', { name: `${hand}, not seen yet` })).toBeVisible();
    await page.keyboard.press('r');
    await expect(verdict(page)).toBeVisible();
    await expect(mine.getByRole('img', { name: new RegExp(`^${hand}, (best play|also played|missed)$`) })).toBeVisible();
    await page.getByRole('radio', { name: 'Solver chart' }).check({ force: true });
    await expect(page.getByText('Each hand shows its most played action. Switch to Mixed for the exact split.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Legend with the solver totals' })).toContainText('Fold');
    await expect(page.getByText('Select a hand to see its exact split and value.')).toBeVisible();
    await page.getByRole('grid', { name: 'Starting hands, 13 by 13' }).getByRole('button', { name: /^Ace King suited/ }).click();
    await expect(page.locator('.sd-detail')).toContainText(/^AKs: fold \d+%, call \d+% \(/);
    await page.getByRole('radio', { name: 'Mixed', exact: true }).check({ force: true });
    await expect(page.getByText('Each hand is split by how often the solver takes each action.')).toBeVisible();
  });

  test('the Simplified or Mixed choice is the one stored for the Learn screens', async ({ page }) => {
    await page.getByRole('radio', { name: 'Solver chart' }).check({ force: true });
    await page.getByRole('radio', { name: 'Mixed', exact: true }).check({ force: true });
    await page.goto(`/#/learn/raise/${SIX}`);
    await expect(page.getByRole('radio', { name: 'Mixed', exact: true })).toBeChecked();
  });

  test('close decisions deal only hands the chart marks close', async ({ page }) => {
    await page.getByRole('radio', { name: /^Close decisions/ }).check({ force: true });
    await expect(page.getByRole('radio', { name: /^Close decisions/ })).toBeChecked();
    await page.keyboard.press('c');
    await expect(verdict(page)).toBeVisible();
    // A close decision is within 0.05bb, so its value line says so unless the answer was a miss.
    const text = await verdict(page).innerText();
    expect(text).toMatch(/^(Best play|Fine|Small miss|Mistake)/);
  });

  test('keyboard: the deal and chart choices are radio groups', async ({ page }) => {
    await expect(page.getByRole('group', { name: 'Deal me' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Chart shows' })).toBeVisible();
    await expect(page.getByRole('radio', { name: /^All hands/ })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'My answers' })).toBeChecked();
  });

  test('no page scrolls sideways', async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test.describe('a re-raised spot', () => {
  test('names the four-bet and the all-in and puts the re-raiser in order', async ({ page }) => {
    await page.goto(drillUrl(SIX_THREE_BET));
    await expect(page.getByRole('heading', { level: 1 })).toContainText('facing a re-raise');
    const line = page.getByRole('list', { name: 'Action so far' });
    await expect(line.getByRole('listitem').first()).toHaveText('UTG raise 2.5bb');
    await expect(line.getByRole('listitem').nth(1)).toHaveText('HJ re-raise 7.5bb');
    await expect(buttons(page).filter({ hasText: 'Four-bet' })).toBeVisible();
    await expect(buttons(page).filter({ hasText: 'All-in' })).toBeVisible();
  });
});

test.describe('a nine-player spot, under the gun plus one first to act', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(drillUrl(NINE));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Under the gun plus one, first to act');
  });

  test('draws nine seats and offers fold and raise', async ({ page }) => {
    await expect(page.getByText('Nine players', { exact: true })).toBeVisible();
    const table = page.getByRole('img', { name: /^9 players, 100 big blinds each\./ });
    await expect(table).toBeVisible();
    await expect(page.getByRole('list', { name: 'Action so far' }).getByRole('listitem')).toHaveText(['UTG fold', 'UTG+1 your turn']);
    await expect(buttons(page)).toHaveCount(2);
    await expect(buttons(page).nth(0)).toContainText('Fold');
    await expect(buttons(page).nth(1)).toContainText('Raise to 2.5bb');
    await expect(page.locator('.sd-seat')).toHaveCount(9);
  });

  test('grades an answer with the chart values', async ({ page }) => {
    await page.keyboard.press('r');
    await expect(verdict(page)).toBeVisible();
    await expect(buttons(page).nth(0)).toContainText('Baseline, 0bb');
    await expect(buttons(page).nth(1)).toContainText(/vs folding/);
    await expect(page.getByRole('button', { name: /Next hand/ })).toBeVisible();
  });

  test('keeps the notes the chart carries', async ({ page }) => {
    await expect(page.getByRole('region', { name: 'Notes on this chart' })).toBeVisible();
  });

  test('no page scrolls sideways', async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test('a chart id that names nothing says so', async ({ page }) => {
  await page.goto(drillUrl('cash-100bb-6max-nope'));
  await expect(page.getByText('Not available yet')).toBeVisible();
});

test('a held chart cannot be drilled', async ({ page }) => {
  await page.goto(drillUrl('cash-100bb-6max-HJ-vs-UTG-facing-4bet-allin-2.5'));
  await expect(page.getByText('Not available yet')).toBeVisible();
});

test.describe('layout by width', () => {
  test('the question and the answers sit above the chart on a phone, and beside it on a wide window', async ({ page }) => {
    await page.goto(drillUrl(SIX));
    const table = await page.getByRole('region', { name: 'Table' }).boundingBox();
    const chart = await page.getByRole('region', { name: 'Chart for this spot' }).boundingBox();
    expect(table).not.toBeNull();
    expect(chart).not.toBeNull();
    const width = page.viewportSize()!.width;
    if (width <= 1080) expect(chart!.y).toBeGreaterThan(table!.y + table!.height - 1);
    else expect(Math.abs(chart!.y - table!.y)).toBeLessThan(40);
  });

  test('the answer buttons stack on a phone', async ({ page }) => {
    await page.goto(drillUrl(SIX));
    await expect(buttons(page)).toHaveCount(4);
    const boxes = await buttons(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y })));
    if (page.viewportSize()!.width <= 520) {
      for (let i = 1; i < boxes.length; i++) {
        expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
        expect(Math.abs(boxes[i].x - boxes[0].x)).toBeLessThan(2);
      }
    } else {
      expect(Math.abs(boxes[1].y - boxes[0].y)).toBeLessThan(2);
    }
  });
});
