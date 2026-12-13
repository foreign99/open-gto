import type { Locator, Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import { currentAsk, openLesson, stepHeading, tabTo, useFixtures } from './lesson-helpers';
import { sixPlayerOpeningShares } from './opening-shares';

// The seats lesson fixture uses every table step and question shape the real lesson needs.
test.use({ baseURL: DEV_URL });

const LESSON = 'seats-shape';
const FORMAT_KEY = 'opengto.format.v1';

test.beforeEach(async ({ page }) => {
  await useFixtures(page, 'lesson');
});

async function useNineSeats(page: Page): Promise<void> {
  await page.addInitScript((key) => localStorage.setItem(key, '9max'), FORMAT_KEY);
}

const seats = (page: Page): Locator => page.getByRole('group', { name: 'Seats at the table' }).getByRole('button');
const feedback = (page: Page): Locator => page.locator('.lesson-fb-line');
const continueButton = (page: Page): Locator => page.getByRole('button', { name: /^(Continue|Go to the questions)$/ });

/** The seat button by the start of its name, such as "BTN (" or "Seat 2 places". */
const seat = (page: Page, start: string): Locator => page.locator(`.lesson-table button[aria-label^="${start}"]`);

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

async function focusedLabel(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null);
}

/** Taps the three seats of steps 1 to 3 and moves on to the "Before the flop" step. */
async function passTapSteps(page: Page, nine = false): Promise<void> {
  await seat(page, 'Seat with the D marker').click();
  await continueButton(page).click();
  await seat(page, 'Seat 2 places').click();
  await continueButton(page).click();
  await seat(page, nine ? 'Seat 8 places' : 'Seat 5 places').click();
  await continueButton(page).click();
  await expect(stepHeading(page, /Before the flop/)).toBeFocused();
}

test('the first step starts with unnamed seats and the D marker, and a right tap names the button', async ({ page }) => {
  await openLesson(page, LESSON);
  await expect(seats(page)).toHaveCount(6);
  await expect(page.locator('.seat-table-dealer')).toHaveCount(1);
  for (const name of ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']) {
    await expect(page.locator(`.lesson-table button[aria-label*="${name} ("]`), name).toHaveCount(0);
  }
  await expect(page.locator('.lesson-table .seat-table-name').first()).toHaveText('?');
  await expect(seat(page, 'Seat with the D marker')).toBeVisible();

  await seat(page, 'Seat with the D marker').click();
  await expect(feedback(page)).toContainText('That is the button.');
  await expect(seat(page, 'BTN (button), right answer')).toBeVisible();
  await expect(continueButton(page)).toBeEnabled();
  // Every seat is locked now, but still focusable and still in the page.
  for (const button of await seats(page).all()) await expect(button).toHaveAttribute('aria-disabled', 'true');
});

test('a wrong seat says "Not that one. Try again." and the player can try again', async ({ page }) => {
  await openLesson(page, LESSON);
  await seat(page, 'Seat 2 places').click();
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  await expect(continueButton(page)).toBeDisabled();
  await expect(page.locator('.lesson-table button[aria-label*="your answer, wrong"]')).toHaveCount(1);
  await expect(seat(page, 'Seat 2 places')).toHaveAttribute('aria-disabled', 'true');
  await seat(page, 'Seat 3 places').click();
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  await seat(page, 'Seat with the D marker').click();
  await expect(feedback(page)).toContainText('That is the button.');
  await expect(continueButton(page)).toBeEnabled();
});

test('arrow keys move between seats without answering, and Space or Enter chooses', async ({ page }) => {
  await openLesson(page, LESSON);
  const group = page.getByRole('group', { name: 'Seats at the table' });
  await expect(group).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);

  await tabTo(page, seats(page).first());
  expect(await focusedLabel(page)).toBe('Seat 3 places to the left of the D marker');
  await page.keyboard.press('ArrowRight');
  expect(await focusedLabel(page)).toBe('Seat 4 places to the left of the D marker');
  await page.keyboard.press('ArrowDown');
  expect(await focusedLabel(page)).toBe('Seat 5 places to the left of the D marker');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  expect(await focusedLabel(page)).toBe('Seat 3 places to the left of the D marker');
  await page.keyboard.press('ArrowLeft');
  expect(await focusedLabel(page), 'wraps from the first seat to the last').toBe('Seat 2 places to the left of the D marker');
  await page.keyboard.press('Home');
  expect(await focusedLabel(page)).toBe('Seat 3 places to the left of the D marker');
  await page.keyboard.press('End');
  expect(await focusedLabel(page)).toBe('Seat 2 places to the left of the D marker');

  // Nothing was answered by moving.
  await expect(feedback(page)).toHaveCount(0);
  await expect(continueButton(page)).toBeDisabled();

  // Space chooses the focused seat (wrong), Enter chooses the right one.
  await page.keyboard.press('Space');
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  expect(await focusedLabel(page), 'focus stays on the seat').toContain('your answer, wrong');
  while ((await focusedLabel(page)) !== 'Seat with the D marker') await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(feedback(page)).toContainText('That is the button.');
});

