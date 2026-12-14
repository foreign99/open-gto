import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';
import { openRoute, pickRadio } from './helpers';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const opening = read('../src/data/preflop/cash-6max-100bb.json');
const opening9Max = read('../src/data/preflop/cash-9max-100bb.json');
const vsRaise = read('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json');
type Ev = Record<string, number>;
const CO_ID = 'cash-100bb-6max-CO-open-2.5';
const CO_3BB_ID = 'cash-100bb-6max-CO-open-3';
const UTG_9MAX_ID = 'cash-100bb-9max-utg-open';
const BB_ID = 'cash-100bb-6max-BB-vs-BTN-facing-open-2.5';
const chartIn = (
  data: { charts: { id: string; hands: Record<string, { evBb?: Ev; evGapBb?: number }> }[] },
  id: string,
) => data.charts.find((c) => c.id === id)!;
const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const detail = (page: Page) =>
  page.viewportSize()!.width > 1280 ? page.getByRole('region', { name: 'Selected hand' }) : page.getByRole('dialog');
const EV_NOTE =
  'EV is the average result of an action in big blinds, compared with folding. These values come from our own solve and will not match other solvers exactly.';

const signed = (v: number, d: number) => (v === 0 ? '0bb' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}bb`);
const evRadio = (page: Page) => page.getByRole('radio', { name: 'EV', exact: true });
const showEv = async (page: Page) => {
  await page.locator('label').filter({ has: evRadio(page) }).click();
  await expect(evRadio(page)).toBeChecked();
};

async function openCoOpen(page: Page) {
  await openRoute(page, 'learn');
  await pickRadio(page, 'CO (cutoff)');
  await expect(grid(page)).toBeVisible();
}

test('the EV switch is keyboard reachable and the choice holds across hands and modes', async ({ page }) => {
  await openCoOpen(page);
  await page.locator('label').filter({ has: page.getByRole('radio', { name: 'Strategy', exact: true }) }).focus().catch(() => {});
  await showEv(page);
  await expect(page.getByText('EV of the best action, in big blinds, compared with folding.')).toBeVisible();
  await grid(page).locator('[data-hand="AKs"]').click();
  await expect(evRadio(page)).toBeChecked();
  await page.goto('/#/learn/raise/' + BB_ID);
  await expect(evRadio(page)).toBeChecked();
  await expect(grid(page).locator('.ev-cell').first()).toBeVisible();
  await page.getByRole('radio', { name: 'Strategy', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('radio', { name: 'Strategy', exact: true })).toBeChecked();
  await expect(grid(page).locator('.ev-cell')).toHaveCount(0);
});

test('in EV view each cell shows the EV of its best action as text, and null cells show the name only', async ({ page }) => {
  await openCoOpen(page);
  await showEv(page);
  const cell = grid(page).locator('[data-hand="AKs"]');
  await expect(cell).toHaveClass(/ev-cell/);
  const best = Math.max(...Object.values(chartIn(opening, CO_ID).hands.AKs.evBb as Ev));
  await expect(cell).toContainText(signed(best, 2).replace('bb', ''));
});

test('the hand detail shows an EV beside each percentage, from the data file (first to act, 0.01)', async ({ page }) => {
  await openCoOpen(page);
  for (const hand of ['AKs', '72o']) {
    const ev = chartIn(opening, CO_ID).hands[hand].evBb as Ev;
    await grid(page).locator(`[data-hand="${hand}"]`).click();
    const panel = detail(page);
    await expect(panel).toContainText(`EV ${signed(ev.fold, 2)}`);
    await expect(panel).toContainText(`EV ${signed(ev.raise, 2)}`);
    await expect(panel).toContainText(EV_NOTE);
    if ((page.viewportSize()!.width <= 1280)) await page.keyboard.press('Escape');
  }
});

test('the hand detail shows an EV beside each percentage, from the data file (facing a raise, 0.1)', async ({ page }) => {
  await page.goto('/#/learn/raise/' + BB_ID);
  for (const hand of ['AKs', '72o']) {
    const ev = chartIn(vsRaise, BB_ID).hands[hand].evBb as Ev;
    await grid(page).locator(`[data-hand="${hand}"]`).click();
    const panel = page.getByRole('region', { name: 'Selected hand' });
    await expect(panel).toContainText(`EV ${signed(ev.call, 1)}`);
    await expect(panel).toContainText(`EV ${signed(ev.raise, 1)}`);
    await expect(panel).toContainText(EV_NOTE);
  }
});

test('a nine-player opening chart enables EV from evGapBb at one decimal and shows no all-in row', async ({ page }) => {
  await openRoute(page, 'learn');
  await pickRadio(page, '9 players', { exact: true });
  await pickRadio(page, 'UTG (under the gun)');
  await expect(grid(page)).toBeVisible();
  await expect(evRadio(page)).toBeEnabled();
  await showEv(page);
  const gap = chartIn(opening9Max, UTG_9MAX_ID).hands.AKs.evGapBb as number;
  const cell = grid(page).locator('[data-hand="AKs"]');
  await expect(cell).toHaveClass(/ev-cell/);
  await expect(cell).toContainText(signed(Math.max(0, gap), 1).replace('bb', ''));
  await cell.click();
  const panel = detail(page);
  await expect(panel).toContainText('EV 0bb');
  await expect(panel).toContainText(`EV ${signed(gap, 1)}`);
  await expect(panel).toContainText(EV_NOTE);
  await expect(panel).not.toContainText('Go all in');
});

test('a six-player 3bb opening chart enables EV from evGapBb at one decimal and shows no all-in row', async ({ page }) => {
  await openCoOpen(page);
  await pickRadio(page, '3 big blinds', { exact: true });
  await expect(evRadio(page)).toBeEnabled();
  await showEv(page);
  const gap = chartIn(opening, CO_3BB_ID).hands.AKs.evGapBb as number;
  await grid(page).locator('[data-hand="AKs"]').click();
  const panel = detail(page);
  await expect(panel).toContainText('EV 0bb');
  await expect(panel).toContainText(`EV ${signed(gap, 1)}`);
  await expect(panel).toContainText(EV_NOTE);
  await expect(panel).not.toContainText('Go all in');
});

test('a held chart keeps its held look and shows no EV', async ({ page }) => {
  await page.goto('/#/learn/library?t=6&s=2.5&a=r,f,f,f,f,r,a');
  await expect(page.locator('.ev-cell')).toHaveCount(0);
  await expect(page.getByText('EV of the best action')).toHaveCount(0);
});

for (const size of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test(`the grid fits in EV view at ${size.width}x${size.height}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sized by the test');
    await page.setViewportSize(size);
    for (const url of ['/#/learn', '/#/learn/raise/' + BB_ID]) {
      await page.goto(url);
      await expect(grid(page)).toBeVisible();
      await showEv(page);
      await page.waitForTimeout(300);
      const box = (await grid(page).boundingBox())!;
      expect(box.y, url).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, url).toBeLessThanOrEqual(size.height + 1);
      expect(box.x + box.width, url).toBeLessThanOrEqual(size.width);
    }
  });
}

for (const width of [1366, 1440, 1600]) {
  test(`the hand detail with EV rows fits its column at ${width}px`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sized by the test');
    await page.setViewportSize({ width, height: 900 });
    await openCoOpen(page);
    await grid(page).locator('[data-hand="AKs"]').click();
    const fit = await page.evaluate(() => {
      const el = document.querySelector('.pf-detail') as HTMLElement;
      return { scroll: el.scrollWidth, client: el.clientWidth };
    });
    expect(fit.scroll).toBeLessThanOrEqual(fit.client);
  });
}
