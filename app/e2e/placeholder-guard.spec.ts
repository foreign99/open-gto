import { expect, test } from './fixtures';
import { openRoute, pickRadio } from './helpers';
import { serveNinePlayerAsPlaceholder } from './placeholder-fixture';

// Runs against the production preview, which refuses to drill on placeholder charts. Every
// shipped cash chart set is solved, so each test first has the preview serve the nine-player
// set marked as a placeholder (the fixture), and checks at the end that it did.
let swapped: () => boolean = () => false;
test.beforeEach(async ({ page }) => {
  swapped = await serveNinePlayerAsPlaceholder(page);
});
test.afterEach(() => {
  expect(swapped(), 'the nine-player chunk was served as a placeholder').toBe(true);
});

const NOTICE = 'Placeholder charts.';
const SWITCHED_OFF =
  'Drills on nine-player tables are switched off in this build because those charts are placeholders.';

test('Practise runs on six players and refuses to start on nine-player placeholder charts', async ({ page }) => {
  await openRoute(page, 'practise');
  await expect(page.getByRole('radio', { name: '6 players' })).toBeChecked();
  await expect(page.getByText(NOTICE)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Start a 20 hand session/ })).toBeVisible();

  await pickRadio(page, '9 players');
  await expect(page.getByText(SWITCHED_OFF)).toBeVisible();
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page.getByRole('button', { name: /Start a 20 hand session/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Raise/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Fold/ })).toHaveCount(0);
  // The table size can still be changed, but no seat or raise size is on offer.
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: '9 players' })).toBeChecked();
});

test('Learn says the nine-player charts are placeholders and the six-player charts are not', async ({ page }) => {
  await openRoute(page, 'learn');
  const grid = page.getByRole('grid', { name: 'Starting hands, 13 by 13' });
  await expect(grid.getByRole('button')).toHaveCount(169);
  await expect(page.getByText(NOTICE)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Placeholder charts' })).toHaveCount(0);

  await pickRadio(page, '9 players');
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page.getByText('The nine-player charts are not solved yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Placeholder charts' })).toBeVisible();
  await expect(grid.getByRole('button')).toHaveCount(169);

  await pickRadio(page, '6 players');
  await expect(page.getByText(NOTICE)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Placeholder charts' })).toHaveCount(0);
});

test('the landing page says so only while the nine-player table is shown', async ({ page }) => {
  await openRoute(page, 'landing');
  await expect(page.getByText(/^Placeholder charts\./)).toHaveCount(0);
  await pickRadio(page, '9 players');
  await expect(page.getByText(/^Placeholder charts\./).first()).toBeVisible();
});

test('a stored nine-player session never reaches the drill in this build', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'opengto.drillSetup.v1',
      JSON.stringify({ seat: 'CO', openSizeBb: 2.5, format: '9max' }),
    );
  });
  await openRoute(page, 'practise');
  await expect(page.getByText(SWITCHED_OFF)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Raise/ })).toHaveCount(0);
});

test('the chart lesson never teaches from a nine-player placeholder chart', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    localStorage.setItem('opengto.format.v1', '9max');
    sessionStorage.setItem('seeded', '1');
  });
  await page.goto('/#/basics/chart');
  for (const hand of ['AKs', '77', 'T9o']) await page.locator(`.hand-grid [data-hand="${hand}"]`).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Red and dark/ })).toBeVisible();
  await expect(page.getByText('The chart for this table size is not ready yet.')).toBeVisible();
  await expect(page.locator('.hand-grid')).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Part red/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip this step' })).toBeVisible();
});

// With Math.random fixed at 0 the chart lesson draws, in order: find a suited hand, find an
// offsuit hand, then the two raise-or-fold questions, which need the nine-player chart.
test('a lesson run with questions skipped for a chart that is not ready is read, not passed', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('opengto.format.v1', '9max');
    Math.random = () => 0;
  });
  await page.goto('/#/basics/chart');
  await page.getByRole('button', { name: 'I know this: take the questions' }).click();
  const finds: Array<[RegExp, string]> = [
    [/pair on the grid/, '77'],
    [/suited hand on the grid/, 'AKs'],
    [/offsuit hand on the grid/, 'T9o'],
  ];
  let skipped = 0;
  for (let guard = 0; guard < 8 && (await page.locator('h2.lesson-question').count()) > 0; guard += 1) {
    const ask = (await page.locator('h2.lesson-question').textContent()) ?? '';
    const find = finds.find(([pattern]) => pattern.test(ask));
    if (!find) {
      await page.getByRole('button', { name: 'Skip this question' }).click();
      skipped += 1;
      continue;
    }
    await page.locator(`.hand-grid [data-hand="${find[1]}"]`).click();
    await page.getByRole('button', { name: /^(Next question|Finish)$/ }).click();
  }
  expect(skipped).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson done' })).toBeVisible();
  await expect(page.getByText('You answered every question right.')).toHaveCount(0);
  await expect(
    page.getByText('You skipped questions whose charts are not ready yet, so this lesson is read but not passed.'),
  ).toBeVisible();
  const passed = await page.evaluate(() => JSON.parse(localStorage.getItem('opengto.basics.v1') ?? '{}').passed ?? {});
  expect(passed).toEqual({});
});
