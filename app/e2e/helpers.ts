import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

export type RouteName = 'landing' | 'learn' | 'practice' | 'explore' | 'about' | 'next' | 'work' | 'basics' | 'spots';

export const ROUTE_HASH: Record<RouteName, string> = {
  landing: '#/',
  learn: '#/learn',
  practice: '#/practice',
  explore: '#/explore',
  about: '#/about',
  next: '#/next',
  work: '#/work',
  basics: '#/basics',
  spots: '#/spots',
};

/** The h1 (or the screen's own title) that proves a route has rendered. */
export const ROUTE_HEADING: Record<RouteName, string> = {
  landing: 'Unlimited GTO practice. 100% free.',
  learn: 'First to act',
  practice: 'Practice',
  explore: 'Explore the flop, turn and river',
  about: 'About the solver',
  next: "What's next",
  work: 'The work behind a chart',
  basics: 'Start from the basics',
  spots: 'Common spots',
};

export const ROUTES = Object.keys(ROUTE_HASH) as RouteName[];

export async function openRoute(page: Page, route: RouteName): Promise<void> {
  await page.goto(`/${ROUTE_HASH[route]}`);
  await expectOnRoute(page, route);
}

export async function expectOnRoute(page: Page, route: RouteName): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: ROUTE_HEADING[route] })).toBeVisible();
}

/**
 * A new page load of the site root with the same storage. Going through about:blank
 * makes sure the browser reloads instead of treating it as a hash change.
 */
export async function freshLoad(page: Page, path = '/'): Promise<void> {
  await page.goto('about:blank');
  await page.goto(path);
}

/**
 * Chooses a radio by clicking its visible chip, as a person does. The input itself is visually
 * hidden, and a forced click on it can miss while the page is still settling.
 */
export async function pickRadio(page: Page, name: string, options: { exact?: boolean } = {}): Promise<void> {
  if (page.url().includes('#/learn')) {
    // The Learn screens keep the seat in the Spots menu and the table and raise size in the Change menu.
    const seat = /^([A-Z][A-Z0-9+]*) \(/.exec(name);
    if (seat) return pickSpot(page, `${seat[1]} first to act`);
    return pickSetting(page, name);
  }
  const radio = page.getByRole('radio', { name, ...options });
  await page.locator('label').filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

/** The navigation link a visitor sees at this size: top links on desktop, bottom bar on a phone. */
export function modeLink(page: Page, name: 'Learn' | 'Practice' | 'Explore', isMobile: boolean): Locator {
  const nav = page.getByRole('navigation', { name: isMobile ? 'Modes' : 'Main' });
  return nav.getByRole('link', { name, exact: true });
}

export function aboutLink(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About', exact: true });
}

/** The visible text of the whole page. */
export async function visibleText(page: Page): Promise<string> {
  return page.locator('body').innerText();
}

/** Switches the Learn charts from Simplified, the default, to Mixed, where cells say their split. */
export async function chooseMixedView(page: Page): Promise<void> {
  // Tap the label, as a person does: the radio itself is visually hidden, and a forced check on it misses on a phone.
  const radio = page.getByRole('radio', { name: 'Mixed', exact: true });
  await page.locator('label').filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

/** The strip of cards that holds the hand's line on the Learn screens. */
export function lineStrip(page: Page): Locator {
  return page.getByRole('region', { name: 'The hand so far' });
}

/** The card of the seat to act. Its choices are the buttons inside it. */
export function seatToAct(page: Page, seat: string | RegExp): Locator {
  return lineStrip(page).getByRole('group', { name: typeof seat === 'string' ? new RegExp(`^${seat} to act`) : seat });
}

/** Opens one of the two menus in the setup row (Change or Spots) when it is not open yet. */
export async function openSetupMenu(page: Page, name: 'Change' | 'Spots'): Promise<void> {
  const trigger = page.getByRole('button', { name, exact: true });
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
}

/** Picks a spot from the Spots menu, for example "BTN first to act" or "BB facing a CO raise". */
export async function pickSpot(page: Page, name: string): Promise<void> {
  await openSetupMenu(page, 'Spots');
  await page.getByRole('group', { name: 'Spots' }).getByRole('button', { name, exact: true }).click();
}

/** Picks a table size or raise size from the Change menu, as a person does, by its label. */
export async function pickSetting(page: Page, name: string): Promise<void> {
  await openSetupMenu(page, 'Change');
  // A new table size reloads the chart and closes the menu, so the radio is not checked afterwards.
  await page.locator('label').filter({ has: page.getByRole('radio', { name, exact: true }) }).click();
  // A raise size leaves the menu open, over the chart header on a phone. A person closes it before going on.
  const trigger = page.getByRole('button', { name: 'Change', exact: true });
  if ((await trigger.getAttribute('aria-expanded')) === 'true') await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

/** The tile for one action in the right panel, found by the start of its name. */
export function actionTile(page: Page, name: string | RegExp): Locator {
  return page.getByRole('group', { name: /^Actions for / }).getByRole('button', { name });
}

/** The share of the range an action takes, read from its tile, as a number. */
export async function tileShare(page: Page, name: string | RegExp): Promise<number> {
  const label = (await actionTile(page, name).first().getAttribute('aria-label')) ?? '';
  const match = /, (\d+(?:\.\d+)?)% of the range/.exec(label);
  if (!match) throw new Error(`No share in "${label}"`);
  return Number(match[1]);
}
