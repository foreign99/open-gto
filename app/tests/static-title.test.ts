import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TITLE_NAME } from '../src/lib/brand';

describe('static page title', () => {
  it('takes its product name from brand.ts through a placeholder', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('<title>%TITLE_NAME%:');
    expect(TITLE_NAME.startsWith('GTO Libre')).toBe(true);
  });
});
