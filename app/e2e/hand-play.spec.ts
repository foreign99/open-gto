import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const grid = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
const seatGroup = (page: Page, name: string | RegExp) => page.getByRole('group', { name });
const chip = (page: Page, seat: string | RegExp, text: RegExp | string) => seatGroup(page, seat).getByRole('button', { name: text });

async function open(page: Page): Promise<void> {
  await page.goto('/#/learn/hand');
  await expect(grid(page)).toBeVisible();
}

test('opens on a hand under way, with the big blind to act against the cutoff', async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle(/^Play a hand \|/);
  await expect(page.getByRole('heading', { level: 2, name: 'Big blind facing a raise from the cutoff' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'The hand' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'The spot' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Selected hand' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'By hand type' })).toBeVisible();
  await expect(page.getByLabel('Seats in acting order')).toHaveCount(0);
  // Cutoff raised; the seats before and after folded. The seat to act has the group "Big blind".
  await expect(chip(page, 'Cutoff', /^Raise/)).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Under the gun', /^Fold/)).toHaveAttribute('aria-pressed', 'true');
  // Pot 4bb, 1.5bb to call, 27% to break even.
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
  // The cutoff folds instead of raising: the button is now first with nobody ahead of it.
  await chip(page, 'Cutoff', /^Fold/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Button, first to act' })).toBeVisible();
  await expect(chip(page, 'Cutoff', /^Fold/)).toHaveAttribute('aria-pressed', 'true');
  // The seats after the replay point are open again.
  await expect(chip(page, 'Small blind', /^Fold/)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'The spot' })).toContainText('raise size');
});

test('a three-bet ends in a chart that is held back, and says so plainly', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await chip(page, 'Under the gun', /^Fold/).click();
  await chip(page, 'Hijack', /^Fold/).click();
  await chip(page, 'Cutoff', /^Raise/).click();
  await chip(page, 'Button', /^3-bet/).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Cutoff facing a re-raise from the button' })).toBeVisible();
  await chip(page, /^Cutoff, facing the three-bet/, /^All-in/).click();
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

test('choosing a hand shows its exact shares and the ring', async ({ page }) => {
  await open(page);
  await grid(page).locator('[data-hand="KQs"]').click();
  await expect(grid(page).locator('[data-hand="KQs"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Selected hand' })).toContainText('KQs');
  await expect(page.getByRole('region', { name: 'Selected hand' })).toContainText('Most played');
});

test('the arrow keys move the grid selection', async ({ page }) => {
  await open(page);
  const aa = grid(page).locator('[data-hand="AKs"]');
  await aa.focus();
  await page.keyboard.press('ArrowRight');
  await expect(grid(page).locator('[data-hand="AQs"]')).toHaveAttribute('aria-pressed', 'true');
});

test('Simplified and Mixed switch the chart style', async ({ page }) => {
  await open(page);
  const mixed = page.getByRole('radio', { name: 'Mixed' });
  await mixed.check();
  await expect(mixed).toBeChecked();
  await page.getByRole('radio', { name: 'Simplified' }).check();
  await expect(page.getByRole('radio', { name: 'Simplified' })).toBeChecked();
});

for (const size of [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test(`does not scroll the page at ${size.width}x${size.height}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'checked on the desktop project');
    await page.setViewportSize(size);
    await open(page);
    for (const line of [[], ['Under the gun', 'Raise'], ['Hijack', 'Fold'], ['Cutoff', '3-bet']]) {
      if (line.length === 2) await chip(page, line[0], new RegExp(`^${line[1]}`)).click();
      const { scrollHeight, innerHeight, scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollHeight, `page height at ${size.width}x${size.height}`).toBeLessThanOrEqual(innerHeight);
      expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
    }
  });
}

test('the three columns sit level with the grid and the grid has the app size', async ({ page, isMobile }) => {
  test.skip(isMobile, 'checked on the desktop project');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
  const chart = await box('.hp-chart');
  const left = await box('.hp-col-left');
  const right = await box('.hp-col-right');
  expect(Math.abs(left.y + left.height - (chart.y + chart.height))).toBeLessThanOrEqual(1);
  expect(Math.abs(right.y + right.height - (chart.y + chart.height))).toBeLessThanOrEqual(1);
  const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hp-grid')!).width));
  const wanted = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.width = 'var(--hand-grid-size)';
    document.body.append(probe);
    const width = parseFloat(getComputedStyle(probe).width);
    probe.remove();
    return width;
  });
  expect(Math.abs(size - wanted)).toBeLessThanOrEqual(1);
  // Centered as a group: equal room left and right of the three columns.
  const trio = await box('.hp-trio');
  expect(Math.abs(left.x - 0 - (1440 - (right.x + right.width)))).toBeLessThanOrEqual(2);
  expect(trio.width).toBeGreaterThan(0);
});

test('on a phone the panels stack in reading order and nothing scrolls sideways', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'checked on the phone project');
  await open(page);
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

test('Learn links to Play a hand', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('link', { name: 'Play a hand' }).click();
  await expect(page).toHaveURL(/#\/learn\/hand$/);
  await expect(grid(page)).toBeVisible();
});
