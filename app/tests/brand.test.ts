import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ISSUES_URL, PRODUCT_NAME, SOURCE_URL, STORAGE_PREFIX, TITLE_NAME } from '../src/lib/brand';
import { BASICS_STORAGE_KEY, RETURN_STORAGE_KEY } from '../src/lib/basics-progress';
import { DRILL_PAUSE_KEY } from '../src/lib/drill-pause';
import { LEARN_PREFS_KEY } from '../src/lib/learn-prefs';
import { PROGRESS_STORAGE_KEY, SETUP_STORAGE_KEY } from '../src/lib/progress';
import { CHART_STYLE_KEY } from '../src/lib/chart-style';
import { SPOT_LEARNED_KEY } from '../src/lib/drill-spot-store';
import { KEYS } from '../src/lib/storage';

describe('brand constants', () => {
  it('derives the issues link from the source link', () => {
    expect(ISSUES_URL).toBe(`${SOURCE_URL}/issues`);
  });

  it('is named in index.html, which cannot import it', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    const rawTitle = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
    const title = rawTitle.replace('%TITLE_NAME%', TITLE_NAME);
    const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(title).toContain(PRODUCT_NAME);
    expect(description).toContain(PRODUCT_NAME);
  });
});

describe('logo files', () => {
  const publicDir = resolve(__dirname, '../public');
  const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');

  it('are linked from index.html and exist in public', () => {
    for (const href of ['/favicon.ico', '/favicon.svg', '/png/apple-touch-icon.png', '/site.webmanifest']) {
      expect(html, href).toContain(`href="${href}"`);
      expect(existsSync(resolve(publicDir, href.slice(1))), href).toBe(true);
    }
  });

  it('are the champagne diamond: no spark, tile #D6BC8B', () => {
    for (const file of ['favicon.svg', 'svg/gto-libre-mark.svg', 'svg/gto-libre-logo-on-dark.svg']) {
      const svg = readFileSync(resolve(publicDir, file), 'utf8');
      expect(svg, file).toContain('fill="#D6BC8B"');
      expect(svg, file).toContain('M0-6.6C1.4-4.2 3.2-1.9 5 0');
    }
  });

  it('are all in the manifest, which points at files that exist', () => {
    const manifest = JSON.parse(readFileSync(resolve(publicDir, 'site.webmanifest'), 'utf8')) as {
      name: string;
      icons: { src: string }[];
    };
    expect(manifest.name).toBe(PRODUCT_NAME);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of manifest.icons) expect(existsSync(resolve(publicDir, icon.src)), icon.src).toBe(true);
  });
});

describe('browser storage keys', () => {
  it('are built from the prefix and the full list is pinned', () => {
    expect(STORAGE_PREFIX).toBe('opengto');
    const all = [
      ...Object.values(KEYS),
      LEARN_PREFS_KEY,
      CHART_STYLE_KEY,
      SPOT_LEARNED_KEY,
      PROGRESS_STORAGE_KEY,
      SETUP_STORAGE_KEY,
      BASICS_STORAGE_KEY,
      RETURN_STORAGE_KEY,
      DRILL_PAUSE_KEY,
    ];
    expect(all.sort()).toEqual([
      'opengto.basics.v1',
      'opengto.chartStyle.v1',
      'opengto.drillPause.v1',
      'opengto.drillSetup.v1',
      'opengto.format.v1',
      'opengto.gameType.v1',
      'opengto.hasSelectedFormat.v1',
      'opengto.lastMode.v1',
      'opengto.learn.v1',
      'opengto.mttStackBb.v1',
      'opengto.progress.v1',
      'opengto.return.v1',
      'opengto.simplifiedView.v1',
      'opengto.spotLearned.v1',
    ]);
  });
});
