import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';
import { chooseMixedView, pickSpot } from './helpers';
import { heldChartId } from './vs-raise-data';

const dataset = JSON.parse(
  readFileSync(new URL('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json', import.meta.url), 'utf8'),
);
const status = JSON.parse(
  readFileSync(new URL('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json', import.meta.url), 'utf8'),
);
type Cell = { inRange: boolean; heroWeight: number; fold: number; call: number; raise?: number; allin?: number };
const chartOf = (id: string) => dataset.charts.find((c: { id: string }) => c.id === id);
const OPEN_ID = 'cash-100bb-6max-BTN-vs-CO-facing-open-2.5';
const REREAISE_ID = 'cash-100bb-6max-BTN-vs-BB-facing-3bet-2.5';
const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });

test('a facing-an-open chart: the Spots menu works and a cell name matches the data', async ({ page }) => {
  await page.goto('/#/learn/raise');
  await expect(page.getByRole('heading', { level: 1, name: 'Facing a raise' })).toBeVisible();
  await pickSpot(page, 'BTN facing a CO raise');
  await expect(page.getByRole('heading', { level: 2, name: 'Button facing a raise from the cutoff' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(OPEN_ID));

  const hands = chartOf(OPEN_ID).hands as Record<string, Cell>;
  const hand = Object.keys(hands).find((h) => (hands[h].raise ?? 0) > 20 && hands[h].call > 20) ?? 'AKs';
  const cell = hands[hand];
  const simple = await grid(page).locator(`[data-hand="${hand}"]`).getAttribute('aria-label');
  expect(simple).not.toMatch(/\d+%/);
  await chooseMixedView(page);
  const label = await grid(page).locator(`[data-hand="${hand}"]`).getAttribute('aria-label');
  expect(label).toContain(`three-bet ${Math.round(cell.raise ?? 0)}%`);
  expect(label).toContain(`call ${Math.round(cell.call)}%`);
});

test('a split cell has fills as wide as the frequencies', async ({ page }) => {
  await page.goto(`/#/learn/raise/${OPEN_ID}`);
  await chooseMixedView(page);
  const hands = chartOf(OPEN_ID).hands as Record<string, Cell>;
  const hand = Object.keys(hands).find((h) => (hands[h].raise ?? 0) > 25 && hands[h].call > 25)!;
  const cell = grid(page).locator(`[data-hand="${hand}"]`);
  await expect(cell.locator('.vr-fill')).toHaveCount(
    ['fold', 'call', 'raise', 'allin'].filter((a) => ((hands[hand] as unknown as Record<string, number>)[a] ?? 0) > 0).length,
  );
  const box = (await cell.boundingBox())!;
  for (const action of ['call', 'raise'] as const) {
    const fill = (await cell.locator(`.vr-fill[data-action="${action}"]`).boundingBox())!;
    const share = (hands[hand][action] as number) / 100;
    expect(Math.abs(fill.width - share * box.width)).toBeLessThanOrEqual(2);
  }
});

test('a hand outside your range is marked, and the detail and the legend line say so', async ({ page }) => {
  await page.goto(`/#/learn/raise/${REREAISE_ID}`);
  const hands = chartOf(REREAISE_ID).hands as Record<string, Cell>;
  const hand = Object.keys(hands).find((h) => !hands[h].inRange || hands[h].heroWeight < 0.05)!;
  const cell = grid(page).locator(`[data-hand="${hand}"]`);
  await expect(cell).toHaveAttribute('aria-label', /not in your range here$/);
  await expect(cell).toHaveClass(/vr-cell-grey/);
  await expect(cell.locator('.vr-fill')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Chart', exact: true })).toContainText('Not in your range here.');
  await cell.click();
  await expect(page.getByRole('region', { name: 'Selected hand' })).toContainText('Not in your range here');
});

test('tapping a cell shows its frequencies and the notes are on the page', async ({ page }) => {
  await page.goto(`/#/learn/raise/${OPEN_ID}`);
  await grid(page).locator('[data-hand="AA"]').click();
  const detail = page.getByRole('region', { name: 'Selected hand' });
  await expect(detail).toContainText('Pair of Aces');
  await expect(detail).toContainText('3-bet');
  await expect(detail).toContainText('100%');
  const first = status.noteTexts[status.charts[OPEN_ID].notes[0]] as string;
  await expect(page.getByRole('region', { name: 'Notes on this chart' })).toContainText(first.slice(0, 60));
  await expect(page.getByRole('region', { name: 'Notes on this chart' }).getByRole('listitem').first()).toBeVisible();
});

test('a chart that is not ready cannot be opened', async ({ page }) => {
  await page.goto(`/#/learn/raise/${heldChartId()}`);
  await expect(page.getByRole('heading', { level: 2, name: 'No chart for this spot yet' })).toBeVisible();
  await expect(page.getByText(/still held for review/).first()).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
  await page.goto(`/#/practice/raise/${heldChartId()}`);
  await expect(page.getByText('That chart is not available yet')).toBeVisible();
});

test('a practice session can be answered by keyboard and by tap', async ({ page }) => {
  await page.goto('/#/practice/raise');
  await page.getByRole('button', { name: /Start a 20 hand session/ }).click();
  const result = page.getByRole('region', { name: 'Result' });
  const hudLabel = page.locator('.practise-hud-label');
  // A wrong answer comes back three to five cards later, so a second look can be one of the
  // first five cards. Count first answers from the bar instead of assuming five.
  let firstAnswers = 0;
  for (let i = 0; i < 5; i++) {
    await expect(page.getByRole('heading', { level: 2 }).filter({ hasText: /What do you do\?/ })).toBeVisible();
    await expect(page.locator('.vr-answer').first()).toBeEnabled();
    const asked = await hudLabel.textContent();
    if (asked === `${firstAnswers + 1} of 20`) firstAnswers += 1;
    else expect(asked).toBe(`Second look at a missed hand (${firstAnswers} of 20 done)`);
    if (i < 3) {
      await expect(page.locator('.vr-answer kbd').first()).toBeAttached();
      await page.keyboard.press('f');
    } else {
      await page.locator('.vr-answer').first().click();
    }
    await expect(result).toBeVisible();
    await expect(result).toContainText(/Right\.|Wrong\./);
    await expect(result).toContainText('The solve');
    if (i < 3) await page.keyboard.press('Space');
    else await page.getByRole('button', { name: /Next hand/ }).click();
  }
  const next = new RegExp(`^(${firstAnswers + 1} of 20|Second look at a missed hand \\(${firstAnswers} of 20 done\\))$`);
  await expect(hudLabel).toHaveText(next);
});

for (const width of [390, 360]) {
  test(`no sideways scroll at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const hash of [`#/learn/raise/${REREAISE_ID}`, '#/practice/raise']) {
      await page.goto(`/${hash}`);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, hash).toBeLessThanOrEqual(0);
    }
  });
}

