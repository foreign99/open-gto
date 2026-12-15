import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateChartPages } from '../scripts/generate-chart-pages.mjs';
import { generateLearningPages } from '../scripts/generate-learning-pages.mjs';
import { collectHtmlUrls, SITE_ORIGIN } from '../scripts/sitemap.mjs';

let outDir = '';
let chartPaths: string[] = [];
let learningPaths: string[] = [];

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'gto-learning-pages-'));
  chartPaths = generateChartPages(outDir);
  learningPaths = generateLearningPages(outDir);
});

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

function readPage(pagePath: string): string {
  const rel = pagePath.replace(/^\/|\/$/g, '');
  return readFileSync(join(outDir, rel, 'index.html'), 'utf8');
}

describe('static learning pages (/learn-poker/)', () => {
  it('generates index, seats, chart, how-the-charts-were-made, and glossary pages', () => {
    expect(learningPaths).toEqual([
      '/learn-poker/',
      '/learn-poker/seats/',
      '/learn-poker/chart/',
      '/learn-poker/how-the-charts-were-made/',
      '/learn-poker/glossary/',
    ]);

    const sitemapUrls = collectHtmlUrls(outDir, SITE_ORIGIN);
    expect(sitemapUrls).toHaveLength(chartPaths.length + learningPaths.length);
    for (const p of learningPaths) {
      expect(sitemapUrls).toContain(`${SITE_ORIGIN}${p}`);
    }
  });

  it('builds lessons and methodology pages from existing repo content files', () => {
    const seatsHtml = readPage('/learn-poker/seats/');
    expect(seatsHtml).toContain('Seats and who acts when');
    expect(seatsHtml).toContain('Before the flop, the first player to act is the one to the left of the big blind: under the gun.');
    expect(seatsHtml).toContain('href="/#/basics/seats"');

    const chartHtml = readPage('/learn-poker/chart/');
    expect(chartHtml).toContain('How to read a chart');
    expect(chartHtml).toContain('Pairs sit on the diagonal');
    expect(chartHtml).toContain('href="/#/basics/chart"');

    const howMadeHtml = readPage('/learn-poker/how-the-charts-were-made/');
    expect(howMadeHtml).toContain('3,518 accepted flop solves');
    expect(howMadeHtml).toContain('39 weighted flops (in review)');
    expect(howMadeHtml).toContain('277,759 decision points');
    expect(howMadeHtml).not.toContain('href="../LICENSE"');

    const glossaryHtml = readPage('/learn-poker/glossary/');
    for (const term of ['Big blind (bb)', 'Under the gun (UTG)', 'Open (opening raise)', 'Three-bet', 'Range', 'Mixed strategy']) {
      expect(glossaryHtml).toContain(term);
    }
  });

  it('includes valid FAQPage JSON-LD only where matching Q&A text is rendered on the page', () => {
    for (const p of ['/learn-poker/seats/', '/learn-poker/chart/']) {
      const html = readPage(p);
      const match = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
      expect(match, p).not.toBeNull();
      const ld = JSON.parse(match![1]) as {
        '@type': string;
        mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
      };
      expect(ld['@type']).toBe('FAQPage');
      expect(ld.mainEntity.length).toBeGreaterThanOrEqual(3);
      for (const item of ld.mainEntity) {
        expect(html, `${p} visible Q`).toContain(`<dt>${item.name}</dt>`);
        expect(html, `${p} visible A`).toContain(`<dd>${item.acceptedAnswer.text}</dd>`);
      }
    }

    for (const p of ['/learn-poker/', '/learn-poker/how-the-charts-were-made/', '/learn-poker/glossary/']) {
      expect(readPage(p), p).not.toContain('FAQPage');
    }
  });

  it('keeps clean metadata, zero executable scripts or inline styles, and valid cross-links with /charts/', () => {
    const allPaths = new Set([...chartPaths, ...learningPaths]);
    for (const p of allPaths) {
      const html = readPage(p);
      expect(html, p).toContain(`<link rel="canonical" href="${SITE_ORIGIN}${p}" />`);

      const title = /<title>([^<]+)<\/title>/.exec(html)?.[1] ?? '';
      expect(title.length, `${p} title: ${title}`).toBeGreaterThan(20);
      expect(title.length, `${p} title: ${title}`).toBeLessThan(60);

      const desc = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
      expect(desc.length, `${p} desc: ${desc}`).toBeGreaterThan(60);
      expect(desc.length, `${p} desc: ${desc}`).toBeLessThan(155);

      // Only application/ld+json script blocks are allowed (never executable JS).
      const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
      for (const s of scripts) {
        expect(s[1], p).toContain('type="application/ld+json"');
      }
      expect(html, p).not.toMatch(/\bstyle=/i);
      expect(html, p).not.toMatch(/forever|no ads|no paywall|never charge|—|–| -- /i);

      for (const match of html.matchAll(/href="(\/(?:charts|learn-poker)\/[^"]*)"/g)) {
        const target = match[1];
        if (target.endsWith('.css')) continue;
        expect(allPaths.has(target), `broken internal link ${target} on ${p}`).toBe(true);
      }
    }
  });
});
