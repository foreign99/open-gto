import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEV_URL } from './dev-url';
import { enterHandA, expectNoSidewaysScroll, SEAT, sizeOf, Taps } from './hands';

/** The development hook that draws a table with a bet at every seat. */
interface Hooked {
  __handTable?: { fixture: (n: number) => void };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The parts of the action panel that must stay where they are while the hand moves on. */
const FIXED = ['[data-act="fold"]', '[data-act="main"]', '[data-testid="presets"]', '.hb-amt', '.hb-skip'] as const;

async function fixedRows(page: Page): Promise<Record<string, Box | null>> {
  const found: Record<string, Box | null> = {};
  for (const selector of FIXED) found[selector] = await sizeOf(page, selector);
  return found;
}

function expectSameRows(now: Record<string, Box | null>, first: Record<string, Box | null>, where: string): void {
  for (const selector of FIXED) {
    const a = first[selector];
    const b = now[selector];
    expect(a, `${where}: ${selector} missing at the start`).not.toBeNull();
    expect(b, `${where}: ${selector} missing`).not.toBeNull();
    if (!a || !b) continue;
    for (const side of ['x', 'y', 'w', 'h'] as const) {
      expect(Math.abs(a[side] - b[side]), `${where}: ${selector} moved (${side}: ${a[side]} to ${b[side]})`).toBeLessThanOrEqual(1);
    }
  }
}

test.describe('the action panel', () => {
  test('fold, check or call, the sizes, the amount and Skip to stay in place from state to state', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);
    await taps.seat(SEAT.BTN);
    await taps.cards('As', 'Qs');
    // Wait for the panel to settle on its first action state.
    await expect(page.locator('[data-act="main"]')).toBeVisible();
    await page.waitForTimeout(400);
    const first = await fixedRows(page);

    // Facing the big blind with nobody in: a first raise.
    await taps.skipTo(SEAT.CO);
    await expect(page.getByTestId('who')).toContainText('Cutoff');
    await page.waitForTimeout(400);
    expectSameRows(await fixedRows(page), first, 'cutoff to open');

    // Facing a raise: a three-bet.
    await taps.preset('p2.5');
    await expect(page.getByTestId('who')).toContainText('Button');
    await page.waitForTimeout(400);
    expectSameRows(await fixedRows(page), first, 'facing an open');

    // Facing a three-bet, with a call to make.
    await taps.preset('x3');
    await taps.fold();
    await taps.fold();
    await expect(page.getByTestId('who')).toContainText('Cutoff');
    await page.waitForTimeout(400);
    expectSameRows(await fixedRows(page), first, 'facing a three-bet');

    // The flop: the first to act can check or bet.
    await taps.main();
    await taps.cards('Kh', '8c', '3d');
    await expect(page.getByTestId('who')).toContainText('Cutoff');
    await page.waitForTimeout(400);
    expectSameRows(await fixedRows(page), first, 'first to act on the flop');

    // Facing a bet.
    await taps.main();
    await taps.preset('b33');
    await expect(page.getByTestId('who')).toContainText('Cutoff');
    await page.waitForTimeout(400);
    expectSameRows(await fixedRows(page), first, 'facing a flop bet');
  });

