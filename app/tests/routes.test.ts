import { describe, expect, it } from 'vitest';
import { isModeRoute, resolveHash, routeHref } from '../src/shell/routes';

describe('resolveHash', () => {
  it('shows each known route as it is', () => {
    for (const path of ['/learn', '/practise', '/explore', '/about'] as const) {
      expect(resolveHash(`#${path}`, null)).toEqual({ path });
      expect(resolveHash(`#${path}`, '/explore')).toEqual({ path });
    }
  });

  it('shows the landing page for an explicit #/ even when a mode is stored', () => {
    expect(resolveHash('#/', '/learn')).toEqual({ path: '/' });
    expect(resolveHash('#/', null)).toEqual({ path: '/' });
  });

  it('opens the landing page on a first visit with an empty hash', () => {
    expect(resolveHash('', null)).toEqual({ path: '/', redirectTo: '/' });
    expect(resolveHash('#', null)).toEqual({ path: '/', redirectTo: '/' });
  });

  it('opens the stored mode on a later visit with an empty hash', () => {
    expect(resolveHash('', '/practise')).toEqual({ path: '/practise', redirectTo: '/practise' });
    expect(resolveHash('#', '/learn')).toEqual({ path: '/learn', redirectTo: '/learn' });
  });

  it('falls back for unknown hashes', () => {
    expect(resolveHash('#/nope', null)).toEqual({ path: '/', redirectTo: '/' });
    expect(resolveHash('#/nope', '/explore')).toEqual({ path: '/explore', redirectTo: '/explore' });
    expect(resolveHash('#main-content', null).path).toBe('/');
  });

  it('tidies a trailing slash', () => {
    expect(resolveHash('#/learn/', null)).toEqual({ path: '/learn', redirectTo: '/learn' });
  });
});

describe('route helpers', () => {
  it('builds hrefs', () => {
    expect(routeHref('/learn')).toBe('#/learn');
    expect(routeHref('/')).toBe('#/');
  });

  it('knows which routes are modes', () => {
    expect(isModeRoute('/learn')).toBe(true);
    expect(isModeRoute('/about')).toBe(false);
    expect(isModeRoute('/')).toBe(false);
  });
});
