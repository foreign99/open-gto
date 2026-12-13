import { describe, expect, it } from 'vitest';
import { isLessonId } from '../src/lib/basics';
import { ALL_ROUTES, isModeRoute, resolveHash, routeHref } from '../src/shell/routes';

describe('resolveHash', () => {
  it('shows each known route as it is', () => {
    for (const path of ['/learn', '/practice', '/explore', '/about', '/next', '/work'] as const) {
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
    expect(resolveHash('', '/practice')).toEqual({ path: '/practice', redirectTo: '/practice' });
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

describe('the old Practise addresses', () => {
  it('shows #/practise as Practice and replaces the address', () => {
    expect(resolveHash('#/practise', null)).toEqual({ path: '/practice', redirectTo: '/practice' });
    expect(resolveHash('#/practise/', '/learn')).toEqual({ path: '/practice', redirectTo: '/practice' });
  });

  it('keeps the facing-a-raise parameter and its chart id', () => {
    expect(resolveHash('#/practise/raise', null)).toEqual({
      path: '/practice',
      param: 'raise',
      redirectTo: '/practice',
      redirectParam: 'raise',
    });
    expect(resolveHash('#/practise/raise/hj-vs-utg', null)).toEqual({
      path: '/practice',
      param: 'raise/hj-vs-utg',
      redirectTo: '/practice',
      redirectParam: 'raise/hj-vs-utg',
    });
  });

  it('keeps the chart id of a one-spot drill', () => {
    expect(resolveHash('#/practise/spot/utg-open', null)).toEqual({
      path: '/practice',
      param: 'spot/utg-open',
      redirectTo: '/practice',
      redirectParam: 'spot/utg-open',
    });
  });

  it('sends a bad chart id to Practice, as the new address does', () => {
    expect(resolveHash('#/practise/spot/a b', null)).toEqual({ path: '/practice', redirectTo: '/practice' });
  });

  it('leaves the new address alone and does not treat other words as the old one', () => {
    expect(resolveHash('#/practice/spot/utg-open', null)).toEqual({ path: '/practice', param: 'spot/utg-open' });
    expect(resolveHash('#/practiser', null)).toEqual({ path: '/', redirectTo: '/' });
  });

  it('links to the new spelling', () => {
    expect(routeHref('/practice')).toBe('#/practice');
    expect(isModeRoute('/practice')).toBe(true);
  });
});

const known = (id: string) => id === 'seats' || id === 'chart-2';

describe('the basics routes', () => {
  it('shows the lesson list for #/basics, whatever mode is stored', () => {
    expect(resolveHash('#/basics', null, known)).toEqual({ path: '/basics' });
    expect(resolveHash('#/basics', '/explore', known)).toEqual({ path: '/basics' });
  });

  it('shows a lesson for #/basics/<id> when the lesson exists', () => {
    expect(resolveHash('#/basics/seats', null, known)).toEqual({ path: '/basics', param: 'seats' });
    expect(resolveHash('#/basics/chart-2', '/learn', known)).toEqual({ path: '/basics', param: 'chart-2' });
  });

  it('tidies a trailing slash and keeps the lesson', () => {
    expect(resolveHash('#/basics/', null, known)).toEqual({ path: '/basics', redirectTo: '/basics' });
    expect(resolveHash('#/basics/seats/', null, known)).toEqual({
      path: '/basics',
      param: 'seats',
      redirectTo: '/basics',
      redirectParam: 'seats',
    });
  });

  it('sends an unknown lesson to the list with a replace', () => {
    expect(resolveHash('#/basics/nope', null, known)).toEqual({ path: '/basics', redirectTo: '/basics' });
    expect(resolveHash('#/basics/nope', '/learn', known)).toEqual({ path: '/basics', redirectTo: '/basics' });
  });

  it('sends anything that is not a plain lesson id to the list, without asking the lesson check', () => {
    const asked: string[] = [];
    const spy = (id: string) => {
      asked.push(id);
      return true;
    };
    for (const tail of ['Seats', 'se ats', 'seats/extra', 'seats?x=1', '%73eats', '..', '.', '-seats', 'seats-', 'a--b', '/seats', '__proto__', 'a'.repeat(41), 'a'.repeat(400), '\u0000']) {
      const resolved = resolveHash(`#/basics/${tail}`, null, spy);
      expect(resolved, tail.slice(0, 20)).toEqual({ path: '/basics', redirectTo: '/basics' });
    }
    expect(asked).toEqual([]);
  });

  it('leaves the old fallbacks alone for addresses near the new ones', () => {
    expect(resolveHash('#/basic', null, known)).toEqual({ path: '/', redirectTo: '/' });
    expect(resolveHash('#/basicsx', '/learn', known)).toEqual({ path: '/learn', redirectTo: '/learn' });
    expect(resolveHash('#/Basics', null, known)).toEqual({ path: '/', redirectTo: '/' });
    expect(resolveHash('#/learn/seats', null, known)).toEqual({ path: '/', redirectTo: '/' });
    expect(resolveHash('#/about/x', '/explore', known)).toEqual({ path: '/explore', redirectTo: '/explore' });
  });

  it('checks lessons against the real ladder by default', () => {
    expect(isLessonId('seats')).toBe(true);
    expect(isLessonId('made-hands')).toBe(false);
    expect(isLessonId('__proto__')).toBe(false);
    expect(isLessonId('constructor')).toBe(false);
    expect(resolveHash('#/basics/seats', null)).toEqual({ path: '/basics', param: 'seats' });
    expect(resolveHash('#/basics/made-hands', null)).toEqual({ path: '/basics', redirectTo: '/basics' });
  });

  it('is one of the known routes and is not a mode', () => {
    expect(ALL_ROUTES).toContain('/basics');
    expect(isModeRoute('/basics')).toBe(false);
  });
});

describe('route helpers', () => {
  it('builds hrefs', () => {
    expect(routeHref('/learn')).toBe('#/learn');
    expect(routeHref('/')).toBe('#/');
    expect(routeHref('/basics')).toBe('#/basics');
    expect(routeHref('/basics', 'seats')).toBe('#/basics/seats');
  });

  it('knows which routes are modes', () => {
    expect(isModeRoute('/learn')).toBe(true);
    expect(isModeRoute('/about')).toBe(false);
    expect(isModeRoute('/')).toBe(false);
  });
});

describe('very long addresses', () => {
  it('fall back at once instead of trimming slashes for a long time', () => {
    const hash = `#/${'/'.repeat(100_000)}x`;
    const start = performance.now();
    expect(resolveHash(hash, null)).toEqual({ path: '/', redirectTo: '/' });
    expect(resolveHash(hash, '/learn')).toEqual({ path: '/learn', redirectTo: '/learn' });
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe('hands routes', () => {
  it('shows the list, the entry screen and a replay', () => {
    expect(resolveHash('#/hands', null)).toEqual({ path: '/hands' });
    expect(resolveHash('#/hands/new', '/learn')).toEqual({ path: '/hands', param: 'new' });
    expect(resolveHash('#/hands/h0a1b2c3', null)).toEqual({ path: '/hands', param: 'h0a1b2c3' });
  });

  it('cleans a trailing slash with a replace', () => {
    expect(resolveHash('#/hands/', null)).toEqual({ path: '/hands', redirectTo: '/hands' });
    expect(resolveHash('#/hands/abc/', null)).toEqual({ path: '/hands', param: 'abc', redirectTo: '/hands', redirectParam: 'abc' });
  });

  it('sends an id that is not safe to the list', () => {
    for (const bad of ['#/hands/a%20b', '#/hands/../x', '#/hands/a/b', `#/hands/${'x'.repeat(65)}`, '#/hands/<b>']) {
      expect(resolveHash(bad, null)).toEqual({ path: '/hands', redirectTo: '/hands' });
    }
  });

  it('is not a mode, and builds hrefs', () => {
    expect(isModeRoute('/hands')).toBe(false);
    expect(ALL_ROUTES).toContain('/hands');
    expect(routeHref('/hands', 'new')).toBe('#/hands/new');
  });
});

describe('the play a hand route', () => {
  it('opens at #/learn/hand', () => {
    expect(resolveHash('#/learn/hand', null)).toEqual({ path: '/learn', param: 'hand' });
    expect(resolveHash('#/learn/hand/', null)).toEqual({ path: '/learn', param: 'hand', redirectTo: '/learn', redirectParam: 'hand' });
  });
});

describe('the preflop library route', () => {
  it('opens at #/learn/library with or without a line in the query', () => {
    expect(resolveHash('#/learn/library', null)).toEqual({ path: '/learn', param: 'library' });
    expect(resolveHash('#/learn/library?t=6&s=2.5&a=f,f,r', null)).toEqual({ path: '/learn', param: 'library' });
    expect(resolveHash('#/learn/library/', null)).toEqual({ path: '/learn', param: 'library', redirectTo: '/learn', redirectParam: 'library' });
  });
});
