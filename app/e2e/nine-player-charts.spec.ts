import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { chooseMixedView, openRoute, pickRadio } from './helpers';

// The solved nine-player charts in the build the app projects use (the production preview):
// no placeholder notice, the notes, the close mark, practice and the lessons.

const LIMITS_START = 'These ranges come from our own computer solve of a nine-player table';
const UTG_NOTE = 'T9s shows as a part-time raise while JTs, a stronger hand, is folded.';
const UTG1_NOTE = 'T9s shows as a raise about half the time while JTs, a stronger hand, is folded.';
const LATE_NOTE = 'This chart comes from the nine-player solve, but part of the model is reused from six players.';
const BTN_NOTE = '76s is raised, 65s and 54s are folded.';
const CLOSE = /close decision: raising and folding are within 0\.05 big blinds of each other$/;

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const notes = (page: Page) => page.getByRole('region', { name: 'Notes on this chart' });
const cell = (page: Page, name: RegExp) => grid(page).getByRole('button', { name });

async function openNineSeatChart(page: Page, seat: string): Promise<void> {
  await openRoute(page, 'learn');
  await pickRadio(page, '9 players');
  await pickRadio(page, seat);
  await expect(page.getByText('in a nine-player cash game')).toBeVisible();
  await expect(grid(page).getByRole('button')).toHaveCount(169);
}

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, where).toBeLessThanOrEqual(innerWidth);
}

test('the nine-player charts carry no placeholder notice anywhere', async ({ page }) => {
  await openNineSeatChart(page, 'UTG (under the gun)');
  await expect(page.getByText('Placeholder charts.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Placeholder charts' })).toHaveCount(0);
  await expect(page.getByText(/not solved yet|not ready/)).toHaveCount(0);

  await openRoute(page, 'landing');
  await pickRadio(page, '9 players');
  await expect(page.getByText(/^Placeholder charts\./)).toHaveCount(0);
});

test('UTG shows its notes, and T9s and JTs at their solved shares with the close mark', async ({ page }) => {
  await openNineSeatChart(page, 'UTG (under the gun)');
  await expect(notes(page)).toContainText(LIMITS_START);
  await expect(notes(page)).toContainText(UTG_NOTE);
  await expect(notes(page).getByRole('link', { name: 'About these charts' })).toBeVisible();

  await expect(cell(page, /^Ten Nine suited, /)).toHaveAccessibleName(CLOSE);
  await expect(cell(page, /^Jack Ten suited, /)).toHaveAccessibleName(CLOSE);
  await expect(cell(page, /^Ten Nine suited, /).locator('.hand-grid-close')).toHaveCount(1);
  await expect(cell(page, /^Pair of Aces, raise$/)).toBeVisible();
  await expect(cell(page, /^Seven Two offsuit, fold$/)).toBeVisible();
  await expect(grid(page).locator('.hand-grid-close')).toHaveCount(23);

  await chooseMixedView(page);
  await page.locator('label').filter({ has: page.getByRole('switch', { name: 'Show exact percentages' }) }).click();
  await expect(cell(page, /^Ten Nine suited, /)).toHaveAccessibleName(/raise 19%/);
});

test('UTG+1, LJ and BTN show their own named notes, UTG+2 only the limits note', async ({ page }) => {
  await openNineSeatChart(page, 'UTG+1 (under the gun plus one)');
  await expect(notes(page)).toContainText(UTG1_NOTE);
  await expect(cell(page, /^Ten Nine suited, /)).toHaveAccessibleName(CLOSE);

  await pickRadio(page, 'UTG+2 (under the gun plus two)');
  await expect(notes(page)).toContainText(LIMITS_START);
  await expect(notes(page)).not.toContainText('T9s');
  await expect(notes(page)).not.toContainText(LATE_NOTE);

  await pickRadio(page, 'LJ (lojack)');
  await expect(notes(page)).toContainText(LATE_NOTE);

  await pickRadio(page, 'BTN (button)');
  await expect(notes(page)).toContainText(LATE_NOTE);
  await expect(notes(page)).toContainText(BTN_NOTE);
  await expect(cell(page, /^Six Five suited, /)).toHaveAccessibleName(CLOSE);
});

