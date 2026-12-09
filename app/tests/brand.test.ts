import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ISSUES_URL, PRODUCT_NAME, SOURCE_URL, STORAGE_PREFIX } from '../src/lib/brand';
import { BASICS_STORAGE_KEY, RETURN_STORAGE_KEY } from '../src/lib/basics-progress';
import { DRILL_PAUSE_KEY } from '../src/lib/drill-pause';
import { LEARN_PREFS_KEY } from '../src/lib/learn-prefs';
import { PROGRESS_STORAGE_KEY, SETUP_STORAGE_KEY } from '../src/lib/progress';
import { KEYS } from '../src/lib/storage';

describe('brand constants', () => {
  it('derives the issues link from the source link', () => {
    expect(ISSUES_URL).toBe(`${SOURCE_URL}/issues`);
  });

  it('is named in index.html, which cannot import it', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
    const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(title).toContain(PRODUCT_NAME);
    expect(description).toContain(PRODUCT_NAME);
  });
});

describe('browser storage keys', () => {
  it('are built from the prefix and the full list is pinned', () => {
    expect(STORAGE_PREFIX).toBe('opengto');
    const all = [
      ...Object.values(KEYS),
      LEARN_PREFS_KEY,
      PROGRESS_STORAGE_KEY,
      SETUP_STORAGE_KEY,
      BASICS_STORAGE_KEY,
      RETURN_STORAGE_KEY,
      DRILL_PAUSE_KEY,
    ];
    expect(all.sort()).toEqual([
      'opengto.basics.v1',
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
    ]);
  });
});
