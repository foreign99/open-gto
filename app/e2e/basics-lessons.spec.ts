import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { currentAsk, openLesson, PROGRESS_KEY, seedPassed, stepHeading } from './lesson-helpers';
import { sixPlayerOpeningShares } from './opening-shares';

// The two shipped lessons, played through from start to finish at each width, the way a player
// would. The answers come from the rules of the game, not from the lesson files.

const feedback = (page: Page): Locator => page.locator('.lesson-fb-line');
const continueButton = (page: Page): Locator => page.getByRole('button', { name: /^(Continue|Go to the questions)$/ });
const nextButton = (page: Page): Locator => page.getByRole('button', { name: /^(Next question|Finish)$/ });
/** A seat button by the start of its accessible name, such as "BTN (" or "Seat 2 places". */
const seat = (page: Page, start: string): Locator => page.locator(`.lesson-table button[aria-label^="${start}"]`);
const cell = (page: Page, hand: string): Locator => page.locator(`.hand-grid [data-hand="${hand}"]`);

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

async function passedLessons(page: Page): Promise<string[]> {
  return page.evaluate((key) => Object.keys(JSON.parse(localStorage.getItem(key) ?? '{}').passed ?? {}), PROGRESS_KEY);
}

async function continueTo(page: Page, heading: RegExp): Promise<void> {
  await continueButton(page).click();
  await expect(stepHeading(page, heading)).toBeVisible();
}

async function pressPlay(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(continueButton(page)).toBeEnabled();
}

/** Seats lesson: the seat to tap for each question, by poker rules, at a six-seat table. */
const SEAT_ANSWERS: Array<[RegExp, string]> = [
  [/acts first before the flop/, 'UTG ('],
  [/acts last after the flop/, 'BTN ('],
  [/see the flop\. Who acts first/, 'SB ('],
  [/Where does the button go/, 'SB ('],
];
/** Seats lesson: the option number for each choice question. */
const CHOICE_KEYS: Array<[RegExp, string]> = [
  [/You are in the cutoff/, '2'],
  [/one before the button/, '2'],
  [/You are the big blind/, '3'],
  [/A cell is half red/, '1'],
  [/white dot mean/, '1'],
  [/Someone raised before you/, '2'],
];
const FIND_HAND: Array<[RegExp, string]> = [
  [/pair on the grid/, '77'],
  [/suited hand on the grid/, 'AKs'],
  [/offsuit hand on the grid/, 'T9o'],
];

/** What the chart does with the ringed hand of a raise-or-fold question, read from its cell's name. */
async function ringedAnswer(page: Page): Promise<'Raise' | 'Fold'> {
  await expect(page.locator('.hand-grid-ring')).toBeVisible();
  const name = await page.evaluate(() => {
    const ring = document.querySelector<HTMLElement>('.hand-grid-ring')!;
    const row = ring.style.getPropertyValue('--ring-row');
    const col = ring.style.getPropertyValue('--ring-col');
    return document.querySelector(`.hand-grid [data-row="${row}"][data-col="${col}"]`)?.getAttribute('aria-label') ?? '';
  });
  expect(name, 'only clear hands are dealt').toMatch(/always raise|fold/i);
  return /always raise/i.test(name) ? 'Raise' : 'Fold';
}

async function answerOne(page: Page, ask: string): Promise<void> {
  const tap = SEAT_ANSWERS.find(([pattern]) => pattern.test(ask));
  const key = CHOICE_KEYS.find(([pattern]) => pattern.test(ask));
  const find = FIND_HAND.find(([pattern]) => pattern.test(ask));
  if (tap) await seat(page, tap[1]).click();
  else if (key) await page.keyboard.press(key[1]);
  else if (find) await cell(page, find[1]).click();
  else if (/raise or fold this hand/.test(ask)) await page.getByRole('button', { name: await ringedAnswer(page), exact: true }).click();
  else throw new Error(`no answer known for "${ask}"`);
}

/** Answers every question right and returns the questions seen. */
async function answerAll(page: Page): Promise<string[]> {
  const seen: string[] = [];
  for (let guard = 0; guard < 12 && (await page.locator('h2.lesson-question').count()) > 0; guard += 1) {
    const ask = await currentAsk(page);
    seen.push(ask);
    await answerOne(page, ask);
    await expect(feedback(page)).toBeVisible();
    await expect(feedback(page), ask).not.toContainText('Not quite');
    await nextButton(page).click();
  }
  return seen;
}

test('lesson 1, seats and who acts when, can be passed from the first step to the end', async ({ page }) => {
  await openLesson(page, 'seats');
  await expect(page.getByRole('heading', { level: 1, name: 'Seats and who acts when' })).toBeVisible();
  await expect(page.getByText('Rules of the game').first()).toBeVisible();

  await seat(page, 'Seat with the D marker').click();
  await expect(feedback(page)).toContainText('That is the button.');
  await continueTo(page, /The blinds/);
  await seat(page, 'Seat 2 places').click();
  await expect(feedback(page)).toContainText('That is the big blind.');
  await continueTo(page, /The other seats/);
  await seat(page, 'Seat 5 places').click();
  await expect(feedback(page)).toContainText('That is the cutoff');
  await continueTo(page, /Before the flop/);
  await pressPlay(page);
  await continueTo(page, /After the flop/);
  await pressPlay(page);
  await expect(page.locator('.lesson-board > *')).toHaveCount(3);
  await continueTo(page, /Why it matters/);
  // The raise shares come from the real six-player chart, not from the lesson text.
  const shares = sixPlayerOpeningShares();
  await expect(page.locator('.lesson-table')).toContainText(shares.get('UTG')!);
  await expect(page.locator('.lesson-table')).toContainText(shares.get('BTN')!);
  await expectNoSidewaysScroll(page, 'seats, last step');

  await continueButton(page).click();
  const seen = await answerAll(page);
  expect(seen).toHaveLength(4);
  expect(seen.some((ask) => /lojack/.test(ask)), 'the lojack is asked at nine seats only').toBe(false);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeVisible();
  await expect(page.getByText('You answered every question right.')).toBeVisible();
  await expect(page.getByRole('link', { name: /How to read a chart/ })).toBeVisible();
  expect(await passedLessons(page)).toEqual(['seats']);
});

