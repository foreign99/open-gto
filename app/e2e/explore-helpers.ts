import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

/** The Change popover of the setup row, which holds the match-up and flop controls. */
export const picker = (page: Page) => page.getByRole('group', { name: 'Match-up and flop' });
export const notice = (page: Page) => page.getByRole('status', { name: 'Flop notice' });
/** The seat to act's choices as tiles. */
export const decision = (page: Page) => page.getByRole('group', { name: /^Actions for/ });
export const sheet = (page: Page) => page.getByRole('dialog', { name: 'Pick a flop' });
export const board = (page: Page, names: string) => page.getByRole('img', { name: `Board: ${names}` });
export const anyBoard = (page: Page) => page.getByRole('img', { name: /^Board: / });

/** Opens the Change popover when it is closed, and returns the controls. */
export async function openPicker(page: Page): Promise<Locator> {
  if (!(await picker(page).isVisible())) await page.getByRole('button', { name: 'Change', exact: true }).click();
  await expect(picker(page)).toBeVisible();
  return picker(page);
}

/** Chooses who raised, from the Spots menu. */
export async function pickMatchup(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: 'Spots', exact: true }).click();
  await page.getByRole('group', { name: 'Spots' }).getByRole('button', { name: title, exact: true }).click();
}

/** Opens the picker dialog from the "Solved flops" button of the Change popover. */
export async function openSheet(page: Page): Promise<Locator> {
  await (await openPicker(page)).getByRole('button', { name: 'Solved flops', exact: true }).click();
  await expect(sheet(page)).toBeVisible();
  return sheet(page);
}

/** Opens the card grid on one slot ("Third card"). */
export async function openGrid(page: Page, slot: 'First' | 'Second' | 'Third'): Promise<Locator> {
  await (await openPicker(page)).getByRole('button', { name: new RegExp(`^${slot} card`) }).click();
  const grid = sheet(page).getByRole('group', { name: `Choose the ${slot.toLowerCase()} card` });
  await expect(grid).toBeVisible();
  return grid;
}

/** Types a flop in the text field of the Change popover and shows it. */
export async function typeFlop(page: Page, text: string): Promise<void> {
  const where = await openPicker(page);
  await where.getByLabel('Type a flop').fill(text);
  await where.getByRole('button', { name: 'Show', exact: true }).click();
}

/** The grid is on screen in every layout now. */
export async function showGrid(page: Page): Promise<void> {
  await expect(page.getByRole('grid')).toBeVisible();
}
