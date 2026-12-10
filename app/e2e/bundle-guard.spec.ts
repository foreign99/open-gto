import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

// Runs against the production preview and reads the files it serves.
const DIST = fileURLToPath(new URL('../dist', import.meta.url));

/** Words that appear only in the test lessons and in the code that loads them. */
const FIXTURE_MARKERS = [
  'fixture-lesson',
  'text-choice-lesson',
  'Fixture lesson',
  'Text and choice lesson',
  'opengto.dev.fixtures',
  'installDevFixtures',
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

test('no fixture lesson or fixture loader is in the production bundle', () => {
  const built = files(DIST).filter((path) => /\.(js|css|html|json|map)$/.test(path));
  expect(built.length).toBeGreaterThan(0);
  for (const path of built) {
    const text = readFileSync(path, 'utf8');
    for (const marker of FIXTURE_MARKERS) {
      expect(text.includes(marker), `${marker} found in ${path}`).toBe(false);
    }
  }
});

test('the old precomputed flop chunks are not in the production build, even with a local copy in public', () => {
  const stray = files(DIST).filter((path) => /[\\/]chunks[\\/]/.test(path));
  expect(stray, 'dist should hold no chunks folder').toEqual([]);
});

test('a fixture lesson address goes to the list in the production build, whatever storage says', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('opengto.dev.fixtures', 'lesson'));
  await page.goto('/#/basics/text-choice-lesson');
  await expect(page.getByRole('heading', { level: 1, name: 'Start from the basics' })).toBeVisible();
  await expect(page).toHaveURL(/#\/basics$/);
  // Only the two shipped lessons are on the ladder; no fixture is.
  await expect(page.getByText('Coming later')).toHaveCount(8);
  await expect(page.locator('.ladder a[href*="text-choice"]')).toHaveCount(0);
});