test('the seats are a single tab stop', async ({ page }) => {
  await openLesson(page, LESSON);
  const stops = await seats(page).evaluateAll((els) => els.filter((el) => el.getAttribute('tabindex') === '0').length);
  expect(stops).toBe(1);
});

test('a seat name never gives the answer away', async ({ page }) => {
  await openLesson(page, LESSON);
  const names = await seats(page).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
  expect(names).toHaveLength(6);
  expect(names.filter((name) => /right answer|wrong|acts number|\(button\)/.test(name))).toEqual([]);
  expect(new Set(names).size).toBe(6);
});

test('on a phone the heading, the question and then the table come in that order', async ({ page }) => {
  await openLesson(page, LESSON);
  const order = await page.evaluate(() => {
    const heading = document.querySelector('.lesson-body h2');
    const ask = document.querySelector('.lesson-ask');
    const table = document.querySelector('.lesson-table');
    const before = (a: Element | null, b: Element | null) =>
      Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { headingAsk: before(heading, ask), askTable: before(ask, table) };
  });
  expect(order).toEqual({ headingAsk: true, askTable: true });
});

test('on a phone the table sits under the question, never above it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await openLesson(page, LESSON);
  const ask = (await page.locator('.lesson-ask').boundingBox())!;
  const table = (await page.locator('.lesson-table').boundingBox())!;
  expect(table.y).toBeGreaterThan(ask.y + ask.height - 1);
});

test('the legend lists only the seats that are named', async ({ page }) => {
  await openLesson(page, LESSON);
  await seat(page, 'Seat with the D marker').click();
  await continueButton(page).click();
  await seat(page, 'Seat 2 places').click();
  await continueButton(page).click();
  await expect(stepHeading(page, /The other seats/)).toBeFocused();
  const legend = page.getByRole('list', { name: 'Seat names' });
  await expect(legend.getByRole('listitem')).toHaveCount(3);
  await expect(legend).toContainText('Button');
  await expect(legend).not.toContainText('Cutoff');
  await seat(page, 'Seat 5 places').click();
  await expect(legend.getByRole('listitem')).toHaveCount(6);
  await expect(legend).toContainText('Under the gun');
  await expect(page.locator('.lesson-pot')).toHaveText('Pot 1.5 BB');
});

test('the blinds are held back until the step is answered', async ({ page }) => {
  await openLesson(page, LESSON);
  await seat(page, 'Seat with the D marker').click();
  await continueButton(page).click();
  await expect(stepHeading(page, /The blinds/)).toBeFocused();
  await expect(page.locator('.lesson-pot')).toHaveCount(0);
  await expect(page.locator('.lesson-table .seat-table-detail')).toHaveCount(0);
  await seat(page, 'Seat 2 places').click();
  await expect(page.locator('.lesson-pot')).toHaveText('Pot 1.5 BB');
  await expect(seat(page, 'SB (small blind)')).toContainText('0.5 BB');
  await expect(seat(page, 'BB (big blind)')).toContainText('1 BB');
});

