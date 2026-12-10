import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

export const picker = (page: Page) => page.getByRole('region', { name: 'Choose a spot' });
export const notice = (page: Page) => picker(page).getByRole('status', { name: 'Flop notice' });
export const sheet = (page: Page) => page.getByRole('dialog', { name: 'Pick a flop' });
export const board = (page: Page, names: string) => page.getByRole('img', { name: `Board: ${names}` });
export const anyBoard = (page: Page) => page.getByRole('img', { name: /^Board: / });

/** The phone layout has one "Change flop" button; wider screens have the controls in a row. */
export async function isPhoneLayout(page: Page): Promise<boolean> {
  return page.getByRole('button', { name: 'Change flop' }).isVisible();
}

/** Opens the picker dialog: "Change flop" on a phone, "Solved flops" in the wide row. */
export async function openSheet(page: Page): Promise<Locator> {
  const phone = await isPhoneLayout(page);
  await (phone ? page.getByRole('button', { name: 'Change flop' }) : picker(page).getByRole('button', { name: 'Solved flops', exact: true })).click();
  await expect(sheet(page)).toBeVisible();
  return sheet(page);
}

/** Opens the card grid on one slot ("Third card"), on any screen size. */
export async function openGrid(page: Page, slot: 'First' | 'Second' | 'Third'): Promise<Locator> {
  const phone = await isPhoneLayout(page);
  if (phone) {
    await page.getByRole('button', { name: 'Change flop' }).click();
    await sheet(page).getByRole('button', { name: new RegExp(`^${slot} card`) }).click();
  } else {
    await picker(page).getByRole('button', { name: new RegExp(`^${slot} card`) }).click();
  }
  const grid = sheet(page).getByRole('group', { name: `Choose the ${slot.toLowerCase()} card` });
  await expect(grid).toBeVisible();
  return grid;
}

/** Types a flop in the text field (in the row, or in the sheet on a phone) and shows it. */
export async function typeFlop(page: Page, text: string): Promise<void> {
  const phone = await isPhoneLayout(page);
  const where = !phone ? picker(page) : (await sheet(page).isVisible()) ? sheet(page) : await openSheet(page);
  await where.getByLabel('Type a flop').fill(text);
  await where.getByRole('button', { name: 'Show', exact: true }).click();
}

/** Shows the 13 by 13 grid: one click on the tab below 1200px, where the grid sits beside the groups already. */
export async function showGrid(page: Page): Promise<void> {
  const tab = page.getByRole('button', { name: '13 by 13 grid' });
  if (await tab.isVisible()) await tab.click();
  await expect(page.getByRole('grid')).toBeVisible();
}
