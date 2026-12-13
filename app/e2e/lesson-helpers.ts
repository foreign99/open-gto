import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';
import { DEV_URL } from './dev-url';

export const FIXTURE_KEY = 'opengto.dev.fixtures';
export const PROGRESS_KEY = 'opengto.basics.v1';
export const TICKET_KEY = 'opengto.return.v1';

/** Asks the dev build to use a fixture library, before the page loads. */
export async function useFixtures(page: Page, preset: 'lesson' | 'two'): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [FIXTURE_KEY, preset]);
}

/** Stores a return ticket for a lesson, before the page loads. */
export async function seedTicket(page: Page, lessonId: string, route: string, label: string): Promise<void> {
  const ticket = { lessonId, route, label, createdAt: new Date().toISOString() };
  await page.addInitScript(([key, text]) => sessionStorage.setItem(key, text), [TICKET_KEY, JSON.stringify(ticket)]);
}

/** Stores progress with these lessons passed, before the page loads. Only on the first load of a tab. */
export async function seedPassed(page: Page, ids: string[]): Promise<void> {
  const at = new Date().toISOString();
  const record = { version: 1, passed: Object.fromEntries(ids.map((id) => [id, at])), offer: { dismissed: 0, lastDismissedAt: null }, opened: true };
  await page.addInitScript(
    ([key, text]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, text);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [PROGRESS_KEY, JSON.stringify(record)],
  );
}

export async function openLesson(page: Page, id: string): Promise<void> {
  await page.goto(`${DEV_URL}/#/basics/${id}`);
  await expect(page.locator(`[data-lesson="${id}"] h1`)).toBeVisible();
}

/** Presses Tab until `target` has focus. Keyboard-only: nothing is clicked. */
export async function tabTo(page: Page, target: Locator, limit = 40): Promise<void> {
  for (let presses = 0; presses < limit; presses += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

export function stepHeading(page: Page, name: RegExp | string): Locator {
  return page.getByRole('heading', { level: 2, name });
}

/** The right option number (1 to 3) for each question of the text and choice fixture. */
export const RIGHT_KEY: Record<string, number> = {
  'Which seat acts first before the flop?': 1,
  'Which seat acts last before the flop?': 2,
  'Which seat acts last after the flop?': 1,
  'Which seat acts first after the flop?': 2,
  'The cutoff is one seat before which seat?': 2,
};

/** The question text of the heading on screen, without the "Question N of 4" label. */
export async function currentAsk(page: Page): Promise<string> {
  const text = ((await page.locator('h2.lesson-question').textContent()) ?? '').replace(/\s+/g, ' ');
  return text.replace(/^Question \d+ of \d+(, again)?\.\s*/, '').trim();
}

/**
 * Answers every question with number keys and Tab and Enter only. `miss` is how many questions
 * to get wrong first. Returns the questions seen, in order, so a test can check the retry.
 */
export async function answerQuestions(page: Page, miss = 0): Promise<string[]> {
  const seen: string[] = [];
  let missed = 0;
  for (let guard = 0; guard < 12; guard += 1) {
    const heading = page.locator('h2.lesson-question');
    if ((await heading.count()) === 0) break;
    const ask = await currentAsk(page);
    seen.push(ask);
    const right = RIGHT_KEY[ask];
    const wrong = right === 1 ? 2 : 1;
    const shouldMiss = missed < miss && !seen.slice(0, -1).includes(ask);
    if (shouldMiss) missed += 1;
    await page.keyboard.press(String(shouldMiss ? wrong : right));
    await expect(page.locator('.lesson-fb-line')).toBeVisible();
    await tabTo(page, page.getByRole('button', { name: /^(Next question|Finish)$/ }));
    await page.keyboard.press('Enter');
  }
  return seen;
}
