import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));

test('built dist has sitemap.xml, 404.html, static chart and learning pages, and valid JSON-LD in index.html', () => {
  const sitemapPath = join(DIST, 'sitemap.xml');
  const notFoundPath = join(DIST, '404.html');
  const indexPath = join(DIST, 'index.html');
  const chartsIndexPath = join(DIST, 'charts', 'index.html');
  const utgChartPath = join(DIST, 'charts', '6max', 'utg-open-2-5bb', 'index.html');
  const learnIndexPath = join(DIST, 'learn-poker', 'index.html');
  const glossaryPath = join(DIST, 'learn-poker', 'glossary', 'index.html');

  expect(existsSync(sitemapPath)).toBe(true);
  expect(existsSync(notFoundPath)).toBe(true);
  expect(existsSync(chartsIndexPath)).toBe(true);
  expect(existsSync(utgChartPath)).toBe(true);
  expect(existsSync(learnIndexPath)).toBe(true);
  expect(existsSync(glossaryPath)).toBe(true);

  const sitemap = readFileSync(sitemapPath, 'utf8');
  expect(sitemap).toContain('<loc>https://gtolibre.app/</loc>');
  expect(sitemap).toContain('<loc>https://gtolibre.app/charts/</loc>');
  expect(sitemap).toContain('<loc>https://gtolibre.app/charts/6max/utg-open-2-5bb/</loc>');
  expect(sitemap).toContain('<loc>https://gtolibre.app/learn-poker/</loc>');
  expect(sitemap).toContain('<loc>https://gtolibre.app/learn-poker/how-the-charts-were-made/</loc>');
  expect(sitemap).toContain('<loc>https://gtolibre.app/learn-poker/glossary/</loc>');
  expect(sitemap).not.toContain('404.html');
  expect(sitemap).not.toContain('4bet');
  expect(sitemap).not.toContain('#');

  const indexHtml = readFileSync(indexPath, 'utf8');
  const match = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(indexHtml);
  expect(match).not.toBeNull();
  const ld = JSON.parse(match![1]) as Record<string, unknown>;
  expect(ld['@type']).toBe('WebApplication');
});

test('document title and meta description update across routes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'route metadata is identical across viewports');

  await page.goto('/');
  await expect(page).toHaveTitle(/^GTO Libre Beta: free poker opening charts and drills$/);
  const homeDesc = await page.locator('meta[name="description"]').getAttribute('content');
  expect(homeDesc).toContain('Free to use.');

  await page.goto('/#/practice');
  await expect(page).toHaveTitle(/^Practice \| GTO Libre Beta$/);
  const practiceDesc = await page.locator('meta[name="description"]').getAttribute('content');
  expect(practiceDesc).not.toBe(homeDesc);

  await page.goto('/#/explore');
  await expect(page).toHaveTitle(/^Explore solved flops \| GTO Libre Beta$/);
  const exploreDesc = await page.locator('meta[name="description"]').getAttribute('content');
  expect(exploreDesc).toContain('100 solved flops');

  await page.goto('/#/about');
  await expect(page).toHaveTitle(/^About \| GTO Libre Beta$/);
  const aboutDesc = await page.locator('meta[name="description"]').getAttribute('content');
  expect(aboutDesc).toContain('simplified model');
});
