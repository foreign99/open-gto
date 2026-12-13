import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const SITE_ORIGIN = 'https://gtolibre.app';

const EXCLUDED_FILES = new Set(['404.html']);

function xmlEscape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function listHtmlFiles(rootDir, currentDir = rootDir) {
  const results = [];
  for (const entry of readdirSync(currentDir)) {
    const fullPath = join(currentDir, entry);
    if (statSync(fullPath).isDirectory()) {
      results.push(...listHtmlFiles(rootDir, fullPath));
    } else if (entry.endsWith('.html')) {
      results.push(relative(rootDir, fullPath).split(sep).join('/'));
    }
  }
  return results;
}

function toPublicPath(relHtmlPath) {
  if (relHtmlPath === 'index.html') return '/';
  if (relHtmlPath.endsWith('/index.html')) {
    return `/${relHtmlPath.slice(0, -'index.html'.length)}`;
  }
  return `/${relHtmlPath}`;
}

export function collectHtmlUrls(distDir, origin = SITE_ORIGIN) {
  const base = origin.replace(/\/+$/, '');
  const paths = listHtmlFiles(distDir)
    .filter((file) => !EXCLUDED_FILES.has(file))
    .map(toPublicPath)
    .sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b)));
  return paths.map((pathname) => `${base}${pathname}`);
}

export function buildSitemapXml(urls) {
  for (const url of urls) {
    if (url.includes('#')) {
      throw new Error(`Sitemap URL must not contain a hash fragment: ${url}`);
    }
  }
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `  <url>\n    <loc>${xmlEscape(url)}</loc>\n  </url>`),
    '</urlset>',
    '',
  ];
  return lines.join('\n');
}

export function writeSitemap(distDir, origin = SITE_ORIGIN) {
  const urls = collectHtmlUrls(distDir, origin);
  writeFileSync(join(distDir, 'sitemap.xml'), buildSitemapXml(urls), 'utf8');
  return urls;
}
