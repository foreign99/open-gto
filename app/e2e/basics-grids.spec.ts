import type { Locator, Page } from '@playwright/test';
import { DEV_URL } from './dev-url';
import { expect, test } from './fixtures';
import { currentAsk, openLesson, stepHeading, tabTo, useFixtures } from './lesson-helpers';

// The chart lesson fixture is shaped like lesson 2: every grid step and question it needs.
test.use({ baseURL: DEV_URL });

const LESSON = 'chart-shape';

test.beforeEach(async ({ page }) => {
  await useFixtures(page, 'lesson');
});

const cell = (page: Page, hand: string): Locator => page.locator(`.hand-grid [data-hand="${hand}"]`);
const feedback = (page: Page): Locator => page.locator('.lesson-fb-line');
const continueButton = (page: Page): Locator => page.getByRole('button', { name: /^(Continue|Go to the questions)$/ });

async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}

async function findAll(page: Page): Promise<void> {
  for (const hand of ['AKs', '77', 'T9o']) await cell(page, hand).click();
  await continueButton(page).click();
}

/** Moves on from step 1 to the step with this heading, answering the steps that need an answer. */
async function toStep(page: Page, heading: RegExp): Promise<void> {
  await openLesson(page, LESSON);
  await findAll(page);
  while (!(await stepHeading(page, heading).isVisible())) {
    if (await stepHeading(page, /Part red/).isVisible()) {
      await page.locator('.hand-grid .open-cell:not(.open-cell-fold):not(.open-cell-full)').first().click();
    }
    if (await stepHeading(page, /The white diamond/).isVisible()) {
      await page.locator('.hand-grid button:has(.hand-grid-close)').first().click();
    }
    await continueButton(page).click();
  }
}

test('the first step has a plain grid, and the named hands are found one after the other', async ({ page }) => {
  await openLesson(page, LESSON);
  await expect(page.locator('.hand-grid button[data-hand]')).toHaveCount(169);
  await expect(page.locator('.hand-grid .open-cell')).toHaveCount(0);
  await expect(page.locator('.hand-grid-close')).toHaveCount(0);
  await expect(continueButton(page)).toBeDisabled();

  await cell(page, 'KK').click();
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  await cell(page, '77').click();
  await expect(feedback(page), 'the order matters').toHaveText('Not that one. Try again.');
  await cell(page, 'AKs').click();
  await expect(feedback(page)).toHaveText('AKs found. Now 77.');
  await expect(continueButton(page)).toBeDisabled();
  await cell(page, '77').click();
  await expect(feedback(page)).toHaveText('77 found. Now T9o.');
  await cell(page, 'T9o').click();
  await expect(feedback(page)).toHaveText('That is all three.');
  await expect(continueButton(page)).toBeEnabled();
});

test('the arrow keys move around the grid without choosing, and Enter chooses', async ({ page }) => {
  await openLesson(page, LESSON);
  await tabTo(page, page.locator('.hand-grid button[tabindex="0"]'));
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-hand'))).toBe('AA');
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-hand'))).toBe('AKs');
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-hand'))).toBe('KK');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(feedback(page)).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(feedback(page)).toHaveText('AKs found. Now 77.');
});

