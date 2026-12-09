import type { Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import {
  answerHand,
  answeredCount,
  handLabel,
  missUntilOffer,
  nextButton,
  offerCard,
  raiseButton,
  readCoChart,
  startCoSession,
  type CoChart,
} from './drill-misses';
import { PROGRESS_KEY, TICKET_KEY, useFixtures } from './lesson-helpers';

// The drill runs on the dev server, and the fixture lessons exist only there.
test.use({ baseURL: DEV_URL });
test.setTimeout(240_000);

const ENTRY = 'Start from the basics';
const PAUSE_KEY = 'opengto.drillPause.v1';
const finished = (page: Page) => page.getByRole('heading', { name: 'Session finished' });
const hudStats = (page: Page) => page.locator('.practise-hud-stats');

test.beforeEach(async ({ page }) => {
  await useFixtures(page, 'two');
});

const session = (page: Page, key: string) => page.evaluate((k) => sessionStorage.getItem(k), key);
const stored = async (page: Page, key: string) => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null');

/** Misses `count` hands in a row, moving on after each, and checks the offer stays away. */
async function missHandsWithoutOffer(page: Page, info: CoChart, count: number): Promise<void> {
  for (let done = 0; done < count; done += 1) {
    await answerHand(page, info, true);
    await expect(offerCard(page), 'the offer is not shown a second time').toHaveCount(0);
    await nextButton(page).click();
    await expect(raiseButton(page)).toBeVisible();
  }
}

test.describe('the struggle offer', () => {
  test('shows once after three misses; taking it pauses the drill and back resumes it at the same hand', async ({ page }) => {
    const info = await readCoChart(page);
    await startCoSession(page);
    await missUntilOffer(page, info);

    await expect(offerCard(page)).toHaveCount(1);
    await expect(offerCard(page)).toContainText(
      'If seat names or the chart are new to you, the basics take about five minutes. Your drill will be waiting.',
    );
    // The offer never takes focus: the way on is still where it was.
    await expect(nextButton(page)).toBeFocused();
    const answered = await answeredCount(page);
    const stats = await hudStats(page).innerText();

    await offerCard(page).getByRole('link', { name: ENTRY }).click();
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    const paused = JSON.parse((await session(page, PAUSE_KEY)) ?? 'null');
    expect(paused).toMatchObject({ version: 1, kind: 'normal', offerShown: true });
    // Taking the offer is not a dismissal.
    expect((await stored(page, PROGRESS_KEY))?.offer?.dismissed ?? 0).toBe(0);
    // The next card is a new hand, or a second look at an earlier miss; the label says which.
    const ticket = JSON.parse((await session(page, TICKET_KEY)) ?? 'null');
    expect(ticket).toMatchObject({ lessonId: 'seats', route: '/practise' });
    const nextIsNew = ticket.label === `your drill, hand ${answered + 1} of 20`;
    expect(nextIsNew || ticket.label === `your drill, ${answered} of 20 done`, ticket.label).toBe(true);

    await page.getByRole('link', { name: `Back to ${ticket.label}` }).click();
    await expect(page).toHaveURL(/#\/practise$/);
    await expect(handLabel(page)).toHaveText(
      nextIsNew ? `${answered + 1} of 20` : `Second look at a missed hand (${answered} of 20 done)`,
    );
    await expect(raiseButton(page)).toBeVisible();
    expect((await hudStats(page).innerText()).replace(/\s+/g, ' ')).toBe(stats.replace(/\s+/g, ' '));
    expect(await session(page, PAUSE_KEY)).toBeNull();

    // Used up for this session: more misses do not bring it back, even after the lesson visit.
    await missHandsWithoutOffer(page, info, 6);
  });

  test('a Ctrl+click or middle click opens the lesson in a new tab and leaves the drill in this tab alone', async ({ page, context, isMobile }) => {
    test.skip(isMobile, 'modified clicks are a desktop thing');
    const info = await readCoChart(page);
    await startCoSession(page);
    await missUntilOffer(page, info);
    const link = offerCard(page).getByRole('link', { name: ENTRY });

    for (const click of [{ modifiers: ['ControlOrMeta' as const] }, { button: 'middle' as const }]) {
      const opened = context.waitForEvent('page');
      await link.click(click);
      const tab = await opened;
      await tab.close();
      await expect(page).toHaveURL(/#\/practise$/);
      expect(await session(page, PAUSE_KEY), 'no pause saved in this tab').toBeNull();
      expect(await session(page, TICKET_KEY), 'no return ticket saved in this tab').toBeNull();
    }
    await expect(nextButton(page)).toBeVisible();
  });

  test('"Not now" hides it, is remembered, and the offer does not come back in this or a new session', async ({ page }) => {
    const info = await readCoChart(page);
    await startCoSession(page);
    await missUntilOffer(page, info);
    await offerCard(page).getByRole('button', { name: 'Not now' }).click();
    await expect(offerCard(page)).toHaveCount(0);
    const offer = (await stored(page, PROGRESS_KEY))?.offer;
    expect(offer?.dismissed).toBe(1);
    expect(Number.isNaN(Date.parse(offer?.lastDismissedAt))).toBe(false);

    // The answer was never blocked: the way on still works.
    await nextButton(page).click();
    await expect(raiseButton(page)).toBeVisible();
    await missHandsWithoutOffer(page, info, 6);

    // A new session within 7 days of "Not now" stays quiet too.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Set up a session' })).toBeVisible();
    await startCoSession(page);
    await missHandsWithoutOffer(page, info, 6);
  });

  test('keys still mean "Next hand" while it is on screen, and Tab reaches its buttons', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the keyboard pass runs on desktop');
    const info = await readCoChart(page);
    await startCoSession(page);
    await missUntilOffer(page, info);
    const answered = await answeredCount(page);

    const take = offerCard(page).getByRole('link', { name: ENTRY });
    const notNow = offerCard(page).getByRole('button', { name: 'Not now' });
    // Focus starts on "Next hand", after the card in reading order: Shift+Tab walks back to it.
    for (let presses = 0; presses < 4 && !(await take.evaluate((el) => el === document.activeElement)); presses += 1) {
      await page.keyboard.press('Shift+Tab');
    }
    await expect(take).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(notNow).toBeFocused();

    // "Not now" removes the card; focus lands on the way on, not on the page.
    await page.keyboard.press('Enter');
    await expect(offerCard(page)).toHaveCount(0);
    await expect(nextButton(page)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(raiseButton(page)).toBeVisible();
    await expect(offerCard(page)).toHaveCount(0);
    expect(answered).toBeGreaterThanOrEqual(3);
  });

  test('is not shown once the dependent lessons are passed', async ({ page }) => {
    const info = await readCoChart(page);
    const at = new Date().toISOString();
    await page.evaluate(
      ([key, text]) => localStorage.setItem(key, text),
      [PROGRESS_KEY, JSON.stringify({ version: 1, passed: { seats: at, chart: at }, offer: { dismissed: 0, lastDismissedAt: null }, opened: true })],
    );
    await startCoSession(page);
    await missHandsWithoutOffer(page, info, 7);
  });
});

test.describe('other entries in the drill', () => {
  test('the text button during a hand pauses the drill and back returns to the same hand', async ({ page }) => {
    const info = await readCoChart(page);
    await startCoSession(page);
    await answerHand(page, info, false);
    await nextButton(page).click();
    await expect(handLabel(page)).toHaveText('2 of 20');
    const hand = await page.getByRole('group', { name: /^Your hand:/ }).getAttribute('aria-label');

    await page.locator('.practise-under').getByRole('link', { name: ENTRY }).click();
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    await page.getByRole('link', { name: 'Back to your drill, hand 2 of 20' }).click();
    await expect(handLabel(page)).toHaveText('2 of 20');
    await expect(page.getByRole('group', { name: /^Your hand:/ })).toHaveAttribute('aria-label', hand ?? '');
  });

  test('a miss shows a link under the explanation; a right answer does not', async ({ page }) => {
    const info = await readCoChart(page);
    await startCoSession(page);
    const result = page.locator('section[aria-label="Result"]');
    const link = result.getByRole('link', { name: 'Not sure why? Start from the basics' });

    for (let hands = 0; hands < 10; hands += 1) {
      const missed = await answerHand(page, info, hands % 2 === 1);
      expect(await link.count(), missed ? 'link after a miss' : 'no link after a right answer').toBe(missed ? 1 : 0);
      if (missed) break;
      await nextButton(page).click();
    }
    await expect(link).toHaveCount(1);
    await link.click();
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    await page.getByRole('link', { name: /^Back to your drill, hand \d+ of 20$/ }).click();
    await expect(raiseButton(page)).toBeVisible();
  });

  test('a poor summary points to the basics and back returns to the summary', async ({ page }) => {
    const info = await readCoChart(page);
    await startCoSession(page);
    for (let guard = 0; guard < 60; guard += 1) {
      await expect(raiseButton(page).or(finished(page))).toBeVisible();
      if (await finished(page).isVisible()) break;
      await answerHand(page, info, true);
      await nextButton(page).click();
    }
    await expect(finished(page)).toBeVisible();
    const entry = page.getByRole('link', { name: ENTRY, exact: true });
    await expect(entry).toBeVisible();
    await expect(page.getByText('The basics cover seat names and how to read the chart.')).toBeVisible();
    await entry.click();
    await expect(page).toHaveURL(/#\/basics\/seats$/);
    await page.getByRole('link', { name: 'Back to your results' }).click();
    await expect(finished(page)).toBeVisible();
  });

  test('a good summary has no link', async ({ page }) => {
    const info = await readCoChart(page);
    await startCoSession(page);
    for (let guard = 0; guard < 60; guard += 1) {
      await expect(raiseButton(page).or(finished(page))).toBeVisible();
      if (await finished(page).isVisible()) break;
      await answerHand(page, info, false);
      await nextButton(page).click();
    }
    await expect(finished(page)).toBeVisible();
    await expect(page.getByRole('link', { name: ENTRY, exact: true })).toHaveCount(0);
  });

  test('does not scroll sideways at phone width with the offer on screen', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'checked on the phone project');
    const info = await readCoChart(page);
    await startCoSession(page);
    await missUntilOffer(page, info);
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
    for (const target of [offerCard(page).getByRole('link', { name: ENTRY }), offerCard(page).getByRole('button', { name: 'Not now' })]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
    }
  });
});

test('a paused drill that cannot be read leaves the normal setup', async ({ page }) => {
  await page.goto('/#/practise');
  await expect(page.getByRole('heading', { name: 'Set up a session' })).toBeVisible();
  await page.evaluate((key) => sessionStorage.setItem(key, '{"version":1,"kind":"normal","setup":{"seat":"CO","openSizeBb":2.5},"seed":5,"answers":[{"cardId":"nope","choice":"raise"}]}'), PAUSE_KEY);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Set up a session' })).toBeVisible();
  await expect(raiseButton(page)).toHaveCount(0);
  expect(await session(page, PAUSE_KEY)).toBeNull();
  await page.evaluate((key) => sessionStorage.setItem(key, '{broken'), PAUSE_KEY);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Set up a session' })).toBeVisible();
});