  test('the sizes row always has six places, with the raise sizes in them when a raise is allowed', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);
    await taps.seat(SEAT.BTN);
    await taps.cards('As', 'Qs');
    const places = page.locator('[data-testid="presets"] .hb-pre');
    await expect(places).toHaveCount(6);
    await expect(page.locator('[data-testid="presets"] .hb-pre:not(.is-empty)')).not.toHaveCount(0);
    await taps.skipTo(SEAT.CO);
    await taps.preset('p2.5');
    await expect(places).toHaveCount(6);
    await expect(page.locator('[data-testid="presets"] .hb-pre:not(.is-empty)')).not.toHaveCount(0);
  });

  test('a mistyped amount says what is allowed, in big blinds or as a share of the pot', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the amount field is on the desktop panel; the phone has a keypad sheet');
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat[data-seat="6"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-cell').first()).toBeFocused();
    await page.keyboard.type('as');
    await page.keyboard.type('qs');
    await expect(page.getByTestId('who')).toContainText('to act');
    await page.keyboard.press('h');
    await page.keyboard.type('1');
    await expect(page.locator('#hb-line')).toContainText('The smallest raise here is to');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '% pot' }).click();
    await page.locator('[data-amt]').fill('300');
    await expect(page.locator('#hb-line')).not.toHaveClass(/is-bad/);
  });

  /** Seat on the button with A♠ Q♠, the folds skipped: the button is to act. */
  async function buttonToAct(page: Page): Promise<void> {
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat[data-seat="6"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.type('as');
    await page.keyboard.type('qs');
    await expect(page.getByTestId('who')).toContainText('to act');
    await page.keyboard.press('h');
    await expect(page.getByTestId('says')).toContainText('Button to act');
  }

  test('a typed amount over the stack is recorded as all-in', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the amount field is on the desktop panel; the phone has a keypad sheet');
    await buttonToAct(page);
    await page.keyboard.type('500');
    await expect(page.locator('[data-confirm]')).toHaveText('All-in for 100 BB');
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BTN raises to 100, all-in');
  });

  test('% pot facing a bet is a pot-sized raise after calling', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the amount field is on the desktop panel; the phone has a keypad sheet');
    await buttonToAct(page);
    await page.getByRole('button', { name: '% pot' }).click();
    await page.locator('[data-amt]').fill('100');
    // Unopened: the big blind is the bet faced, so pot is a raise to 1 + (1.5 + 1).
    await expect(page.locator('[data-confirm]')).toHaveText('Raise to 3.5 BB');
    await page.locator('[data-amt]').fill('');
    await page.locator('.hb-amt .hb-unit button').first().click();
    await page.locator('[data-amt]').fill('2.5');
    await page.locator('[data-amt]').press('Enter');
    await page.keyboard.press('f');
    await page.keyboard.press('c');
    await expect(page.getByTestId('says')).toContainText('Pick the flop');
    await page.keyboard.type('kh');
    await page.keyboard.type('8c');
    await page.keyboard.type('3d');
    await page.keyboard.type('2');
    await page.locator('[data-amt]').press('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BB bets 2');
    // A bet of 2 into 5.5: once called the pot is 9.5, so pot is a raise to 11.5.
    await page.getByRole('button', { name: '% pot' }).click();
    await page.locator('[data-amt]').fill('100');
    await expect(page.locator('[data-confirm]')).toHaveText('Raise to 11.5 BB');
    await page.locator('[data-amt]').press('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BTN raises to 11.5');
  });
});