test('lesson 1 uses the nine-seat table when that is the table the player uses', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('opengto.format.v1', '9max'));
  await openLesson(page, 'seats');
  await expect(page.getByRole('group', { name: 'Seats at the table' }).getByRole('button')).toHaveCount(9);
  await seat(page, 'Seat with the D marker').click();
  await continueTo(page, /The blinds/);
  await seat(page, 'Seat 2 places').click();
  await continueTo(page, /The other seats/);
  await seat(page, 'Seat 8 places').click();
  await expect(feedback(page)).toContainText('That is the cutoff');
  await continueButton(page).click();
  await expect(page.getByRole('list', { name: 'Seat names' })).toContainText('Lojack');
});

/** Lesson 2: does every step up to the last one, "What a chart does not cover". */
async function walkChartSteps(page: Page): Promise<void> {
  for (const hand of ['AKs', '77', 'T9o']) await cell(page, hand).click();
  await expect(feedback(page)).toContainText('That is all three.');
  await continueTo(page, /Red and blue/);
  await cell(page, 'AA').click();
  await expect(page.locator('.lesson-grid-readout')).toHaveText('Pair of Aces: Always raise.');
  await cell(page, '72o').click();
  await expect(page.locator('.lesson-grid-readout')).toHaveText('Seven Two offsuit: Fold.');
  await continueTo(page, /Part red/);
  await page.locator('.hand-grid .open-cell:not(.open-cell-fold):not(.open-cell-full)').first().click();
  await expect(page.locator('.lesson-fb')).toContainText(/is raised \d+% of the time\./);
  await continueTo(page, /The white dot/);
  await page.locator('.hand-grid button:has(.hand-grid-close)').first().click();
  await expect(feedback(page)).toContainText('Either choice with that hand costs very little.');
  await continueTo(page, /One chart per seat/);
  await page.getByRole('radio', { name: /^UTG \(/ }).check();
  const utg = await page.locator('.hand-grid .open-cell:not(.open-cell-fold)').count();
  await page.getByRole('radio', { name: /^BTN \(/ }).check();
  expect(await page.locator('.hand-grid .open-cell:not(.open-cell-fold)').count()).toBeGreaterThan(utg);
  await expectNoSidewaysScroll(page, 'chart, seat switch');
  await continueTo(page, /What a chart does not cover/);
}

test('lesson 2, how to read a chart, can be passed from the first step to the end', async ({ page }) => {
  await seedPassed(page, ['seats']);
  await openLesson(page, 'chart');
  await expect(page.getByRole('heading', { level: 1, name: 'How to read a chart' })).toBeVisible();
  await walkChartSteps(page);

  await continueButton(page).click();
  expect(await answerAll(page)).toHaveLength(4);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeVisible();
  expect((await passedLessons(page)).sort()).toEqual(['chart', 'seats']);
});

test('lesson 2 can be tested out of: straight to the questions, and a miss comes back', async ({ page }) => {
  await seedPassed(page, ['seats']);
  await openLesson(page, 'chart');
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  await expect(page.locator('h2.lesson-question')).toBeVisible();

  const first = await currentAsk(page);
  // Miss the first question on purpose: a wrong seat-free answer for each kind.
  if (FIND_HAND.some(([pattern]) => pattern.test(first))) {
    const wrong = /pair/.test(first) ? 'AKs' : /suited/.test(first) ? 'T9o' : '77';
    await cell(page, wrong).click();
  } else if (/raise or fold this hand/.test(first)) {
    const right = await ringedAnswer(page);
    await page.getByRole('button', { name: right === 'Raise' ? 'Fold' : 'Raise', exact: true }).click();
  } else {
    const key = CHOICE_KEYS.find(([pattern]) => pattern.test(first))![1];
    await page.keyboard.press(key === '1' ? '2' : '1');
  }
  await expect(feedback(page)).toContainText('Not quite');
  await expect(page.getByText('This one will come back at the end.')).toBeVisible();
  await nextButton(page).click();

  const rest = await answerAll(page);
  expect(rest).toHaveLength(4);
  expect(rest.at(-1), 'the missed question comes back last').toBe(first);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeVisible();
  expect((await passedLessons(page)).sort()).toEqual(['chart', 'seats']);
});

test('lesson 2 step 6 links to About these charts, opened at that section', async ({ page }) => {
  await seedPassed(page, ['seats']);
  await openLesson(page, 'chart');
  await walkChartSteps(page);
  await page.locator('.lesson-txt').getByRole('link', { name: 'About these charts' }).click();
  await expect(page).toHaveURL(/#\/about$/);
  await expect(page.locator('#about-charts')).toBeFocused();
});
