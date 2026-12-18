import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const seatGroup = (page: Page, name: string | RegExp) => page.getByRole('group', { name });
const chip = (page: Page, seat: string | RegExp, text: RegExp | string) => seatGroup(page, seat).getByRole('button', { name: text });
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
  await expect(page.getByRole('heading', { level: 2, name: 'Big blind facing a raise from the cutoff' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'The hand' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'The spot' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Selected hand' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'By hand type' })).toBeVisible();
  await expect(chip(page, 'Cutoff', /^Raise/)).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Under the gun', /^Fold/)).toHaveAttribute('aria-pressed', 'true');
  const spot = page.getByRole('region', { name: 'The spot' });
  await expect(spot).toContainText('4bb');
  await expect(spot).toContainText('1.5bb');
  await expect(spot).toContainText('27%');
  await expect(spot).toContainText('Pot odds only');
});

test('picking an action on the seat to act moves the hand on', async ({ page }) => {
  await open(page);
  await chip(page, 'Big blind', /^Call/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'To the flop' })).toBeVisible();
  await expect(chip(page, 'Big blind', /^Call/)).toHaveAttribute('aria-pressed', 'true');
});

test('a different action on an earlier seat replays the hand from there', async ({ page }) => {
  await open(page);
  await chip(page, 'Cutoff', /^Fold/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Button, first to act' })).toBeVisible();
  await expect(chip(page, 'Cutoff', /^Fold/)).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Small blind', /^Fold/)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'The spot' })).toContainText('raise size');
});

test('a choice with no chart behind it is dimmed, and its address says so plainly', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await chip(page, 'Under the gun', /^Fold/).click();
  await chip(page, 'Hijack', /^Fold/).click();
  await chip(page, 'Cutoff', /^Raise/).click();
  await chip(page, 'Button', /^3-bet/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Cutoff facing a re-raise from the button' })).toBeVisible();
  const allIn = chip(page, /^Cutoff, facing the three-bet/, /^All-in/);
  await expect(allIn).toBeDisabled();
  await expect(allIn).toHaveAttribute('title', 'Not solved yet');
  await expect(chip(page, /^Cutoff, facing the three-bet/, /^Call/)).toBeEnabled();

  await open(page, '/#/learn/library?t=6&s=2.5&a=f,f,r,r,a');
  await expect(page.getByRole('heading', { level: 2, name: 'No chart for this spot yet' })).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
});

test('a call with players behind is shown as planned', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await chip(page, 'Under the gun', /^Raise/).click();
  await chip(page, 'Hijack', /^Call/).click();
  await expect(page.getByText('Three-player spot. Planned, not solved yet.').first()).toBeVisible();
});

test('nine players and raise sizes work from the settings bar', async ({ page }) => {
  await open(page, '/#/learn/library?t=6&s=2.5');
  await page.getByRole('radio', { name: '3 big blinds', exact: true }).check({ force: true });
  await expect(page).toHaveURL(/s=3/);
  await expect(chip(page, 'Under the gun', /^Raise/)).toBeDisabled();
  await open(page, '/#/learn/library?t=6&s=3&a=r');
  await expect(page.getByRole('heading', { level: 2, name: 'No chart for this spot yet' })).toBeVisible();
  await expect(page.getByText(/At the 3bb raise size only the opening charts are solved/).first()).toBeVisible();

  await open(page, '/#/learn/library?t=6&s=2.5&a=f,f,r');
  await expect(page.getByRole('radio', { name: '3 big blinds', exact: true })).toBeDisabled();
  await expect(page.getByRole('radio', { name: '2 big blinds', exact: true })).toBeDisabled();
  await expect(page.getByRole('radio', { name: '2.5 big blinds', exact: true })).toBeEnabled();

  await page.getByRole('radio', { name: '9 players', exact: true }).check({ force: true });
  await expect(page).toHaveURL(/t=9&s=2\.5/);
  await expect(page.locator('.hp-seat')).toHaveCount(9);
  await expect(page.getByRole('img', { name: /^9 players/ })).toBeVisible();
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
  await expect(picked).toContainText('Most played');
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
    test(`${table.name} fits with no page scroll and no inner scroll at ${size.width}x${size.height}`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'checked on the desktop project');
      await page.setViewportSize(size);
      await open(page, table.url);
      const fit = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        cols: ['.hp-col-left', '.hp-col-mid', '.hp-col-right'].map((sel) => {
          const el = document.querySelector(sel) as HTMLElement;
          return { sel, scrollH: el.scrollHeight, clientH: el.clientHeight };
        }),
      }));
      expect(fit.scrollHeight, `page height at ${size.width}x${size.height}`).toBeLessThanOrEqual(fit.innerHeight);
      expect(fit.scrollWidth, `page width at ${size.width}x${size.height}`).toBeLessThanOrEqual(fit.innerWidth);
      for (const col of fit.cols) {
        expect(col.scrollH, `${col.sel} inner scroll at ${size.width}x${size.height}`).toBeLessThanOrEqual(col.clientH + 1);
      }
    });
  }
}

test('the three columns sit level with the grid', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
  const chart = await box('.hp-chart');
  const left = await box('.hp-col-left');
  const right = await box('.hp-col-right');
  expect(Math.abs(left.y + left.height - (chart.y + chart.height))).toBeLessThanOrEqual(1);
  expect(Math.abs(right.y + right.height - (chart.y + chart.height))).toBeLessThanOrEqual(1);
});

for (const width of [390, 360]) {
  for (const table of [
    { name: 'six players', url: BB_VS_CO },
    { name: 'nine players', url: '/#/learn/library?t=9&s=2.5&a=f,f,f' },
  ]) {
    test(`on a ${width}px phone (${table.name}) the panels stack with no sideways scroll`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'checked on the phone project');
      await page.setViewportSize({ width, height: 844 });
      await open(page, table.url);
      const tops = await page.evaluate(() => {
        const y = (name: string) =>
          document.querySelector(`[aria-labelledby="${name}"], [aria-label="${name}"]`)!.getBoundingClientRect().top + window.scrollY;
        return ['hp-hand-heading', 'hp-spot-heading', 'hp-chart-heading', 'hp-picked-heading', 'hp-types-heading', 'The table'].map(y);
      });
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