test.describe('the table', () => {
  // Two of these tests draw the table through window.__handTable, which only a development build has.
  test.use({ baseURL: DEV_URL });

  test('is large enough, and shows one pot figure, stacks in the seats and no Fold words', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    const taps = new Taps(page, isMobile);
    await taps.seat(SEAT.BTN);
    await taps.cards('Ah', 'Kd');
    await taps.skipTo(SEAT.BTN);
    await taps.preset('p2.5');
    await taps.fold();
    await page.waitForTimeout(400);
    const wrap = await sizeOf(page, '.hb-tablewrap');
    expect(wrap).not.toBeNull();
    if (isMobile) {
      expect(wrap!.w).toBeGreaterThanOrEqual(389);
      expect(wrap!.h).toBeGreaterThanOrEqual(467);
    } else {
      expect(wrap!.w).toBeGreaterThanOrEqual(790);
      expect(wrap!.h).toBeGreaterThanOrEqual(494);
    }
    await expect(page.locator('.t2-pot:visible')).toHaveCount(1);
    expect(await page.locator('.t2-pot').innerText()).toMatch(/^Pot\s*4$/i);
    await expect(page.locator('.t2-seat[data-seat="6"] .st')).toHaveText('97.5');
    const tableText = await page.getByTestId('table').innerText();
    expect(tableText).not.toMatch(/fold/i);
    expect(await page.locator('[data-testid="table"] :text("Pot")').count()).toBe(1);
  });

  test('every seat and its bet are apart at six and nine seats', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat').first()).toBeVisible();
    const width = page.viewportSize()!.width;
    for (const seats of [6, 9]) {
      const result = await page.evaluate((n) => {
        (window as unknown as Hooked).__handTable?.fixture(n);
        const rect = (element: Element) => {
          const box = element.getBoundingClientRect();
          return { x: box.left, y: box.top, w: box.width, h: box.height, r: box.right, b: box.bottom };
        };
        const shown = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((element) => element.getClientRects().length > 0);
        const items: { group: string; name: string; x: number; y: number; w: number; h: number; r: number; b: number }[] = [];
        const pot = document.querySelector('.t2-pot');
        if (pot) items.push({ group: 'pot', name: 'pot', ...rect(pot) });
        shown('.t2-board .drill-card').forEach((element, i) => items.push({ group: 'board', name: `board${i}`, ...rect(element) }));
        shown('.t2-hero .drill-card').forEach((element, i) => items.push({ group: 'hero', name: `hero${i}`, ...rect(element) }));
        shown('.t2-bet').forEach((element) => items.push({ group: 'bet', name: `bet${element.dataset.bet}`, ...rect(element) }));
        shown('.t2-backs').forEach((element) => items.push({ group: 'backs', name: `backs${element.dataset.backs}`, ...rect(element) }));
        const dealer = document.querySelector('.t2-dealer');
        if (dealer) items.push({ group: 'dealer', name: 'dealer', ...rect(dealer) });
        const seatBoxes = shown('.t2-seat').map((element) => ({ name: `seat${element.dataset.seat}`, ...rect(element) }));
        const table = rect(document.querySelector('[data-testid="table"]')!);
        const pod = rect(document.querySelector('.t2-pod')!);
        return { items, seatBoxes, table, pod: pod.w, bets: shown('.t2-bet').length, seatCount: shown('.t2-seat').length };
      }, seats);

      expect(result.seatCount).toBe(seats);
      expect(result.bets, `a bet at every seat of ${seats}`).toBe(seats);

      const touching: string[] = [];
      const apart = (a: (typeof result.items)[number], b: (typeof result.items)[number]) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
      for (let i = 0; i < result.items.length; i++) {
        for (let j = i + 1; j < result.items.length; j++) {
          const a = result.items[i];
          const b = result.items[j];
          if (a.group === b.group && (a.group === 'board' || a.group === 'hero')) continue;
          if (apart(a, b)) touching.push(`${a.name}/${b.name}`);
        }
      }
      expect(touching, `${seats} seats: parts overlapping`).toEqual([]);

      // A seat circle must not sit over a bet, a pair of cards, the pot, the board or the dealer button.
      const covered: string[] = [];
      for (const seat of result.seatBoxes) {
        const cx = seat.x + seat.w / 2;
        const cy = seat.y + seat.h / 2;
        const radius = seat.w / 2;
        for (const item of result.items) {
          const dx = Math.max(item.x - cx, 0, cx - item.r);
          const dy = Math.max(item.y - cy, 0, cy - item.b);
          if (dx * dx + dy * dy < radius * radius - 4) covered.push(`${seat.name}/${item.name}`);
        }
      }
      expect(covered, `${seats} seats: seat circles over other parts`).toEqual([]);

      const outside = result.items.filter((item) => item.x < result.table.x - 0.5 || item.r > result.table.r + 0.5 || item.y < result.table.y - 0.5 || item.b > result.table.b + 0.5);
      expect(outside.map((item) => item.name), `${seats} seats: parts outside the table`).toEqual([]);
      const seatsOut = result.seatBoxes.filter((seat) => seat.x < -0.5 || seat.r > width + 0.5);
      expect(seatsOut.map((seat) => seat.name)).toEqual([]);
      if (isMobile) {
        const small = result.seatBoxes.filter((seat) => seat.w < 43.5 || seat.h < 43.5);
        expect(small.map((seat) => seat.name), `${seats} seats: seat circles under 44 px`).toEqual([]);
      }
      await expectNoSidewaysScroll(page, `${seats} seats`);
    }
  });

  test('parts have the sizes of the approved sample', async ({ page, isMobile }) => {
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat').first()).toBeVisible();
    await page.evaluate(() => (window as unknown as Hooked).__handTable?.fixture(6));
    const sizes = await page.evaluate(() => {
      const width = (selector: string) => document.querySelector<HTMLElement>(selector)!.getBoundingClientRect().width;
      const offset = (selector: string) => document.querySelector<HTMLElement>(selector)!.offsetWidth;
      const font = (selector: string) => parseFloat(getComputedStyle(document.querySelector(selector)!).fontSize);
      return {
        pod: width('.t2-pod'),
        label: font('.t2-pod .lb'),
        stack: font('.t2-pod .st'),
        pot: font('.t2-pot'),
        bet: font('.t2-bet'),
        board: offset('.t2-board .drill-card'),
        hero: offset('.t2-hero .drill-card'),
      };
    });
    const target = isMobile ? { pod: 48, board: 56, hero: 66, pot: 14, bet: 12 } : { pod: 62, board: 71, hero: 79, pot: 16, bet: 14 };
    expect(Math.abs(sizes.pod - target.pod), `seat circle ${sizes.pod}`).toBeLessThan(2);
    expect(Math.abs(sizes.board - target.board), `board card ${sizes.board}`).toBeLessThan(2.5);
    expect(Math.abs(sizes.hero - target.hero), `hero card ${sizes.hero}`).toBeLessThan(2.5);
    expect(Math.abs(sizes.pot - target.pot), `pot figure ${sizes.pot}`).toBeLessThan(1);
    expect(Math.abs(sizes.bet - target.bet), `bet figure ${sizes.bet}`).toBeLessThan(1);
    expect(sizes.label).toBeGreaterThanOrEqual(12);
    expect(sizes.stack).toBeGreaterThanOrEqual(11);
  });
});