test('a hand detail on a nine-player chart shows its EV gap and the close line', async ({ page, isMobile }) => {
  await openNineSeatChart(page, 'UTG (under the gun)');
  const t9s = cell(page, /^Ten Nine suited, /);
  if (isMobile) await t9s.tap();
  else await t9s.click();
  const detail = page.viewportSize()!.width > 1280 ? page.getByRole('region', { name: 'Selected hand' }) : page.getByRole('dialog');
  await expect(detail).toContainText('Either choice is fine.');
  await expect(detail).toContainText('Raising and folding are worth the same');
});

test('a stored nine-player practice session opens the drill in this build', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('opengto.drillSetup.v1', JSON.stringify({ seat: 'CO', openSizeBb: 2.5, format: '9max' }));
  });
  await openRoute(page, 'practice');
  await expect(page.getByRole('radio', { name: '9 players' })).toBeChecked();
  await expect(page.getByText(/switched off in this build/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
  await expect(page.getByText('1 of 20')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Table with 9 seats\. Your seat: Cutoff\./ })).toBeVisible();
  await page.getByRole('button', { name: /^Fold/ }).click();
  await expect(page.locator('[data-grade]').first()).toBeVisible();
});

test('the chart lesson teaches from the nine-player chart', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    localStorage.setItem('opengto.format.v1', '9max');
    sessionStorage.setItem('seeded', '1');
  });
  await page.goto('/#/basics/chart');
  for (const hand of ['AKs', '77', 'T9o']) await page.locator(`.hand-grid [data-hand="${hand}"]`).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Red and blue/ })).toBeVisible();
  await expect(page.getByText('The chart for this table size is not ready yet.')).toHaveCount(0);
  await expect(page.locator('.hand-grid')).toHaveCount(1);
  await page.locator('.hand-grid [data-hand="AA"]').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Part red/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip this step' })).toHaveCount(0);
});

// With Math.random fixed at 0 the chart lesson draws two raise-or-fold questions, which use the
// nine-player chart. They used to be skipped while that chart was a placeholder.
test('the chart lesson asks its raise-or-fold questions at nine seats, with nothing to skip', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('opengto.format.v1', '9max');
    Math.random = () => 0;
  });
  await page.goto('/#/basics/chart');
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const finds: Array<[RegExp, string]> = [
    [/pair on the grid/, '77'],
    [/suited hand on the grid/, 'AKs'],
    [/offsuit hand on the grid/, 'T9o'],
  ];
  const question = page.locator('h2.lesson-question');
  const raiseOrFold = page.getByRole('button', { name: /^(Raise|Fold)$/ });
  let readQuestions = 0;
  for (let guard = 0; guard < 6 && readQuestions < 2; guard += 1) {
    await expect(question).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip this question' })).toHaveCount(0);
    await expect(page.getByText('The chart for this table size is not ready yet.')).toHaveCount(0);
    const ask = (await question.textContent()) ?? '';
    const find = finds.find(([pattern]) => pattern.test(ask));
    if (find) {
      await page.locator(`.hand-grid [data-hand="${find[1]}"]`).click();
    } else {
      // A raise-or-fold question: a hand dealt and ringed on the nine-player chart.
      await expect(raiseOrFold).toHaveCount(2);
      await expect(page.locator('.hand-grid')).toHaveCount(1);
      readQuestions += 1;
      await raiseOrFold.first().click();
    }
    await page.getByRole('button', { name: /^(Next question|Finish)$/ }).click();
  }
  expect(readQuestions, 'raise-or-fold questions asked on the nine-player chart').toBe(2);
  await expect(page.getByText('You skipped questions whose charts are not ready yet')).toHaveCount(0);
});

for (const width of [390, 360]) {
  test(`a nine-player chart and its notes fit ${width} px without sideways scroll`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone widths only');
    await page.setViewportSize({ width, height: 844 });
    for (const seat of ['UTG (under the gun)', 'UTG+1 (under the gun plus one)', 'LJ (lojack)', 'BTN (button)']) {
      await openNineSeatChart(page, seat);
      await expect(notes(page)).toBeVisible();
      await expectNoSidewaysScroll(page, `${seat} at ${width} px`);
    }
    await openRoute(page, 'practice');
    await pickRadio(page, '9 players');
    await pickRadio(page, 'UTG+2 (under the gun plus two)');
    await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
    await expect(page.getByText('1 of 20')).toBeVisible();
    await expectNoSidewaysScroll(page, `nine-player practice at ${width} px`);
  });
}
