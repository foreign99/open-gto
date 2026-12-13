import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSitemapXml, collectHtmlUrls, SITE_ORIGIN } from '../scripts/sitemap.mjs';
import { TITLE_NAME } from '../src/lib/brand';
import { HOME_DESCRIPTION, routeDescription } from '../src/shell/route-meta';
import type { Route } from '../src/shell/routes';

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const notFoundHtml = readFileSync(new URL('../public/404.html', import.meta.url), 'utf8');

describe('home page SEO head and structured data', () => {
  it('sets lang="en", keeps title under 60 chars and description under 155 chars', () => {
    expect(indexHtml).toContain('<html lang="en">');
    const rawTitle = /<title>([^<]+)<\/title>/.exec(indexHtml)?.[1] ?? '';
    const renderedTitle = rawTitle.replaceAll('%TITLE_NAME%', TITLE_NAME);
    expect(renderedTitle.length).toBeGreaterThan(20);
    expect(renderedTitle.length).toBeLessThan(60);

    const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(indexHtml)?.[1] ?? '';
    expect(description).toBe(HOME_DESCRIPTION);
    expect(description.length).toBeLessThan(155);
    expect(indexHtml).toContain('<link rel="canonical" href="https://gtolibre.app/" />');
    expect(indexHtml).toContain('name="twitter:image:alt"');
  });

  it('embeds valid WebApplication JSON-LD with accurate fields', () => {
    const match = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(indexHtml);
    expect(match).not.toBeNull();
    const data = JSON.parse(match![1]) as Record<string, unknown>;
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('WebApplication');
    expect(data.name).toBe('GTO Libre');
    expect(data.url).toBe('https://gtolibre.app/');
    expect(data.applicationCategory).toBe('GameApplication');
    expect(data.operatingSystem).toBe('Any');
    expect(typeof data.description).toBe('string');
    expect(data.description as string).toContain('in review');
    expect(data.description as string).not.toMatch(/forever|no ads|no paywall|never charge|—|–|--/i);
    const offers = data.offers as Record<string, unknown>;
    expect(offers['@type']).toBe('Offer');
    expect(offers.price).toBe('0');
  });

  it('includes readable static HTML and links inside #root before JavaScript runs', () => {
    const rootBlock = /<div id="root">([\s\S]*?)<\/div>\s*<script/.exec(indexHtml)?.[1] ?? '';
    expect(rootBlock).toContain('<h1');
    expect(rootBlock).toContain('href="#/practice"');
    expect(rootBlock).toContain('href="#/learn"');
    expect(rootBlock).toContain('href="#/basics"');
    expect(rootBlock).toContain('href="#/explore"');
    expect(rootBlock).toContain('href="#/hands"');
    expect(rootBlock).not.toMatch(/forever|no ads|no paywall|never charge|—|–| -- /i);
  });
});

describe('404 page', () => {
  it('exists, explains the page was not found, links to home, and avoids inline styles', () => {
    expect(existsSync(new URL('../public/404.html', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../public/404.css', import.meta.url))).toBe(true);
    expect(notFoundHtml).toContain('<html lang="en">');
    expect(notFoundHtml).toContain('name="robots" content="noindex"');
    expect(notFoundHtml).toContain('<h1>Page not found</h1>');
    expect(notFoundHtml).toContain('href="/"');
    expect(notFoundHtml).not.toMatch(/<style|style=/i);
    expect(notFoundHtml).not.toMatch(/—|–| -- /);
  });
});

describe('sitemap generator', () => {
  it('collects only real HTML pages, skips 404.html, and outputs valid XML', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gto-sitemap-'));
    try {
      writeFileSync(join(dir, 'index.html'), '<html></html>');
      writeFileSync(join(dir, '404.html'), '<html></html>');
      mkdirSync(join(dir, 'charts', '6max', 'utg-open'), { recursive: true });
      writeFileSync(join(dir, 'charts', '6max', 'utg-open', 'index.html'), '<html></html>');

      const urls = collectHtmlUrls(dir, SITE_ORIGIN);
      expect(urls).toEqual([
        'https://gtolibre.app/',
        'https://gtolibre.app/charts/6max/utg-open/',
      ]);

      const xml = buildSitemapXml(urls);
      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain('<loc>https://gtolibre.app/</loc>');
      expect(xml).toContain('<loc>https://gtolibre.app/charts/6max/utg-open/</loc>');
      expect(xml).not.toContain('404');
      expect(xml).not.toContain('#');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses hash URLs in sitemap output', () => {
    expect(() => buildSitemapXml(['https://gtolibre.app/#/learn'])).toThrow(/hash fragment/i);
  });
});

describe('route meta descriptions', () => {
  const routes: Route[] = [
    { path: '/' },
    { path: '/learn' },
    { path: '/learn', param: 'raise' },
    { path: '/learn', param: 'library' },
    { path: '/learn', param: 'hand' },
    { path: '/practice' },
    { path: '/practice', param: 'raise' },
    { path: '/practice', param: 'spot/cash-100bb-6max-UTG-open-2.5' },
    { path: '/explore' },
    { path: '/basics' },
    { path: '/spots' },
    { path: '/hands' },
    { path: '/hands', param: 'new' },
    { path: '/about' },
    { path: '/next' },
    { path: '/work' },
  ];

  it('gives every route a plain description under 155 chars without dashes or banned words', () => {
    for (const route of routes) {
      const desc = routeDescription(route);
      expect(desc.length, `${route.path}/${route.param ?? ''}`).toBeGreaterThan(50);
      expect(desc.length, `${route.path}/${route.param ?? ''}`).toBeLessThan(155);
      expect(desc).not.toMatch(/forever|no ads|no paywall|never charge|—|–| -- /i);
    }
  });
});