test('Play numbers the seats in turn before the flop and shows the order in words', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openLesson(page, LESSON);
  await passTapSteps(page);
  await expect(continueButton(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  // The numbers arrive one by one, not all at once.
  await expect.poll(() => page.locator('.lesson-seat-badge[data-kind="order"]').count()).toBeGreaterThan(0);
  expect(await page.locator('.lesson-seat-badge[data-kind="order"]').count()).toBeLessThan(6);
  await expect(page.locator('.lesson-seat-badge[data-kind="order"]')).toHaveCount(6, { timeout: 10_000 });
  await expect(feedback(page)).toHaveText('Order: under the gun, hijack, cutoff, button, small blind, big blind');
  const badges = await page.locator('.lesson-table .lesson-seat').evaluateAll((els) =>
    els.map((el) => `${el.querySelector('.seat-table-name')?.textContent}:${el.querySelector('[data-kind="order"]')?.textContent}`),
  );
  expect(badges).toEqual(['UTG:1', 'HJ:2', 'CO:3', 'BTN:4', 'SB:5', 'BB:6']);
  await expect(continueButton(page)).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
});

test('with reduced motion Play shows every number at once, with no animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page, LESSON);
  await passTapSteps(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.lesson-seat-badge[data-kind="order"]')).toHaveCount(6);
  await expect(page.locator('.lesson-seat[data-lit]')).toHaveCount(0);
  await expect(feedback(page)).toContainText('Order: under the gun');
  await expect(continueButton(page)).toBeEnabled();
});

test('after the flop the small blind acts first, the button last, and the board appears', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page, LESSON);
  await passTapSteps(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await continueButton(page).click();
  await expect(stepHeading(page, /After the flop/)).toBeFocused();
  await expect(page.locator('.lesson-board')).toHaveCount(0);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const badges = await page.locator('.lesson-table .lesson-seat').evaluateAll((els) =>
    els.map((el) => `${el.querySelector('.seat-table-name')?.textContent}:${el.querySelector('[data-kind="order"]')?.textContent}`),
  );
  expect(badges).toEqual(['UTG:3', 'HJ:4', 'CO:5', 'BTN:6', 'SB:1', 'BB:2']);
  await expect(page.locator('.lesson-board')).toBeVisible();
  await expect(page.locator('.lesson-board').locator('> *')).toHaveCount(3);
  await expect(feedback(page)).toContainText('Order: small blind, big blind, under the gun');
});

test('the last step shows each seat raise share from the real chart, and no chart for the big blind', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page, LESSON);
  await passTapSteps(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await continueButton(page).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await continueButton(page).click();
  await expect(stepHeading(page, /Why it matters/)).toBeFocused();
  const detail = (name: string) =>
    page
      .locator('.lesson-table .lesson-seat')
      .filter({ has: page.locator('.seat-table-name', { hasText: new RegExp(`^${name}$`) }) })
      .locator('.seat-table-detail');
  // Each share is worked out from the shipped chart file, so a new solve needs no edit here.
  const shares = sixPlayerOpeningShares();
  expect([...shares.keys()]).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
  for (const [name, share] of shares) await expect(detail(name)).toHaveText(share);
  await expect(detail('BB')).toHaveText('no chart');
  await expect(continueButton(page)).toHaveText('Go to the questions');
});

test('the order plays at nine seats, with the three extra seats and the nine-seat legend', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await useNineSeats(page);
  await openLesson(page, LESSON);
  await expect(seats(page)).toHaveCount(9);
  await passTapSteps(page, true);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.lesson-seat-badge[data-kind="order"]')).toHaveCount(9);
  await expect(feedback(page)).toContainText('Order: under the gun, under the gun plus one, under the gun plus two, lojack, hijack, cutoff, button, small blind, big blind');
  await expect(page.getByRole('list', { name: 'Seat names' }).getByRole('listitem')).toHaveCount(9);
});

/** How to answer each question of the seats lesson. */
async function answerByAsk(page: Page, ask: string, wrong: boolean): Promise<void> {
  const tap = async (name: string, other: string) => seat(page, wrong ? other : name).click();
  const press = async (right: string, other: string) => page.keyboard.press(wrong ? other : right);
  if (ask.startsWith('Tap the seat that acts first')) return tap('UTG (', 'HJ (');
  if (ask.startsWith('Tap the seat that acts last after')) return tap('BTN (', 'SB (');
  if (ask.startsWith('The button, the small blind')) return tap('SB (', 'BB (');
  if (ask.startsWith('The hand ends')) return tap('SB (', 'BB (');
  if (ask.startsWith('Tap the lojack')) return tap('Seat 6 places', 'Seat 5 places');
  if (ask.startsWith('You are in the cutoff')) return press('2', '1');
  if (ask.startsWith('Which seat is one before')) return press('2', '1');
  if (ask.startsWith('You are the big blind')) return press('3', '1');
  throw new Error(`no answer for: ${ask}`);
}

