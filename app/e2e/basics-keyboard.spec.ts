import type { Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import { currentAsk, openLesson, stepHeading, tabTo, useFixtures } from './lesson-helpers';

// A keyboard-only pass of the lesson that uses every kind of step and question. Nothing here
// clicks: Tab, the arrow keys, Space, Enter and the number keys do everything.
test.use({ baseURL: DEV_URL });

test.beforeEach(async ({ page }) => {
  await useFixtures(page, 'lesson');
});

const focusedAttr = (page: Page, name: string) => page.evaluate((attr) => document.activeElement?.getAttribute(attr) ?? '', name);

async function pressContinue(page: Page): Promise<void> {
  await tabTo(page, page.getByRole('button', { name: /^(Continue|Go to the questions)$/ }));
  await expect(page.getByRole('button', { name: /^(Continue|Go to the questions)$/ })).toBeEnabled();
  await page.keyboard.press('Enter');
}

/** Tabs into the seats and arrows round until the seat whose name starts with `start` has focus. */
async function chooseSeat(page: Page, start: string): Promise<void> {
  await tabTo(page, page.locator('.lesson-table button[tabindex="0"]'));
  for (let moves = 0; moves < 12 && !(await focusedAttr(page, 'aria-label')).startsWith(start); moves += 1) {
    await page.keyboard.press('ArrowRight');
  }
  expect(await focusedAttr(page, 'aria-label')).toMatch(new RegExp(`^${start}`));
  await page.keyboard.press('Space');
}

/** Tabs into the grid and arrows to a hand. */
async function chooseHand(page: Page, hand: string): Promise<void> {
  await tabTo(page, page.locator('.hand-grid button[tabindex="0"]'));
  const target = await page.locator(`.hand-grid [data-hand="${hand}"]`).evaluate((el) => ({
    row: Number((el as HTMLElement).dataset.row),
    col: Number((el as HTMLElement).dataset.col),
  }));
  for (let guard = 0; guard < 30; guard += 1) {
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { row: Number(el.dataset.row), col: Number(el.dataset.col) };
    });
    if (at.row === target.row && at.col === target.col) break;
    await page.keyboard.press(at.row < target.row ? 'ArrowDown' : at.row > target.row ? 'ArrowUp' : at.col < target.col ? 'ArrowRight' : 'ArrowLeft');
  }
  expect(await focusedAttr(page, 'data-hand')).toBe(hand);
  await page.keyboard.press('Enter');
}

/** What the ringed hand's cell says, so a raise-or-fold answer can be read off the chart. */
async function ringedWords(page: Page): Promise<string> {
  await expect(page.locator('.hand-grid-ring')).toBeVisible();
  return page.evaluate(() => {
    const ring = document.querySelector<HTMLElement>('.hand-grid-ring')!;
    const row = ring.style.getPropertyValue('--ring-row');
    const col = ring.style.getPropertyValue('--ring-col');
    return document.querySelector(`.hand-grid [data-row="${row}"][data-col="${col}"]`)!.getAttribute('aria-label') ?? '';
  });
}

async function answerRead(page: Page): Promise<void> {
  const raise = /always raise/i.test(await ringedWords(page));
  await page.keyboard.press(raise ? '1' : '2');
}

async function nextQuestion(page: Page): Promise<void> {
  await expect(page.locator('.lesson-fb-line')).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: /^(Next question|Finish)$/ }));
  await page.keyboard.press('Enter');
}

test('every kind of step and question can be done with the keyboard alone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page, 'fixture-lesson');

  await expect(stepHeading(page, /The idea/)).toBeVisible();
  await pressContinue(page);

  // table-tap: a wrong seat first, then the right one.
  await expect(stepHeading(page, /The button/)).toBeFocused();
  await chooseSeat(page, 'Seat 3 places');
  await expect(page.locator('.lesson-fb-line')).toHaveText('Not that one. Try again.');
  await chooseSeat(page, 'Seat with the D marker');
  await expect(page.locator('.lesson-fb-line')).toHaveText('That is the button.');
  await pressContinue(page);

  // table-order.
  await expect(stepHeading(page, /Order of play/)).toBeFocused();
  await tabTo(page, page.getByRole('button', { name: 'Play', exact: true }));
  await page.keyboard.press('Enter');
  await expect(page.locator('.lesson-seat-badge[data-kind="order"]')).toHaveCount(6);
  await pressContinue(page);

  // choice.
  await expect(stepHeading(page, /Count the seats/)).toBeFocused();
  await page.keyboard.press('2');
  await expect(page.locator('.lesson-fb-line')).toContainText('Three');
  await pressContinue(page);

  // grid-find with a named hand.
  await expect(stepHeading(page, /Find a hand/)).toBeFocused();
  await chooseHand(page, '77');
  await expect(page.locator('.lesson-fb-line')).toContainText('Pocket sevens');
  await pressContinue(page);

  // grid-read.
  await expect(stepHeading(page, /Read the chart/)).toBeFocused();
  await expect(page.getByRole('group', { name: /^Your hand: / })).toBeVisible();
  await answerRead(page);
  await expect(page.locator('.lesson-fb-line')).toContainText('That is what the chart says.');
  await pressContinue(page);

  // The questions: whichever four are drawn, each is answered by keyboard.
  const seen: string[] = [];
  for (let guard = 0; guard < 8 && (await page.locator('h2.lesson-question').count()) > 0; guard += 1) {
    const ask = await currentAsk(page);
    seen.push(ask);
    if (ask.startsWith('Tap the seat that acts first')) await chooseSeat(page, 'UTG');
    else if (ask.startsWith('The hand ends')) await chooseSeat(page, 'SB');
    else if (/cutoff.*how many/i.test(ask)) await page.keyboard.press('2');
    else if (ask.startsWith('Which seat is one before')) await page.keyboard.press('2');
    else if (ask.includes('suited hand')) await chooseHand(page, 'AKs');
    else if (ask.includes('only some of the time')) {
      const mixed = await page.locator('.hand-grid .open-cell:not(.open-cell-fold):not(.open-cell-full)').first().getAttribute('data-hand');
      await chooseHand(page, mixed!);
    } else if (ask.includes('white diamond')) {
      const close = await page.locator('.hand-grid button:has(.hand-grid-close)').first().getAttribute('data-hand');
      await chooseHand(page, close!);
    } else if (/raise or fold/.test(ask)) await answerRead(page);
    else throw new Error(`no keyboard answer for: ${ask}`);
    await nextQuestion(page);
  }
  expect(seen.length).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeFocused();
});