test.describe('the phone layout', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(!isMobile, 'phone only');
  });

  // 640 tall: a small phone, where the table is at its lower limit and the panel must still fit.
  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 740 }, { width: 390, height: 640 }, { width: 360, height: 640 }]) {
    test(`nothing scrolls sideways and the log strip clears the panel at ${size.width} by ${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/hands');
      await expectNoSidewaysScroll(page, 'empty list');
      await enterHandA(page, new Taps(page, true));
      await page.goto('/#/hands');
      await expectNoSidewaysScroll(page, 'list');
      await page.goto('/#/hands/new');
      await expectNoSidewaysScroll(page, 'setup');
      const taps = new Taps(page, true);
      await taps.seat(SEAT.BTN);
      await taps.cards('Ah', 'Kd');
      await taps.skipTo(SEAT.BTN);
      await taps.preset('p2.5');
      await expectNoSidewaysScroll(page, 'action');
      const strip = await sizeOf(page, '.hb-strip');
      const panel = await sizeOf(page, '.hb-panel');
      expect(strip!.h).toBeLessThanOrEqual(44.5);
      expect(strip!.y + strip!.h, 'log strip ends above the panel').toBeLessThanOrEqual(panel!.y + 1);
      expect(panel!.y + panel!.h, 'panel ends inside the window').toBeLessThanOrEqual(size.height + 1);
      const table = await sizeOf(page, '.hb-tablewrap');
      expect(table!.y + table!.h, 'table ends above the strip').toBeLessThanOrEqual(strip!.y + 1);
      expect(table!.h, 'table keeps its lower limit').toBeGreaterThanOrEqual(259);
      await expect(page.locator('[data-act="main"]')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('[data-other]')).toBeInViewport({ ratio: 1 });
      await page.getByRole('button', { name: 'Other amount' }).tap();
      await expect(page.getByRole('dialog', { name: 'Other amount' })).toBeVisible();
      await expectNoSidewaysScroll(page, 'keypad');
    });
  }

  test('the replay has no dock and its step bar clears the page', async ({ page }) => {
    await page.goto('/#/hands');
    await enterHandA(page, new Taps(page, true));
    await page.locator('[data-replay]').tap();
    await expect(page.getByTestId('says')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Modes' })).toBeHidden();
    await expectNoSidewaysScroll(page, 'replay');
    const bar = await sizeOf(page, '.hb-steps');
    expect(bar!.y + bar!.h).toBeLessThanOrEqual(845);
  });
});