test('no dash punctuation in the visible text of the raise screens', async ({ page }) => {
  for (const hash of [`#/learn/raise/${OPEN_ID}`, `#/learn/raise/${REREAISE_ID}`, '#/practice/raise']) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(300);
    const text = await page.locator('main').innerText();
    expect(text.split('\n').filter((line) => /—|–| -- /.test(line)), hash).toEqual([]);
  }
});

const IN_REVIEW = 'In review. These charts are from a solve that is still being checked, and some hands will change.';

test('facing-a-raise charts carry the in-review note once, reachable from the tag, and it is not a live region', async ({ page }) => {
  await page.goto(`/#/learn/raise/${OPEN_ID}`);
  const note = page.getByText(IN_REVIEW, { exact: true });
  await expect(note).toHaveCount(1);
  await expect(note).toBeVisible();
  expect(await note.evaluate((el) => el.closest('[aria-live], [role="status"], [role="alert"]') === null)).toBe(true);
  // A chart with the review mark carries its own note in place of the shared one.
  await page.goto(`/#/learn/raise/${REREAISE_ID}`);
  const marked = status.charts[REREAISE_ID].reviewMark === 'in-review';
  await expect(page.getByRole('button', { name: 'In review' })).toHaveAttribute('title', marked ? status.noteTexts.inReview : IN_REVIEW);
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(marked ? 0 : 1);
});

test('the in-review note shows in Any situation only on facing-a-raise charts', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r');
  await expect(grid(page)).toBeVisible();
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(1);
  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r,r');
  await expect(grid(page)).toBeVisible();
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(1);
  await page.goto('/#/learn/library?t=6&s=2.5&a=f');
  await expect(grid(page)).toBeVisible();
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(0);
});

test('first to act and held charts have no in-review note', async ({ page }) => {
  await page.goto('/#/learn');
  await expect(grid(page)).toBeVisible();
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(0);
  await page.goto(`/#/learn/raise/${heldChartId()}`);
  await expect(page.getByRole('heading', { level: 2, name: 'No chart for this spot yet' })).toBeVisible();
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(0);
});

test('the practice setup for facing a raise carries the in-review note', async ({ page }) => {
  await page.goto('/#/practice/raise');
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: /Start a 20 hand session/ }).click();
  await expect(page.getByText(IN_REVIEW, { exact: true })).toHaveCount(0);
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the practice setup box starts in the same place and has the same width in both modes at ${size.width}x${size.height}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sized by the test');
    await page.setViewportSize(size);
    const rects = [];
    for (const url of ['/#/practice', '/#/practice/raise']) {
      await page.goto(url);
      const box = page.locator('.practise-setup-controls');
      await expect(box).toBeVisible();
      await page.waitForTimeout(300);
      rects.push((await box.boundingBox())!);
      const tools = page.locator('.practise-head-tools');
      rects.push((await tools.boundingBox())!);
    }
    const [firstBox, firstTools, raiseBox, raiseTools] = rects;
    for (const key of ['x', 'y', 'width'] as const) {
      expect(Math.abs(raiseBox[key] - firstBox[key]), `box ${key}`).toBeLessThanOrEqual(1);
      expect(Math.abs(raiseTools[key] - firstTools[key]), `mode switch ${key}`).toBeLessThanOrEqual(1);
    }
    if (size.width >= 1024) expect(Math.abs(raiseBox.height - firstBox.height)).toBeLessThanOrEqual(1);
  });
}
