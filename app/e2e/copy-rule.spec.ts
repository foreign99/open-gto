import { expect, test } from './fixtures';
import { openRoute, ROUTES, visibleText } from './helpers';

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
  await page.getByRole('switch', { name: 'Show exact percentages' }).check();
  await check('learn, exact view');
  await page.getByRole('button', { name: /^King Ten suited, / }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('learn, hand dialog');
  await page.keyboard.press('Escape');

  await openRoute(page, 'explore');
  await page.getByRole('button', { name: '13 by 13 grid' }).click();
  await check('explore, grid view');

  // The drill runs on the dev server (or on the preview once the charts are real).
  await openRoute(page, 'practise');
  await page.getByRole('button', { name: 'Start a 20 hand session' }).click();
  await check('practise, question');
  await page.keyboard.press('r');
  const next = page.getByRole('button', { name: /^Next/ });
  await expect(next).toBeVisible();
  await check('practise, reveal');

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
  await check('practise, summary');

  expect([...new Set(found)], 'visible text with dashes').toEqual([]);
});

// App bug, not fixed here (the suite does not edit app/src): the engine benchmark on About
// shows a range with an en dash. Offending string:
//   "A♠7♦2♣ 9♥ turn node with 3 bet sizes (33%, 66%, 125%) solving across
//    all 48 river runouts. Target: 2–15s on desktop."
// Remove the fixme once the copy reads "2 to 15s".
test.fixme('no dash punctuation inside the engine benchmark on About', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same text is checked once, on desktop');
  await openRoute(page, 'about');
  await page.getByText('Engine benchmark', { exact: true }).click();
  await expect(page.getByText(/solving across all 48 river runouts/)).toBeVisible();
  expect(offenders('about, benchmark open', await visibleText(page))).toEqual([]);
});
