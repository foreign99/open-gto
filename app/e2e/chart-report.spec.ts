import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openRoute } from './helpers';

const DISCORD = 'https://discord.gg/E9R2HHGKnS';
const reportButton = (page: Page) => page.getByRole('button', { name: 'Report this chart' });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Report this chart' });

/** Opens the dialog from the keyboard and checks what it holds, copies, then closes and checks focus. */
async function checkReportDialog(page: Page, mode: RegExp, extra: RegExp[], hand = '(fill in)'): Promise<void> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const opener = reportButton(page);
  await expect(opener).toBeVisible();
  await opener.focus();
  await page.keyboard.press('Enter');
  const box = dialog(page);
  await expect(box).toBeVisible();
  await expect(box.getByText('Copy this, then paste it in the chart-reports channel on Discord.')).toBeVisible();

  const text = box.getByRole('textbox', { name: 'Report text' });
  const report = await text.inputValue();
  expect(report).toMatch(mode);
  for (const part of extra) expect(report).toMatch(part);
  expect(report).toContain(`Hand: ${hand}`);
  expect(report).toContain('What looks wrong: (fill in)');
  expect(report).toContain(`Link: ${page.url()}`);

  const discord = box.getByRole('link', { name: 'Open Discord' });
  await expect(discord).toHaveAttribute('href', DISCORD);
  await expect(discord).toHaveAttribute('target', '_blank');
  await expect(discord).toHaveAttribute('rel', 'noopener noreferrer');

  await box.getByRole('button', { name: 'Copy report' }).click();
  await expect(box.getByText('Copied', { exact: true })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.split("\r\n").join("\n")).toBe(report);

  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(opener).toBeFocused();
}

test('First to act: the report dialog opens, copies and returns focus', async ({ page }) => {
  await page.goto('/#/learn');
  await checkReportDialog(page, /^Chart: First to act, (six|nine) players, [\d.]+bb\./, [/Spot: Raise first from /]);
});

test('Facing a raise: the report dialog opens, copies and returns focus', async ({ page }) => {
  await page.goto('/#/learn/raise');
  await checkReportDialog(page, /^Chart: Facing a raise, (six|nine) players, [\d.]+bb\./, [/Spot: .*facing a raise/i]);
});

test('Any situation: the report dialog opens, copies and returns focus', async ({ page }) => {
  await page.goto('/#/learn/library');
  await checkReportDialog(page, /^Chart: Any situation, (six|nine) players, [\d.]+bb\./, [/Spot: .+/], 'AJo');
});

test('Explore: the report holds the board, who raised and the line', async ({ page }) => {
  await openRoute(page, 'explore');
  await checkReportDialog(page, /^Chart: Explore\./, [/Spot: (Flop|Turn|River) /, /Line so far: /, /Pot [\d.]+ big blinds\./]);
});

test('the dialog closes from its close button too', async ({ page }) => {
  await page.goto('/#/learn');
  await reportButton(page).click();
  await dialog(page).getByRole('button', { name: /close/i }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(reportButton(page)).toBeFocused();
});

test('a picked hand goes into the report', async ({ page, isMobile }) => {
  // On a phone the hand opens a dialog that closes with its selection, so there is no hand to carry over.
  test.skip(isMobile, 'the hand sheet clears the pick on close');
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/#/learn');
  await page.getByRole('button', { name: /^Ace King suited, / }).click();
  await reportButton(page).click();
  await expect(dialog(page).getByRole('textbox', { name: 'Report text' })).toHaveValue(/Hand: AKs/);
});

for (const path of ['/', '/#/learn']) {
  test(`the footer Feedback link on ${path} goes to Discord in a new tab`, async ({ page }) => {
    await page.goto(path);
    const link = page.getByRole('link', { name: 'Feedback on Discord (opens in a new tab)' });
    await expect(link).toHaveText('Feedback');
    await expect(link).toHaveAttribute('href', DISCORD);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
}

test('the report makes no network request of its own', async ({ page }) => {
  await page.goto('/#/learn');
  await page.waitForLoadState('networkidle');
  const outside: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(new URL(page.url()).origin)) outside.push(request.url());
  });
  await reportButton(page).click();
  await dialog(page).getByRole('button', { name: 'Copy report' }).click();
  expect(outside).toEqual([]);
});
