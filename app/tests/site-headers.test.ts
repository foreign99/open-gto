import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHeaders, previewHeaders } from '../scripts/site-headers.mjs';

const FILE = resolve(__dirname, '../public/_headers');
const rules = parseHeaders(readFileSync(FILE, 'utf8'));
const all = rules.find((rule) => rule.pattern === '/*');

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .filter((words) => words[0])
      .map(([name, ...values]) => [name, values]),
  );
}

describe('public/_headers', () => {
  it('reads rules, comments and detached headers', () => {
    const parsed = parseHeaders('# note\n/a\n  X-One: 1\n  ! X-Two\n\n/b/*\n  X-Three: a: b\n');
    expect(parsed).toEqual([
      { pattern: '/a', headers: { 'X-One': '1' }, detach: ['X-Two'] },
      { pattern: '/b/*', headers: { 'X-Three': 'a: b' }, detach: [] },
    ]);
    expect(() => parseHeaders('  X-One: 1\n')).toThrow();
  });

  it('sets a CSP on every path that allows no inline or remote script', () => {
    const csp = directives(all?.headers['Content-Security-Policy'] ?? '');
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    for (const name of ['object-src', 'base-uri', 'form-action', 'frame-ancestors']) expect(csp.get(name), name).toEqual(["'none'"]);
    expect(csp.get('connect-src')).toEqual(["'self'"]);
  });

  it('keeps cross-origin isolation, which the threaded solver needs', () => {
    expect(all?.headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(all?.headers['Cross-Origin-Embedder-Policy']).toBe('require-corp');
  });

  it('gives the local preview the live headers, without HSTS', () => {
    const preview = previewHeaders(FILE);
    expect(preview['Content-Security-Policy']).toBe(all?.headers['Content-Security-Policy']);
    expect(Object.keys(preview).map((name) => name.toLowerCase())).not.toContain('strict-transport-security');
  });

  it('never caches index.html or current.json for long', () => {
    const current = rules.find((rule) => rule.pattern === '/library/current.json');
    expect(current?.detach).toContain('Cache-Control');
    expect(current?.headers['Cache-Control']).toMatch(/max-age=300\b/);
    expect(rules.some((rule) => ['/', '/index.html', '/*'].includes(rule.pattern) && 'Cache-Control' in rule.headers)).toBe(false);
  });
});
