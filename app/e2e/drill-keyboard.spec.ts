import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  gradesPossibleFor,
  handClassFromCards,
  isCorrect,
  parseRevealPercent,
  readCloseHands,
  readLearnChart,
  type Answer,
  type GradeName,
} from './drill';
import { freshLoad, openRoute, pickRadio } from './helpers';

const finished = (page: Page) => page.getByRole('heading', { name: 'Session finished' });
const raiseButton = (page: Page) => page.getByRole('button', { name: /^Raise/ });
const nextButton = (page: Page) => page.getByRole('button', { name: /^Next/ });
const GRADES = ['Best', 'Fine', 'Rarely right', 'Mistake'] as const;

interface Played {
  retry: boolean;
  hand: string;
  answer: Answer;
  grade: GradeName;
  shownPercent: number;
}

async function pickCoSetup(page: Page): Promise<void> {
  await pickRadio(page, 'CO (cutoff)', { exact: true });
  await pickRadio(page, '2.5 big blinds', { exact: true });
}

/** Plays every card by keyboard. The first rare-enough hand is answered wrongly on purpose. */
async function playSession(page: Page, chart: Map<string, number>, close: Set<string>): Promise<Played[]> {
  const played: Played[] = [];
  let missedOnPurpose = false;
  for (let guard = 0; guard < 60; guard += 1) {
    await expect(raiseButton(page).or(finished(page))).toBeVisible();
    if (await finished(page).isVisible()) break;

    const label = (await page.getByText(/^(\d+ of \d+|Second look at a missed hand.*)$/).first().textContent()) ?? '';
    const retry = label.startsWith('Second look');
    const groupName = (await page.getByRole('group', { name: /^Your hand:/ }).getAttribute('aria-label')) ?? '';
    const hand = handClassFromCards(groupName);
    const expectedRaise = chart.get(hand);
    expect(expectedRaise, `${hand} is on the Learn chart`).toBeDefined();
    const raisePct = expectedRaise ?? 0;

    const lessOften: Answer = raisePct < 50 ? 'raise' : 'fold';
    const moreOften: Answer = lessOften === 'raise' ? 'fold' : 'raise';
    // A close decision is graded fine whichever way it is answered, so it cannot be missed on purpose.
    const rareEnough = (lessOften === 'raise' ? raisePct : 100 - raisePct) < 20 && !close.has(hand);
    let answer = moreOften;
    if (!retry && !missedOnPurpose && rareEnough) {
      answer = lessOften;
      missedOnPurpose = true;
    }
    await page.keyboard.press(answer === 'raise' ? 'r' : 'f');

    await expect(nextButton(page)).toBeVisible();
    await expect(page.getByText(`You chose ${answer === 'raise' ? 'Raise' : 'Fold'}.`)).toBeVisible();
    await expect(page.getByText(/^On the chart: /)).toBeVisible();
    const grade = ((await page.locator('[data-grade]').first().textContent()) ?? '').trim() as GradeName;
    expect(GRADES).toContain(grade);
    const sentence = (await page.getByText(/^The solver /).first().textContent()) ?? '';
    const { value: shownRaise, tolerance } = parseRevealPercent(sentence);
    expect(Math.abs(shownRaise - raisePct), `${hand} reveal vs Learn chart`).toBeLessThanOrEqual(1);

    const chosenShown = answer === 'raise' ? shownRaise : 100 - shownRaise;
    const allowed = gradesPossibleFor(chosenShown, tolerance);
    if (close.has(hand) && allowed.some((g) => g === 'Rarely right' || g === 'Mistake')) allowed.push('Fine');
    expect(allowed, `${hand} ${answer} at ${chosenShown}% shown ${grade}`).toContain(grade);
    played.push({ retry, hand, answer, grade, shownPercent: chosenShown });

    await page.keyboard.press('Space');
  }
  expect(missedOnPurpose, 'the session dealt a hand rare enough to miss on purpose').toBe(true);
  return played;
}

