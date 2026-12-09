import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { handClassFromCards, readCloseHands, readLearnChart } from './drill';
import { openRoute, pickRadio } from './helpers';

export interface CoChart {
  chart: Map<string, number>;
  close: Set<string>;
}

export const raiseButton = (page: Page) => page.getByRole('button', { name: /^Raise/ });
export const foldButton = (page: Page) => page.getByRole('button', { name: /^Fold/ });
export const nextButton = (page: Page) => page.getByRole('button', { name: /^Next/ });
export const handLabel = (page: Page) => page.locator('.practise-hud-label');
export const offerCard = (page: Page) =>
  page.getByRole('region', { name: /^(Three|Four|Five) misses in the last five hands\.$/ });

/** The cutoff chart at 2.5 big blinds, read from Learn, so a test can tell which answer is a miss. */
export async function readCoChart(page: Page): Promise<CoChart> {
  await openRoute(page, 'learn');
  await pickRadio(page, 'CO (cutoff)');
  await pickRadio(page, '2.5 big blinds', { exact: true });
  const chart = await readLearnChart(page);
  const close = await readCloseHands(page);
  expect(chart.size).toBe(169);
  return { chart, close };
}

export async function startCoSession(page: Page): Promise<void> {
  await openRoute(page, 'practise');
  await pickRadio(page, 'CO (cutoff)', { exact: true });
  await pickRadio(page, '2.5 big blinds', { exact: true });
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
  await expect(handLabel(page)).toHaveText('1 of 20');
}

/** How many hands are answered, as the session bar counts them while a result shows. */
export async function answeredCount(page: Page): Promise<number> {
  const text = (await handLabel(page).textContent()) ?? '';
  const match = /^(\d+) of 20$/.exec(text.trim());
  if (!match) throw new Error(`Not a hand count: "${text}"`);
  return Number(match[1]);
}

/**
 * Answers the hand on screen by tapping. With `miss` it picks the less frequent action when
 * that is rare enough to be graded a miss; a second look is always answered the better way.
 * Returns true when the first attempt was graded a miss.
 */
export async function answerHand(page: Page, info: CoChart, miss: boolean): Promise<boolean> {
  await expect(raiseButton(page)).toBeEnabled();
  const retry = ((await handLabel(page).textContent()) ?? '').startsWith('Second look');
  const group = (await page.getByRole('group', { name: /^Your hand:/ }).getAttribute('aria-label')) ?? '';
  const hand = handClassFromCards(group);
  const raisePct = info.chart.get(hand) ?? 0;
  const lessOften = raisePct < 50 ? 'raise' : 'fold';
  const moreOften = lessOften === 'raise' ? 'fold' : 'raise';
  const lessShare = lessOften === 'raise' ? raisePct : 100 - raisePct;
  const canMiss = !retry && miss && lessShare < 20 && !info.close.has(hand);
  await (canMiss ? (lessOften === 'raise' ? raiseButton(page) : foldButton(page)) : moreOften === 'raise' ? raiseButton(page) : foldButton(page)).click();
  await expect(nextButton(page)).toBeVisible();
  const grade = ((await page.locator('[data-grade]').first().textContent()) ?? '').trim();
  return !retry && (grade === 'Rarely right' || grade === 'Mistake');
}

/**
 * Misses hands, going on to the next one after each result, until the struggle offer shows.
 * Fails if it has not shown after `limit` hands.
 */
export async function missUntilOffer(page: Page, info: CoChart, limit = 18): Promise<void> {
  for (let hands = 0; hands < limit; hands += 1) {
    await answerHand(page, info, true);
    if (await offerCard(page).isVisible()) return;
    await nextButton(page).click();
    await expect(raiseButton(page)).toBeVisible();
  }
  throw new Error(`The offer did not show in ${limit} hands`);
}
