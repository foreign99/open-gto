import { describe, expect, it } from 'vitest';
import shippedIndex from '../src/content/basics/index.json';
import { DRILL_DEPENDS, entryTarget, SCREEN_DEPENDS, type EntryScreen } from '../src/lib/basics-entry';
import { emptyBasicsProgress, type BasicsProgress } from '../src/lib/basics-progress';
import { basicsActions } from '../src/shell/CommandPalette';

const AT = '2026-12-09T10:00:00.000Z';

function passed(...ids: string[]): BasicsProgress {
  return { ...emptyBasicsProgress(), passed: Object.fromEntries(ids.map((id) => [id, AT])) };
}

describe('entryTarget', () => {
  it('shows nothing while there are no lessons', () => {
    for (const screen of Object.keys(SCREEN_DEPENDS) as EntryScreen[]) {
      expect(entryTarget(screen, [], emptyBasicsProgress())).toBeNull();
    }
  });

  it('opens the first listed lesson that is not passed', () => {
    const ladder = ['seats', 'chart'];
    expect(entryTarget('learn', ladder, emptyBasicsProgress())).toEqual({ href: '#/basics/seats', lessonId: 'seats' });
    expect(entryTarget('learn', ladder, passed('seats'))).toEqual({ href: '#/basics/chart', lessonId: 'chart' });
  });

  it('opens the basics home once every listed lesson is passed', () => {
    expect(entryTarget('learn', ['seats', 'chart'], passed('seats', 'chart'))).toEqual({ href: '#/basics' });
  });

  it('works with one ready lesson', () => {
    expect(entryTarget('practise-setup', ['seats'], emptyBasicsProgress())).toEqual({ href: '#/basics/seats', lessonId: 'seats' });
    expect(entryTarget('practise-setup', ['seats'], passed('seats'))).toEqual({ href: '#/basics' });
  });

  it('skips a listed lesson that does not exist', () => {
    expect(entryTarget('hand-detail', ['seats'], emptyBasicsProgress())).toEqual({ href: '#/basics' });
  });

  it('opens the home from the landing page and the quick guide', () => {
    expect(entryTarget('landing', ['seats', 'chart'], emptyBasicsProgress())).toEqual({ href: '#/basics' });
    expect(entryTarget('quick-guide', ['seats', 'chart'], emptyBasicsProgress())).toEqual({ href: '#/basics' });
  });
});

describe('the Basics group in the search palette', () => {
  const titles: Record<string, string> = { seats: 'Seats title', chart: 'Chart title' };
  const go = () => {};

  it('is empty with no lessons', () => {
    expect(basicsActions([], (id) => titles[id], go)).toEqual([]);
  });

  it('has the home entry and one entry per lesson, titled from the lesson', () => {
    const actions = basicsActions(['seats', 'chart'], (id) => titles[id], go);
    expect(actions.map((a) => [a.group, a.label, a.hint])).toEqual([
      ['Basics', 'Start from the basics', 'Lessons'],
      ['Basics', 'Seats title', 'Lesson'],
      ['Basics', 'Chart title', 'Lesson'],
    ]);
  });

  it('works with one lesson and skips one that has no text', () => {
    expect(basicsActions(['seats'], (id) => titles[id], go)).toHaveLength(2);
    expect(basicsActions(['seats', 'ghost'], (id) => titles[id], go)).toHaveLength(2);
  });

  it('opens the home and each lesson by its own address', () => {
    const opened: Array<[string, string | undefined]> = [];
    const actions = basicsActions(['seats'], (id) => titles[id], (path, param) => opened.push([path, param]));
    actions.forEach((action) => action.run());
    expect(opened).toEqual([['/basics', undefined], ['/basics', 'seats']]);
  });
});

describe('SCREEN_DEPENDS', () => {
  it('takes each screen list from content/basics/index.json, so there is one list to edit', () => {
    const screens: Record<string, readonly string[]> = shippedIndex.screens;
    for (const [screen, lessons] of Object.entries(screens)) expect(SCREEN_DEPENDS[screen as EntryScreen], screen).toBe(lessons);
    expect(DRILL_DEPENDS).toBe(screens['practise-result']);
  });

  it('lists nothing for the landing page and the quick guide: they open the basics home', () => {
    expect(SCREEN_DEPENDS.landing).toEqual([]);
    expect(SCREEN_DEPENDS['quick-guide']).toEqual([]);
  });
});
