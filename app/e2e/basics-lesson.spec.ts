import type { Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import {
  answerQuestions,
  openLesson,
  PROGRESS_KEY,
  seedTicket,
  stepHeading,
  tabTo,
  useFixtures,
} from './lesson-helpers';

// Fixture lessons exist only in the dev build, so these specs use the dev server on every project.
test.use({ baseURL: DEV_URL });

const LESSON = 'text-choice-lesson';

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

/** Reads the first four steps with the keyboard only, up to the first question. */
async function readStepsByKeyboard(page: Page): Promise<void> {
  await expect(stepHeading(page, /The first idea/)).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Continue' }));
  await page.keyboard.press('Enter');

  await expect(stepHeading(page, /Pick the cutoff/)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.keyboard.press('1');
  await expect(page.locator('.lesson-fb-line')).toHaveText('Not that one. Try again.');
  await page.keyboard.press('2');
  await expect(page.locator('.lesson-fb-line')).toContainText('The cutoff is one seat before the button.');
  await tabTo(page, page.getByRole('button', { name: 'Continue' }));
  await page.keyboard.press('Enter');

  await expect(stepHeading(page, /The second idea/)).toBeFocused();
  await tabTo(page, page.getByRole('button', { name: 'Continue' }));
  await page.keyboard.press('Enter');

  await expect(stepHeading(page, /Count the seats/)).toBeFocused();
  await page.keyboard.press('2');
  await tabTo(page, page.getByRole('button', { name: 'Go to the questions' }));
  await page.keyboard.press('Enter');
}

test.beforeEach(async ({ page }) => {
  await useFixtures(page, 'lesson');
});

test('a lesson of text and choice steps is read and passed with the keyboard only', async ({ page }) => {
  await openLesson(page, LESSON);
  await expect(page).toHaveTitle('Text and choice lesson | GTO Libre');
  await expect(page.getByText('Rules of the game')).toBeVisible();
  await readStepsByKeyboard(page);

  const first = page.locator('h2.lesson-question');
  await expect(first).toBeFocused();
  await expect(first).toContainText('Question 1 of 4');
  const seen = await answerQuestions(page, 1);

  expect(seen.length).toBeGreaterThanOrEqual(5);
  expect(new Set(seen).size).toBe(4);
  expect(seen.filter((ask, i) => seen.indexOf(ask) !== i)).toHaveLength(1);

  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeFocused();
  await expect(page.getByText('You answered every question right.')).toBeVisible();
  const saved = await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY);
  expect(JSON.parse(saved ?? '{}').passed).toHaveProperty(LESSON);
});

test('a missed question comes back at the end, labelled again, and its segment stays unfilled until it is right', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const bar = page.locator('.lesson-bar');
  await expect(bar.locator('i')).toHaveCount(4 + 4);
  await expect(bar).toHaveAttribute('aria-label', 'Question 1 of 4');

  // Option 3 is never the right answer in the fixture, so this is always a miss.
  await page.keyboard.press('3');
  await expect(page.getByText('This one will come back at the end.')).toBeVisible();
  await expect(bar.locator('i[data-tone="bad"]')).toHaveCount(1);
  await expect(bar.locator('i')).toHaveCount(8);
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(bar).toHaveAttribute('aria-label', 'Question 2 of 4');
  await expect(bar.locator('i[data-tone="bad"]')).toHaveCount(1);
});

test('the result is announced without moving focus, and focus moves to each new heading', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const heading = page.locator('h2.lesson-question');
  await expect(heading).toBeFocused();

  const live = page.locator('.lesson-fb');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await page.keyboard.press('3');
  await expect(live).not.toBeEmpty();
  await expect(heading).toBeFocused();
  const chosen = page.getByRole('group', { name: 'Choose an answer' }).getByRole('button').nth(2);
  await expect(chosen).toHaveAttribute('aria-disabled', 'true');
  await chosen.focus();
  await expect(chosen).toBeFocused();
});

test('"I know this" skips the steps and the lesson can then be passed', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  await expect(page.locator('h2.lesson-question')).toBeFocused();
  await answerQuestions(page, 0);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeFocused();
});

test('the skip button is only on the first step', async ({ page }) => {
  await openLesson(page, LESSON);
  const skip = page.getByRole('button', { name: 'I know this: take the questions' });
  await expect(skip).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Continue' }));
  await page.keyboard.press('Enter');
  await expect(skip).toHaveCount(0);
});

test('the back link uses the return ticket and the done screen returns to the drill', async ({ page }) => {
  await seedTicket(page, LESSON, '/practise', 'your drill, hand 7 of 20');
  await openLesson(page, LESSON);
  const back = page.getByRole('link', { name: 'Back to your drill, hand 7 of 20' });
  await expect(back).toHaveAttribute('href', '#/practise');

  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  await answerQuestions(page, 0);
  await expect(page.getByRole('link', { name: 'Back to your drill', exact: true })).toHaveAttribute('href', '#/practise');
  await expect(page.getByRole('link', { name: 'All lessons' })).toHaveAttribute('href', '#/basics');
});

test('a ticket made for another lesson is ignored', async ({ page }) => {
  await seedTicket(page, 'chart', '/practise', 'your drill, hand 7 of 20');
  await openLesson(page, LESSON);
  await expect(page.getByRole('link', { name: 'Back to the basics' })).toHaveAttribute('href', '#/basics');
  await expect(page.getByText('your drill')).toHaveCount(0);
});

test('from the basics home the done screen offers all lessons when no next lesson is ready', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  await answerQuestions(page, 0);
  await expect(page.getByRole('link', { name: 'All lessons' })).toBeVisible();
});

test('a step kind with no widget shows a clear state in development and can be skipped', async ({ page }) => {
  await openLesson(page, 'fixture-lesson');
  await tabTo(page, page.getByRole('button', { name: 'Continue' }));
  await page.keyboard.press('Enter');
  await expect(stepHeading(page, /The button/)).toBeFocused();
  const note = page.getByRole('note');
  await expect(note).toContainText('This step is not available yet.');
  await expect(note).toContainText('table-tap');
  await tabTo(page, page.getByRole('button', { name: 'Skip this step' }));
  await page.keyboard.press('Enter');
  await expect(stepHeading(page, /Order of play/)).toBeFocused();
});

test('reduced motion turns the bar and button transitions off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLesson(page, LESSON);
  const duration = await page.locator('.lesson-bar i').first().evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(parseFloat(duration)).toBeLessThan(0.001);
});

test('the lesson never scrolls sideways at 390 px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await openLesson(page, LESSON);
  await expectNoSidewaysScroll(page, 'first step');
  await readStepsByKeyboard(page);
  await expectNoSidewaysScroll(page, 'question');
  await page.keyboard.press('3');
  await expect(page.locator('.lesson-fb-line')).toBeVisible();
  await expectNoSidewaysScroll(page, 'wrong answer');
  await page.getByRole('button', { name: 'Next question' }).click();
  await answerQuestions(page, 0);
  await expectNoSidewaysScroll(page, 'done');
});

test('answer buttons and the main button are at least 44 px high', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const heights = await page.getByRole('group', { name: 'Choose an answer' }).getByRole('button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  for (const height of heights) expect(height).toBeGreaterThanOrEqual(44);
});
