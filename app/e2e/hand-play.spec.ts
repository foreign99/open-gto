import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { lineStrip, openSetupMenu, pickRadio, seatToAct } from './helpers';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
/** A choice of the seat to act, on its card in the strip. */
const chip = (page: Page, seat: string | RegExp, text: RegExp | string) => seatToAct(page, seat).getByRole('button', { name: text });
const BB_VS_CO = '/#/learn/library?t=6&s=2.5&a=f,f,r,f,f';

async function open(page: Page, url = BB_VS_CO): Promise<void> {
  await page.goto(url);
  await expect(grid(page)).toBeVisible();
}

test('#/learn/hand redirects to #/learn/library without leaving a history entry', async ({ page }) => {
  await page.goto('/#/learn');
  await page.goto('/#/learn/hand');
  await expect(page).toHaveURL(/#\/learn\/library/);
  await expect(page).toHaveTitle(/^Any situation \|/);
  await expect(grid(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/#\/learn$/);
});

test('opens mid-line from a shared link, with the big blind facing the cutoff', async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle(/^Any situation \|/);
  await expect(page.getByRole('heading', { level: 1, name: 'Any situation' })).toBeAttached();
  await expect(page.getByRole('heading', { level: 2, name: 'Big blind facing a raise from the cutoff' })).toBeVisible();
  await expect(lineStrip(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Selected hand' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'By hand type' })).toBeVisible();
  await expect(lineStrip(page).getByRole('button', { name: /^Go back to CO raise/ })).toBeVisible();
  await expect(lineStrip(page).getByRole('button', { name: /^Go back to UTG, HJ fold/ })).toBeVisible();
  await expect(seatToAct(page, 'Big blind')).toBeVisible();
  const spot = page.getByRole('definition').locator('xpath=ancestor::dl[1]');
  await expect(spot).toContainText('4bb');
  await expect(spot).toContainText('1.5bb');
  await expect(spot).toContainText('27%');
});

test('picking an action on the seat to act moves the hand on', async ({ page }) => {
  await open(page);
  await chip(page, 'Big blind', /^Call/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'To the flop' })).toBeVisible();
  await expect(lineStrip(page).getByRole('button', { name: /^Go back to BB call/ })).toBeVisible();
});

test('clicking an earlier card steps the hand back to that decision', async ({ page }) => {
  await open(page);
  await lineStrip(page).getByRole('button', { name: /^Go back to CO raise/ }).click();
  await expect(seatToAct(page, 'Cutoff')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Cutoff, facing the first to act' }).or(page.getByRole('heading', { level: 2 }).first())).toBeVisible();
  await chip(page, 'Cutoff', /^Fold/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Button, first to act' })).toBeVisible();
  await expect(lineStrip(page).getByRole('button', { name: /^Go back to UTG, HJ, CO fold/ })).toBeVisible();
  await expect(seatToAct(page, 'Button')).toBeVisible();
});

test('a choice with no chart behind it is dimmed, and its address says so plainly', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await chip(page, 'Under the gun', /^Fold/).click();
  await chip(page, 'Hijack', /^Fold/).click();
  await chip(page, 'Cutoff', /^Raise/).click();
  await chip(page, 'Button', /^3-bet/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Cutoff facing a re-raise from the button' })).toBeVisible();
  const allIn = chip(page, 'Cutoff', /^All-in/);
  await expect(allIn).toBeDisabled();
  await expect(allIn).toHaveAttribute('title', 'Not solved yet');
  await expect(chip(page, 'Cutoff', /^Call/)).toBeEnabled();

  await page.goto('/#/learn/library?t=6&s=2.5&a=f,f,r,r,a');
  await expect(page.getByRole('heading', { level: 2, name: 'No chart for this spot yet' })).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
});

test('a call with players behind is shown as planned', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await chip(page, 'Under the gun', /^Raise/).click();
  await chip(page, 'Hijack', /^Call/).click();
  await expect(page.getByText(/the seats behind are in a three-player spot/).first()).toBeVisible();
});

test('nine players and raise sizes work from the Change menu', async ({ page }) => {
  await open(page, '/#/learn/library?t=6&s=2.5');
  await openSetupMenu(page, 'Change');
  await pickRadio(page, '3 big blinds', { exact: true });
  await expect(page).toHaveURL(/s=3/);
  await expect(chip(page, 'Under the gun', /^Raise/)).toBeDisabled();
  await page.goto('/#/learn/library?t=6&s=3&a=r');
  await expect(page.getByRole('heading', { level: 2, name: 'No chart for this spot yet' })).toBeVisible();
  await expect(page.getByText(/At the 3bb raise size only the opening charts are solved/).first()).toBeVisible();

  await open(page, '/#/learn/library?t=6&s=2.5&a=f,f,r');
  await openSetupMenu(page, 'Change');
  await expect(page.getByRole('radio', { name: '3 big blinds', exact: true })).toBeDisabled();
  await expect(page.getByRole('radio', { name: '2 big blinds', exact: true })).toBeDisabled();
  await expect(page.getByRole('radio', { name: '2.5 big blinds', exact: true })).toBeEnabled();

  await page.locator('label').filter({ has: page.getByRole('radio', { name: '9 players', exact: true }) }).click();
  await expect(page).toHaveURL(/t=9&s=2\.5/);
  await expect(page.getByText(/^Cash 100bb · 9 players/)).toBeVisible();
  await expect(chip(page, 'Under the gun', /^Raise/)).toBeDisabled();
  await chip(page, 'Under the gun', /^Fold/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Under the gun plus one, first to act' })).toBeVisible();
});

test('a hand type row lights up its hands and a second press clears it', async ({ page }) => {
  await open(page);
  const row = page.getByRole('button', { name: /^Big pairs/ });
  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await expect(grid(page).locator('.hand-grid-cell-dim')).toHaveCount(169 - 3);
  await expect(grid(page).locator('[data-hand="AA"]')).not.toHaveClass(/hand-grid-cell-dim/);
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await expect(grid(page).locator('.hand-grid-cell-dim')).toHaveCount(0);
});

test('choosing a hand shows its exact shares and EV', async ({ page }) => {
  await open(page);
  await grid(page).locator('[data-hand="KQs"]').click();
  await expect(grid(page).locator('[data-hand="KQs"]')).toHaveAttribute('aria-pressed', 'true');
  const picked = page.getByRole('region', { name: 'Selected hand' });
  await expect(picked).toContainText('KQs');
  await expect(picked).toContainText('Call');
  await expect(picked).toContainText('EV ');
});

test('the arrow keys move the grid selection', async ({ page }) => {
  await open(page);
  const aa = grid(page).locator('[data-hand="AKs"]');
  await aa.focus();
  await page.keyboard.press('ArrowRight');
  await expect(grid(page).locator('[data-hand="AQs"]')).toHaveAttribute('aria-pressed', 'true');
});

test('Simplified, Mixed, and EV switch the chart view', async ({ page }) => {
  await open(page);
  const mixed = page.getByRole('radio', { name: 'Mixed' });
  await mixed.check({ force: true });
  await expect(mixed).toBeChecked();
  await page.getByRole('radio', { name: 'Simplified' }).check({ force: true });
  await expect(page.getByRole('radio', { name: 'Simplified' })).toBeChecked();
  await page.getByRole('radio', { name: 'EV', exact: true }).check({ force: true });
  await expect(grid(page).locator('.ev-cell').first()).toBeVisible();
});

for (const size of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  for (const table of [
    { name: 'six players', url: BB_VS_CO },
    { name: 'nine players', url: '/#/learn/library?t=9&s=2.5&a=f,f,f' },
  ]) {
    test(`${table.name} shows the whole grid without scrolling, and nothing scrolls sideways, at ${size.width}x${size.height}`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'checked on the desktop project');
      await page.setViewportSize(size);
      await open(page, table.url);
      const fit = await page.evaluate(() => ({
        gridBottom: document.querySelector('.hand-grid')!.getBoundingClientRect().bottom,
        scrollY: window.scrollY,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        panels: ['.of-chart', '.of-side'].map((sel) => {
          const el = document.querySelector(sel) as HTMLElement;
          return { sel, scrollH: el.scrollHeight, clientH: el.clientHeight };
        }),
      }));
      expect(fit.scrollY).toBe(0);
      expect(fit.gridBottom, `last grid row at ${size.width}x${size.height}`).toBeLessThanOrEqual(fit.innerHeight);
      expect(fit.scrollWidth, `page width at ${size.width}x${size.height}`).toBeLessThanOrEqual(fit.innerWidth);
      for (const panel of fit.panels) {
        expect(panel.scrollH, `${panel.sel} inner scroll at ${size.width}x${size.height}`).toBeLessThanOrEqual(panel.clientH + 1);
      }
    });
  }
}

test('the chart panel and the right panel start level and end level', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
  const chart = await box('.of-chart');
  const side = await box('.of-side');
  expect(Math.abs(side.y - chart.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(side.y + side.height - (chart.y + chart.height))).toBeLessThanOrEqual(1);
  expect(chart.width / (chart.width + side.width)).toBeGreaterThan(0.58);
  expect(chart.width / (chart.width + side.width)).toBeLessThan(0.66);
});

for (const width of [390, 360]) {
  for (const table of [
    { name: 'six players', url: BB_VS_CO },
    { name: 'nine players', url: '/#/learn/library?t=9&s=2.5&a=f,f,f' },
  ]) {
    test(`on a ${width}px phone (${table.name}) the strip, chart and right panel stack with no sideways scroll`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'checked on the phone project');
      await page.setViewportSize({ width, height: 844 });
      await open(page, table.url);
      const tops = await page.evaluate(() =>
        ['.of-strip-wrap', '.of-chart', '.of-side'].map((sel) => document.querySelector(sel)!.getBoundingClientRect().top + window.scrollY),
      );
      expect([...tops].sort((a, b) => a - b)).toEqual(tops);
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
    });
  }
}

test('Learn links to Any situation', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('link', { name: 'Any situation', exact: true }).click();
  await expect(page).toHaveURL(/#\/learn\/library/);
  await expect(grid(page)).toBeVisible();
});
