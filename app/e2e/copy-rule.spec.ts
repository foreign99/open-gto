import { expect, test } from './fixtures';
import { showGrid } from './explore-helpers';
import { openRoute, ROUTES, visibleText, chooseMixedView } from './helpers';

// No em dash, no en dash, no double hyphen in anything a visitor can read.
const FORBIDDEN = /—|–| -- /;

function offenders(screen: string, text: string): string[] {
  return text
    .split('\n')
    .filter((line) => FORBIDDEN.test(line))
    .map((line) => `${screen}: ${line.trim()}`);
}

test('no dash punctuation appears in visible text on any screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same text is checked once, on desktop');
  test.setTimeout(120_000);
  const found: string[] = [];
  const check = async (screen: string) => found.push(...offenders(screen, await visibleText(page)));

  for (const route of ROUTES) {
    await openRoute(page, route);
    await check(route);
  }

  await page.getByRole('button', { name: 'Quick guide' }).click();
  await expect(page.getByRole('dialog', { name: 'Quick guide' })).toBeVisible();
  await check('quick guide');
  await page.keyboard.press('Escape');

  await openRoute(page, 'learn');
  await chooseMixedView(page);
  await page.getByRole('switch', { name: 'Show exact percentages' }).check();
  await check('learn, exact view');
  await page.getByRole('button', { name: /^King Ten suited, / }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('learn, hand dialog');
  await page.keyboard.press('Escape');

  await openRoute(page, 'explore');
  await showGrid(page);
  await check('explore, grid view');

  // The drill runs on the dev server (or on the preview once the charts are real).
  await openRoute(page, 'practice');
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
  await check('practice, question');
  await page.keyboard.press('r');
  const next = page.getByRole('button', { name: /^Next/ });
  await expect(next).toBeVisible();
  await check('practice, reveal');

  const done = page.getByRole('heading', { name: 'Session finished' });
  const fold = page.getByRole('button', { name: /^Fold/ });
  for (let card = 0; card < 40; card += 1) {
    await page.keyboard.press('Space');
    await expect(fold.or(done)).toBeVisible();
    if (await done.isVisible()) break;
    await page.keyboard.press('f');
    await expect(next).toBeVisible();
  }
  await expect(done).toBeVisible();
  await check('practice, summary');

  expect([...new Set(found)], 'visible text with dashes').toEqual([]);
});

// The benchmark text lives behind a disclosure, so it gets its own check.
test('no dash punctuation inside the engine benchmark on About', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same text is checked once, on desktop');
  await openRoute(page, 'about');
  await page.getByText('Engine benchmark', { exact: true }).click();
  await expect(page.getByText(/solving across all 48 river runouts/)).toBeVisible();
  expect(offenders('about, benchmark open', await visibleText(page))).toEqual([]);
});
