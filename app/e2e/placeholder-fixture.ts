import type { Page } from '@playwright/test';

const NINE_PLAYER_CHUNK = /\/assets\/cash-9max-100bb-[\w-]+\.js$/;
const SOLVED = '"status":"solved"';
const PLACEHOLDER = '"status":"dev-placeholder"';

/**
 * Serves the built nine-player chart chunk with its source status changed to "dev-placeholder",
 * so the production preview sees a placeholder chart set again. Every shipped cash chart set is
 * solved, and the guard must still refuse the next set that lands as a placeholder.
 * Returns a check that the swap really happened: a test that ends without it proves nothing.
 */
export async function serveNinePlayerAsPlaceholder(page: Page): Promise<() => boolean> {
  let swapped = false;
  await page.route(NINE_PLAYER_CHUNK, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    swapped = body.includes(SOLVED);
    await route.fulfill({ response, body: body.replace(SOLVED, PLACEHOLDER) });
  });
  return () => swapped;
}
