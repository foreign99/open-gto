import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Where the keyboard focus is, in words a failure message can use. */
const focusedOn = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return 'nothing';
    if (element.id === 'content') return 'the page';
    return `${element.tagName.toLowerCase()}.${String(element.className).split(' ')[0]}`;
  });

async function expectFocusKept(page: Page, where: string): Promise<void> {
  const place = await focusedOn(page);
  expect(['nothing', 'the page'], `${where}: focus fell to ${place}`).not.toContain(place);
}

const logText = (page: Page): Promise<string> => page.locator('.hb-logbox').innerText();

test.describe('hand entry from the keyboard', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'a physical keyboard is a desktop feature');
  });

  test('hand A is entered and saved with no Tab presses', async ({ page }) => {
    await page.goto('/#/hands/new');
    const says = page.getByTestId('says');
    const pressed: string[] = [];
    const key = (name: string) => {
      pressed.push(name);
      return page.keyboard.press(name);
    };

    // The first seat that can be chosen has focus when the screen opens: the button.
    await expect(page.locator('.t2-seat[data-seat="6"]')).toBeFocused();
    await key('Enter');
    await expectFocusKept(page, 'after choosing the seat');
    await page.keyboard.type('ah');
    await page.keyboard.type('kd');
    await expect(page.getByTestId('who')).toContainText('to act');
    await expectFocusKept(page, 'after the hole cards');

    await key('h');
    await expect(says).toContainText('Button to act');
    await key('r');
    await key('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BTN raises to 2.5');
    await expectFocusKept(page, 'after the open');
    await key('f');
    await key('c');
    await expect(says).toContainText('Pick the flop');
    await page.keyboard.type('qs');
    await page.keyboard.type('7d');
    await page.keyboard.type('2c');
    await expectFocusKept(page, 'after the flop');
    await key('x');
    await key('b');
    await key('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BTN bets 1.8');
    await key('c');
    await page.keyboard.type('5h');
    await key('x');
    await key('x');
    await page.keyboard.type('2d');
    await page.keyboard.type('6.8');
    await key('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BB bets 6.8');
    await key('c');
    await expect(page.getByText('Who won the pot?')).toBeVisible();
    await expectFocusKept(page, 'at the showdown');
    await key('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You lost 11.1 BB.' })).toBeVisible();
    await expectFocusKept(page, 'at the end');
    await key('Enter');
    await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
    expect(pressed).not.toContain('Tab');

    await page.goto('/#/hands');
    await expect(page.getByTestId('hand-row')).toContainText('Lost 11.1 BB');
  });

  test('A does not record an all-in; it only fills the amount', async ({ page }) => {
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat[data-seat="6"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-cell').first()).toBeFocused();
    await page.keyboard.type('ah');
    await page.keyboard.type('kd');
    await expect(page.getByTestId('who')).toContainText('to act');
    await page.keyboard.press('h');
    await expect(page.getByTestId('who')).toContainText('Button');
    const before = await logText(page);
    await page.keyboard.press('a');
    await expect(page.locator('[data-amt]')).toHaveValue('100');
    expect(await logText(page)).toBe(before);
    await expect(page.getByTestId('who')).toContainText('Button');
    // Only Enter records it.
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BTN raises to 100');
  });

  test('typing 12 enters 12 as the amount', async ({ page }) => {
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat[data-seat="6"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-cell').first()).toBeFocused();
    await page.keyboard.type('ah');
    await page.keyboard.type('kd');
    await expect(page.getByTestId('who')).toContainText('to act');
    await page.keyboard.press('h');
    await page.keyboard.type('12');
    await expect(page.locator('[data-amt]')).toHaveValue('12');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-amt]')).toHaveValue('');
    await page.keyboard.type('12');
    await expect(page.locator('[data-amt]')).toHaveValue('12');
    await expect(page.locator('[data-amt]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-logbox')).toContainText('BTN raises to 12');
    await expectFocusKept(page, 'after typing an amount');
  });

  test('focus stays on the panel after every action, fold and undo included', async ({ page }) => {
    await page.goto('/#/hands/new');
    await expect(page.locator('.t2-seat[data-seat="6"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hb-cell').first()).toBeFocused();
    await page.keyboard.type('as');
    await page.keyboard.type('qs');
    await expectFocusKept(page, 'cards');
    await page.keyboard.press('f');
    await expectFocusKept(page, 'fold');
    await page.keyboard.press('f');
    await expectFocusKept(page, 'second fold');
    await page.keyboard.press('Backspace');
    await expectFocusKept(page, 'undo');
    await page.keyboard.press('Control+z');
    await expectFocusKept(page, 'second undo');
    await page.getByRole('button', { name: /^Undo/ }).click();
    await expectFocusKept(page, 'undo by mouse');
  });
});