test('a keyboard-only session: grades follow the rule, misses return, results add up', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the keyboard session runs on desktop');

  // Read the chart first so every reveal can be predicted.
  await openRoute(page, 'learn');
  await pickRadio(page, 'CO (cutoff)');
  await pickRadio(page, '2.5 big blinds', { exact: true });
  const chart = await readLearnChart(page);
  const close = await readCloseHands(page);
  expect(chart.size).toBe(169);

  await openRoute(page, 'practise');
  await pickCoSetup(page);
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
  await expect(page.getByText('1 of 20')).toBeVisible();
  await expect(raiseButton(page)).toBeFocused();
  await expect(page.getByText('Progress will not be saved in this browser.')).toHaveCount(0);

  // Keys do nothing while a dialog is open: the question stays unanswered.
  await page.getByRole('button', { name: 'Quick guide' }).click();
  await expect(page.getByRole('dialog', { name: 'Quick guide' })).toBeVisible();
  await page.keyboard.press('r');
  await page.keyboard.press('f');
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Quick guide' })).toBeHidden();
  await expect(page.getByText('1 of 20')).toBeVisible();
  await expect(raiseButton(page)).toBeVisible();
  await expect(nextButton(page)).toHaveCount(0);
  await raiseButton(page).focus(); // closing the guide returns focus to its opener

  const played = await playSession(page, chart, close);
  await expect(finished(page)).toBeVisible();

  const first = played.filter((p) => !p.retry);
  const retries = played.filter((p) => p.retry);
  const right = first.filter((p) => isCorrect(p.grade)).length;
  const missed = first.filter((p) => !isCorrect(p.grade));
  expect(first).toHaveLength(20);
  expect(missed.length).toBeGreaterThan(0);

  // Every miss comes back as a second look, and the end screen counts first attempts only.
  // (A miss on the very last card of the session is not asked again.)
  const lastPlayed = played[played.length - 1];
  const lastIsFirstMiss = !lastPlayed.retry && !isCorrect(lastPlayed.grade);
  const expectedRetries = lastIsFirstMiss ? missed.slice(0, -1) : missed;
  expect(retries.map((p) => p.hand).sort()).toEqual(expectedRetries.map((p) => p.hand).sort());
  await expect(page.getByText(`You got ${right} of ${first.length} right the first time.`)).toBeVisible();
  const review = page.locator('section[aria-labelledby="practise-missed"] > ul > li');
  await expect(review).toHaveCount(missed.length);
  for (const miss of missed) {
    await expect(page.locator('section[aria-labelledby="practise-missed"]')).toContainText(miss.hand);
  }

  // Progress shows on the setup screen and survives a reload.
  await page.getByRole('button', { name: 'Change seat or size' }).click();
  const coRow = page.getByRole('listitem').filter({ hasText: /^CO/ });
  await expect(coRow).toContainText(`(${right} of ${first.length})`);
  await expect(page.getByRole('heading', { name: `Hands to review (${missed.length})` })).toBeVisible();

  await freshLoad(page, '/#/practise');
  await expect(page.getByRole('heading', { name: 'Your answers so far' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: /^CO/ })).toContainText(`(${right} of ${first.length})`);
  await expect(page.getByRole('heading', { name: `Hands to review (${missed.length})` })).toBeVisible();

  // Reset asks first, then clears everything.
  await page.getByRole('button', { name: 'Reset progress' }).click();
  await page.getByRole('button', { name: 'Keep my progress' }).click();
  await expect(page.getByRole('heading', { name: `Hands to review (${missed.length})` })).toBeVisible();
  await page.getByRole('button', { name: 'Reset progress' }).click();
  await page.getByRole('button', { name: 'Yes, reset' }).click();
  await expect(page.getByText('No answers yet')).toHaveCount(5);
  await expect(page.getByRole('heading', { name: /^Hands to review/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reset progress' })).toHaveCount(0);

  await freshLoad(page, '/#/practise');
  await expect(page.getByText('No answers yet')).toHaveCount(5);
});
