import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  generateChartPages,
  openingChartPath,
  vsRaiseChartPath,
} from '../scripts/generate-chart-pages.mjs';
import { collectHtmlUrls, SITE_ORIGIN } from '../scripts/sitemap.mjs';
import sixMaxRaw from '../src/data/preflop/cash-6max-100bb.json';
import nineMaxRaw from '../src/data/preflop/cash-9max-100bb.json';
import vsRaiseRaw from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import vsRaiseStatusRaw from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { computeRangeSummary, openingPercentage } from '../src/lib/preflop';
import { createVsRaiseLibrary, heldVsRaiseChartIds } from '../src/lib/vs-raise';

const sixMax = sixMaxRaw as unknown as PreflopDataset;
const nineMax = nineMaxRaw as unknown as PreflopDataset;
const vsRaiseData = vsRaiseRaw as unknown as VsRaiseDataset;
const vsRaiseStatus = vsRaiseStatusRaw as unknown as VsRaiseStatusFile;
const vsRaiseLib = createVsRaiseLibrary(vsRaiseData, vsRaiseStatus);
const heldIds = heldVsRaiseChartIds(vsRaiseData, vsRaiseStatus);

let outDir = '';
let generatedPaths: string[] = [];

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'gto-chart-pages-'));
  generatedPaths = generateChartPages(outDir);
});

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

function readPage(pagePath: string): string {
  const rel = pagePath.replace(/^\/|\/$/g, '');
  return readFileSync(join(outDir, rel, 'index.html'), 'utf8');
}

describe('static crawlable chart pages', () => {
  it('generates all 53 ready chart pages plus 3 index pages and excludes held charts', () => {
    expect(generatedPaths).toHaveLength(56);
    expect(existsSync(join(outDir, 'charts', 'charts.css'))).toBe(true);
    expect(generatedPaths).toContain('/charts/');
    expect(generatedPaths).toContain('/charts/6max/');
    expect(generatedPaths).toContain('/charts/9max/');

    for (const p of generatedPaths) {
      expect(p).toMatch(/^\/charts\/([a-z0-9-]+\/)*$/);
      expect(p).toBe(p.toLowerCase());
    }

    const indexHtml = readPage('/charts/');
    for (const heldId of heldIds) {
      expect(indexHtml).not.toContain(heldId);
    }
    expect(generatedPaths.some((p) => p.includes('4bet'))).toBe(false);
    expect(generatedPaths.some((p) => p.includes('mtt'))).toBe(false);
  });

  it('matches the app openingPercentage and computeRangeSummary on every opening chart page', () => {
    for (const chart of [...sixMax.charts, ...nineMax.charts]) {
      const pagePath = openingChartPath(chart);
      const html = readPage(pagePath);
      const appOpenPct = openingPercentage(chart);
      const appSummary = computeRangeSummary(chart);

      const pagePlayed = Number(/data-played-pct="([^"]+)"/.exec(html)?.[1]);
      const pageRaise = Number(/data-raise-pct="([^"]+)"/.exec(html)?.[1]);
      const pageFold = Number(/data-fold-pct="([^"]+)"/.exec(html)?.[1]);

      expect(pagePlayed, chart.id).toBeCloseTo(appOpenPct, 1);
      expect(pageRaise, chart.id).toBeCloseTo(appOpenPct, 1);
      expect(pageFold, chart.id).toBeCloseTo(appSummary.foldPct, 1);
      expect(html, chart.id).toContain(`${appOpenPct.toFixed(1)}% raise`);
      if (chart.format === '6max' && chart.openSizeBb === 2.5) {
        expect(html, chart.id).toContain('in review');
      }
    }
  });

  it('matches the app totals on every ready facing-a-raise chart page and marks each In review', () => {
    for (const chart of vsRaiseLib.charts) {
      const pagePath = vsRaiseChartPath(chart);
      const html = readPage(pagePath);
      const call = chart.totals.call ?? 0;
      const raise = chart.totals.raise ?? 0;
      const allin = chart.totals.allin ?? 0;
      const fold = chart.totals.fold ?? 0;
      const expectedPlayed = call + raise + allin;

      const pagePlayed = Number(/data-played-pct="([^"]+)"/.exec(html)?.[1]);
      const pageAllin = Number(/data-allin-pct="([^"]+)"/.exec(html)?.[1]);
      const pageRaise = Number(/data-raise-pct="([^"]+)"/.exec(html)?.[1]);
      const pageCall = Number(/data-call-pct="([^"]+)"/.exec(html)?.[1]);
      const pageFold = Number(/data-fold-pct="([^"]+)"/.exec(html)?.[1]);

      expect(pagePlayed, chart.id).toBeCloseTo(expectedPlayed, 1);
      expect(pageAllin, chart.id).toBeCloseTo(allin, 1);
      expect(pageRaise, chart.id).toBeCloseTo(raise, 1);
      expect(pageCall, chart.id).toBeCloseTo(call, 1);
      expect(pageFold, chart.id).toBeCloseTo(fold, 1);
      expect(html, chart.id).toContain('In review');
      expect(html, chart.id).toContain(`href="/#/learn/raise/${chart.id}"`);
    }
  });

  it('gives every page a self-canonical, valid title/description, zero JS or inline styles, clean copy, and valid internal chart links', () => {
    const pathSet = new Set(generatedPaths);
    for (const p of generatedPaths) {
      const html = readPage(p);
      expect(html, p).toContain(`<link rel="canonical" href="${SITE_ORIGIN}${p}" />`);

      const title = /<title>([^<]+)<\/title>/.exec(html)?.[1] ?? '';
      expect(title.length, `${p} title: ${title}`).toBeGreaterThan(20);
      expect(title.length, `${p} title: ${title}`).toBeLessThan(60);

      const desc = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
      expect(desc.length, `${p} desc: ${desc}`).toBeGreaterThan(60);
      expect(desc.length, `${p} desc: ${desc}`).toBeLessThan(155);

      expect(html, p).not.toMatch(/<script|style=/i);
      expect(html, p).not.toMatch(/forever|no ads|no paywall|never charge|—|–| -- /i);

      for (const match of html.matchAll(/href="(\/charts\/[^"]*)"/g)) {
        const target = match[1];
        if (target.endsWith('.css')) continue;
        expect(pathSet.has(target), `broken link ${target} on ${p}`).toBe(true);
      }
    }

    const sitemapUrls = collectHtmlUrls(outDir, SITE_ORIGIN);
    expect(sitemapUrls).toHaveLength(56);
    expect(sitemapUrls).toContain(`${SITE_ORIGIN}/charts/6max/utg-open-2-5bb/`);
  });
});