test('a step with a chart draws the two colours and the close diamond, and reads any tapped hand', async ({ page }) => {
  await toStep(page, /Red and dark/);
  await expect(page.locator('.hand-grid .open-cell')).toHaveCount(169);
  expect(await page.locator('.hand-grid-close').count()).toBeGreaterThan(0);
  await expect(page.getByRole('list', { name: 'Legend' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Close decision key' })).toBeVisible();
  await expect(page.locator('.lesson-grid-readout')).toHaveText('Tap a hand to read what the chart does with it.');
  await expect(continueButton(page), 'a reading step needs no answer').toBeEnabled();
  await cell(page, 'AA').click();
  await expect(page.locator('.lesson-grid-readout')).toHaveText('Pair of Aces: Always raise.');
  await cell(page, '72o').click();
  await expect(page.locator('.lesson-grid-readout')).toHaveText('Seven Two offsuit: Fold.');
  await expect(cell(page, '72o')).toHaveAttribute('aria-pressed', 'true');
});

test('the mixed step takes a part red cell, says how often it is raised, and refuses the rest', async ({ page }) => {
  await toStep(page, /Part red/);
  await cell(page, 'AA').click();
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  await cell(page, '72o').click();
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  await expect(continueButton(page)).toBeDisabled();
  const mixed = page.locator('.hand-grid .open-cell:not(.open-cell-fold):not(.open-cell-full)').first();
  await mixed.click();
  await expect(feedback(page)).toContainText('That hand is a mix.');
  await expect(page.locator('.lesson-fb')).toContainText(/is raised \d+(\.\d+)?% of the time\./);
  await expect(continueButton(page)).toBeEnabled();
});

test('the close step takes a cell with the diamond, and refuses one without', async ({ page }) => {
  await toStep(page, /The white diamond/);
  await cell(page, 'AA').click();
  await expect(feedback(page)).toHaveText('Not that one. Try again.');
  await page.locator('.hand-grid button:has(.hand-grid-close)').first().click();
  await expect(feedback(page)).toContainText('Raising and folding are worth almost the same there.');
  await expect(continueButton(page)).toBeEnabled();
});

test('the seat switch changes the chart', async ({ page }) => {
  await toStep(page, /One chart per seat/);
  const filled = () => page.locator('.hand-grid .open-cell:not(.open-cell-fold)').count();
  await page.getByRole('radio', { name: /^UTG \(/ }).check();
  const utg = await filled();
  await page.getByRole('radio', { name: /^BTN \(/ }).check();
  const btn = await filled();
  expect(btn).toBeGreaterThan(utg);
  await expect(page.locator('.lesson-grid-readout')).toBeVisible();
});

/** The ringed hand of a raise-or-fold question: its cell's name says what the chart does. */
async function ringedCell(page: Page): Promise<{ name: string; hasDiamond: boolean }> {
  await expect(page.locator('.hand-grid-ring')).toBeVisible();
  return page.evaluate(() => {
    const ring = document.querySelector<HTMLElement>('.hand-grid-ring')!;
    const row = ring.style.getPropertyValue('--ring-row');
    const col = ring.style.getPropertyValue('--ring-col');
    const target = document.querySelector<HTMLElement>(`.hand-grid [data-row="${row}"][data-col="${col}"]`)!;
    return { name: target.getAttribute('aria-label') ?? '', hasDiamond: target.querySelector('.hand-grid-close') !== null };
  });
}

const KIND_OF_ASK: Array<[RegExp, string]> = [
  [/pair on the grid/, '77'],
  [/suited hand on the grid/, 'AKs'],
  [/offsuit hand on the grid/, 'T9o'],
];

test('questions: a find takes one tap, a read deals a clear hand and takes one answer', async ({ page }) => {
  await openLesson(page, LESSON);
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const seen = new Set<string>();
  for (let guard = 0; guard < 12 && (await page.locator('h2.lesson-question').count()) > 0; guard += 1) {
    const ask = await currentAsk(page);
    seen.add(ask);
    const find = KIND_OF_ASK.find(([pattern]) => pattern.test(ask));
    if (find) {
      await cell(page, find[1]).click();
      await expect(feedback(page)).toBeVisible();
      await expect(feedback(page)).not.toContainText('Not quite');
      // One answer is taken: the grid is now a picture.
      await expect(page.locator('.hand-grid button[data-hand]')).toHaveCount(0);
    } else if (/raise or fold/.test(ask)) {
      await expect(page.getByRole('group', { name: /^Your hand: / })).toBeVisible();
      const { name, hasDiamond } = await ringedCell(page);
      expect(name, 'a clear hand only').toMatch(/always raise|fold/i);
      expect(name).not.toMatch(/sometimes|close/i);
      expect(hasDiamond).toBe(false);
      const right = /always raise/i.test(name) ? 'Raise' : 'Fold';
      const wrong = right === 'Raise' ? 'Fold' : 'Raise';
      await page.getByRole('button', { name: wrong, exact: true }).click();
      await expect(feedback(page)).toContainText('Not quite');
      await expect(page.getByRole('button', { name: new RegExp(`${right}.*right answer`) })).toBeVisible();
      // A second press changes nothing.
      await page.getByRole('button', { name: right, exact: false }).first().click({ force: true });
      await expect(page.locator('.lesson-choices [aria-disabled="true"]')).toHaveCount(2);
    } else {
      await page.keyboard.press('1');
    }
    await tabTo(page, page.getByRole('button', { name: /^(Next question|Finish)$/ }));
    await page.keyboard.press('Enter');
  }
  expect(seen.size).toBeGreaterThanOrEqual(4);
});

test('the grid cells are at least 24 px across at 390 px, and large on a desktop', async ({ page, isMobile }) => {
  await toStep(page, /Red and dark/);
  const sizes = await page.locator('.hand-grid button[data-hand]').evaluateAll((els) =>
    els.map((el) => {
      const box = el.getBoundingClientRect();
      return Math.min(box.width, box.height);
    }),
  );
  const smallest = Math.min(...sizes);
  test.info().annotations.push({ type: 'smallest grid cell', description: `${smallest.toFixed(1)} px (${isMobile ? 'phone' : 'desktop'})` });
  expect(smallest).toBeGreaterThanOrEqual(isMobile ? 24 : 40);
});

test('no grid step or question scrolls sideways at 390 px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await openLesson(page, LESSON);
  await expectNoSidewaysScroll(page, 'step 1');
  await findAll(page);
  for (let step = 2; step <= 6; step += 1) {
    await expectNoSidewaysScroll(page, `step ${step}`);
    if (step === 3) await page.locator('.hand-grid .open-cell:not(.open-cell-fold):not(.open-cell-full)').first().click();
    if (step === 4) await page.locator('.hand-grid button:has(.hand-grid-close)').first().click();
    await expectNoSidewaysScroll(page, `step ${step} answered`);
    await continueButton(page).click();
  }
  await expectNoSidewaysScroll(page, 'last step');
});

test('on a phone the grid follows the question in the page order', async ({ page }) => {
  await openLesson(page, LESSON);
  const order = await page.evaluate(() => {
    const ask = document.querySelector('.lesson-ask');
    const grid = document.querySelector('.hand-grid');
    return Boolean(ask && grid && ask.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
});
