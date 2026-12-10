import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const text = readFileSync(resolve(__dirname, '../public/.well-known/security.txt'), 'utf8');
const field = (name: string): string | undefined => new RegExp(`^${name}: (.+)$`, 'm').exec(text)?.[1].trim();

describe('security.txt', () => {
  it('points to the private advisory form', () => {
    expect(field('Contact')).toBe('https://github.com/foreign99/open-gto/security/advisories/new');
  });

  it('has not expired (renew the date when this fails)', () => {
    const expires = Date.parse(field('Expires') ?? '');
    expect(Number.isFinite(expires)).toBe(true);
    expect(expires).toBeGreaterThan(Date.now());
  });
});