test('a tap question takes one answer, marks it, and a miss comes back at the end', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const seen: string[] = [];
  let missed = false;
  for (let guard = 0; guard < 12 && (await page.locator('h2.lesson-question').count()) > 0; guard += 1) {
    const ask = await currentAsk(page);
    const isTap = (await seats(page).count()) > 0 && (await page.locator('.lesson-choices').count()) === 0;
    const miss = !missed && isTap && !seen.includes(ask);
    if (miss) missed = true;
    seen.push(ask);
    await answerByAsk(page, ask, miss);
    await expect(feedback(page)).toBeVisible();
    if (isTap) {
      // One answer is taken: every seat is locked and the right one is marked.
      await expect(page.locator('.lesson-table button[aria-label$="right answer"]')).toHaveCount(1);
      for (const button of await seats(page).all()) await expect(button).toHaveAttribute('aria-disabled', 'true');
      if (miss) {
        await expect(page.locator('.lesson-table button[aria-label$="your answer, wrong"]')).toHaveCount(1);
        await expect(feedback(page)).toContainText('Not quite.');
        await expect(page.getByText('This one will come back at the end.')).toBeVisible();
      }
    }
    await tabTo(page, page.getByRole('button', { name: /^(Next question|Finish)$/ }));
    await page.keyboard.press('Enter');
  }
  expect(missed, 'a tap question was missed').toBe(true);
  expect(new Set(seen).size).toBe(4);
  expect(seen.length).toBe(5);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeFocused();
});

test('a tap question shows the folded seats and the hero it is given', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  // Draw until the question with the cutoff and the folded seats comes up.
  for (let guard = 0; guard < 6; guard += 1) {
    const ask = await currentAsk(page);
    if (ask.startsWith('You are in the cutoff')) {
      await expect(page.locator('.lesson-seat[data-state="hero"]')).toHaveCount(1);
      await expect(page.locator('.lesson-seat[data-state="folded"]')).toHaveCount(2);
      await expect(page.getByRole('img', { name: 'UTG (under the gun), folded. HJ (hijack), folded. CO (cutoff), you' })).toBeVisible();
      await expect(page.locator('.lesson-table')).toContainText('You');
      return;
    }
    await answerByAsk(page, ask, false);
    await tabTo(page, page.getByRole('button', { name: /^(Next question|Finish)$/ }));
    await page.keyboard.press('Enter');
    if ((await page.locator('h2.lesson-question').count()) === 0) break;
  }
});

for (const nine of [false, true]) {
  test(`seats are at least 44 px across at ${nine ? 'nine' : 'six'} seats`, async ({ page }) => {
    if (nine) await useNineSeats(page);
    await openLesson(page, LESSON);
    await expect(seats(page)).toHaveCount(nine ? 9 : 6);
    const sizes = await seats(page).evaluateAll((els) =>
      els.map((el) => {
        const box = el.getBoundingClientRect();
        return Math.min(box.width, box.height);
      }),
    );
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(43.9);
  });
}

test('no step or question of the seats lesson scrolls sideways at 390 px, at six or nine seats', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page, LESSON);
  await expectNoSidewaysScroll(page, 'step 1');
  await passTapSteps(page);
  await expectNoSidewaysScroll(page, 'step 4');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expectNoSidewaysScroll(page, 'step 4 played');
  await continueButton(page).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expectNoSidewaysScroll(page, 'step 5 played');
  await continueButton(page).click();
  await expectNoSidewaysScroll(page, 'step 6');
  await continueButton(page).click();
  for (let guard = 0; guard < 6 && (await page.locator('h2.lesson-question').count()) > 0; guard += 1) {
    await expectNoSidewaysScroll(page, `question ${guard + 1}`);
    await answerByAsk(page, await currentAsk(page), false);
    await expectNoSidewaysScroll(page, `answered question ${guard + 1}`);
    await page.getByRole('button', { name: /^(Next question|Finish)$/ }).click();
  }
});

test('the nine-seat lesson never scrolls sideways at 390 px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await useNineSeats(page);
  await openLesson(page, LESSON);
  await passTapSteps(page, true);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expectNoSidewaysScroll(page, 'nine seats, order played');
});
