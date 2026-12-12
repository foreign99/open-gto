import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

export type RouteName = 'landing' | 'learn' | 'practise' | 'explore' | 'about' | 'next' | 'work' | 'basics' | 'spots';

export const ROUTE_HASH: Record<RouteName, string> = {
  landing: '#/',
  learn: '#/learn',
  practise: '#/practise',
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
  practise: 'Practise',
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
  const radio = page.getByRole('radio', { name, ...options });
  await page.locator('label').filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

/** The navigation link a visitor sees at this size: top links on desktop, bottom bar on a phone. */
export function modeLink(page: Page, name: 'Learn' | 'Practise' | 'Explore', isMobile: boolean): Locator {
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
  await page.getByRole('radio', { name: 'Mixed', exact: true }).check({ force: true });
}
