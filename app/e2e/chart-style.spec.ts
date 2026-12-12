import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const MODES = ['/#/learn', '/#/learn/raise', '/#/learn/library'] as const;
const simplified = (page: Page) => page.getByRole('radio', { name: 'Simplified', exact: true });
const mixed = (page: Page) => page.getByRole('radio', { name: 'Mixed', exact: true });
const line = (page: Page) =>
  page.getByText('Each hand shows its most played action. Switch to Mixed for the exact split.');
const cells = (page: Page) => page.getByRole('grid', { name: 'Starting hands, 13 by 13' }).getByRole('button');

/** The grid's cell names, which say the single action in Simplified and the mix in Mixed. */
async function cellNames(page: Page): Promise<string[]> {
  return cells(page).evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent ?? ''));
}

async function chooseMixed(page: Page): Promise<void> {
  await mixed(page).check({ force: true });
  await expect(mixed(page)).toBeChecked();
}

test.describe('on a fresh browser', () => {
  for (const mode of MODES) {
    test(`${mode} opens in Simplified, with the line and one action per cell`, async ({ page }) => {
      await page.goto(mode);
      await expect(simplified(page)).toBeChecked();
      await expect(mixed(page)).not.toBeChecked();
      await expect(line(page)).toBeVisible();
      await expect(page.getByRole('group', { name: 'How each hand is drawn' })).toBeVisible();
      await expect(cells(page).first()).toBeVisible();
      const names = await cellNames(page);
      expect(names.length).toBeGreaterThan(100);
      const inRange = names.filter((name) => !/not in your range/i.test(name));
      expect(inRange.length).toBeGreaterThan(0);
      // "Ace King suited, raise", never a share such as "raise 62%" or "sometimes raise".
      for (const name of inRange) expect(name, name).not.toMatch(/\d+%|sometimes/i);
    });
  }

  test('the switch is in view without scrolling on the first screen', async ({ page }) => {
    await page.goto('/#/learn');
    await expect(simplified(page)).toBeVisible();
    const box = await page.getByRole('group', { name: 'How each hand is drawn' }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  });
});

test('Mixed shows the split and drops the line', async ({ page }) => {
  await page.goto('/#/learn');
  await chooseMixed(page);
  await expect(line(page)).toHaveCount(0);
  const names = await cellNames(page);
  expect(names.some((name) => /sometimes raise/i.test(name))).toBe(true);
  await expect(page.getByRole('list', { name: 'Legend' })).toContainText('Sometimes raise');
});

test('the choice is kept across a reload and across the three modes', async ({ page }) => {
  await page.goto('/#/learn');
  await chooseMixed(page);
  await page.reload();
  await expect(mixed(page)).toBeChecked();
  for (const mode of MODES) {
    await page.goto('about:blank');
    await page.goto(mode);
    await expect(mixed(page)).toBeChecked();
    await expect(line(page)).toHaveCount(0);
  }
  await simplified(page).check({ force: true });
  await page.goto('about:blank');
  await page.goto('/#/learn/raise');
  await expect(simplified(page)).toBeChecked();
});

test('the totals above the chart are the same in both views', async ({ page }) => {
  await page.goto('/#/learn/raise');
  const totals = page.getByRole('region', { name: 'Totals for this chart' });
  await expect(totals).toBeVisible();
  const before = await totals.innerText();
  expect(before).toMatch(/\d+%/);
  await chooseMixed(page);
  expect(await totals.innerText()).toBe(before);

  await page.goto('about:blank');
  await page.goto('/#/learn');
  const heading = page.locator('.pf-head-top');
  await expect(heading).toContainText(/of hands raised/);
  await simplified(page).check({ force: true });
  await expect(simplified(page)).toBeChecked();
  // The figure counts up when the chart opens, so let it settle before reading it.
  await page.waitForTimeout(1500);
  const open = await heading.innerText();
  await chooseMixed(page);
  await page.waitForTimeout(500);
  expect(await heading.innerText()).toBe(open);
});

test('the hand detail shows the exact mix in Simplified', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/#/learn/raise');
  await expect(simplified(page)).toBeChecked();
  const names = await cellNames(page);
  const hand = names.find((name) => !/not in your range/i.test(name))!;
  await cells(page).filter({ has: page.locator(':scope') }).first().waitFor();
  await page.getByRole('button', { name: hand, exact: true }).click();
  const detail = page.getByRole('region', { name: 'Selected hand' });
  await expect(detail).toContainText(/\d+%|under 1%/);
  await expect(detail).toContainText('Fold');
});

test('the switch is disabled in the EV view, and the choice comes back after', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('radio', { name: 'EV', exact: true }).check({ force: true });
  await expect(simplified(page)).toBeDisabled();
  await expect(mixed(page)).toBeDisabled();
  await expect(line(page)).toHaveCount(0);
  await page.getByRole('radio', { name: 'Strategy', exact: true }).check({ force: true });
  await expect(simplified(page)).toBeEnabled();
  await expect(simplified(page)).toBeChecked();
});

test('the radios can be reached and used from the keyboard', async ({ page }) => {
  await page.goto('/#/learn');
  await simplified(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(mixed(page)).toBeChecked();
  await expect(mixed(page)).toBeFocused();
});
