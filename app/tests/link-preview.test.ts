import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseHeaders } from '../scripts/site-headers.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const meta = (attr: string, name: string) =>
  new RegExp(`<meta[ ]+${attr}="${name}"[ ]+content="([^"]*)"`).exec(html)?.[1];

describe('link preview tags', () => {
  it('has a description of about 150 characters that says free to use', () => {
    const text = meta('name', 'description') ?? '';
    expect(text.length).toBeGreaterThan(120);
    expect(text.length).toBeLessThan(165);
    expect(text).toContain('Free to use');
    expect(text).not.toMatch(/forever|no ads|never charge|paywall/i);
  });

  it('repeats the same title and description for Open Graph and Twitter', () => {
    expect(meta('property', 'og:title')).toBe('%TITLE_NAME%: free poker opening charts and drills');
    expect(meta('name', 'twitter:title')).toBe(meta('property', 'og:title'));
    expect(meta('property', 'og:description')).toBe(meta('name', 'description'));
    expect(meta('name', 'twitter:description')).toBe(meta('name', 'description'));
  });

  it('has the canonical address, the page type and the card type', () => {
    expect(html).toContain('<link rel="canonical" href="https://gtolibre.app/" />');
    expect(meta('property', 'og:type')).toBe('website');
    expect(meta('property', 'og:url')).toBe('https://gtolibre.app/');
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
  });

  it('points at an absolute image that exists, is a 1200 by 630 PNG and is under 300 KB', () => {
    const url = meta('property', 'og:image') ?? '';
    expect(url).toBe('https://gtolibre.app/og-image.png');
    const file = new URL('../public/og-image.png', import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(300 * 1024);
    const png = readFileSync(file);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });
});

describe('robots.txt and headers', () => {
  it('allows everything and points at sitemap.xml', () => {
    const text = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
    expect(text).toContain('User-agent: *');
    expect(text).toContain('Allow: /');
    expect(text).toContain('Sitemap: https://gtolibre.app/sitemap.xml');
    expect(text).not.toMatch(/disallow:\s*\S/i);
  });

  it('lets other sites load the preview image and nothing else', () => {
    const rules = parseHeaders(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'));
    const image = rules.filter((rule) => rule.headers['Cross-Origin-Resource-Policy'] === 'cross-origin');
    expect(image.map((rule) => rule.pattern)).toEqual(['/og-image.png']);
    expect(image[0].detach).toContain('Cross-Origin-Resource-Policy');
    const all = rules.find((rule) => rule.pattern === '/*');
    expect(all?.headers['Cross-Origin-Resource-Policy']).toBe('same-origin');
  });
});
