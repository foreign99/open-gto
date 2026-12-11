import type { Lesson } from '@schema/lesson.types';
import { describe, expect, it } from 'vitest';
import { buildRungs, countDone, lessonAfter, nextRung, PLANNED_RUNGS, type Rung } from '../src/lib/ladder';

function lesson(id: string, needs: string[] = []): Lesson {
  const planned = PLANNED_RUNGS.find((rung) => rung.id === id);
  return {
    id,
    title: planned?.title ?? id,
    idea: planned?.idea ?? 'idea',
    minutes: planned?.minutes ?? 3,
    truth: planned?.truth ?? 'rules',
    needs,
    steps: [],
    questions: { ask: 1, pool: [] },
  };
}

function build(ladder: string[], passed: string[] = [], needs: Record<string, string[]> = {}): Rung[] {
  return buildRungs({
    ladder,
    lessonOf: (id) => (ladder.includes(id) ? lesson(id, needs[id]) : undefined),
    isPassed: (id) => passed.includes(id),
  });
}

const states = (rungs: Rung[]) => rungs.map((rung) => rung.state);

describe('the ladder with no lessons', () => {
  it('shows ten rungs, all coming later, and no next', () => {
    const rungs = build([]);
    expect(rungs).toHaveLength(10);
    expect(new Set(states(rungs))).toEqual(new Set(['later']));
    expect(nextRung(rungs)).toBeUndefined();
    expect(countDone(rungs)).toBe(0);
  });

  it('numbers the rungs from 1 in ladder order', () => {
    expect(build([]).map((rung) => rung.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(build([])[0].id).toBe('seats');
    expect(build([])[9].id).toBe('cbet');
  });
});

describe('the ladder in its release 1 state', () => {
  const ladder = ['seats', 'chart'];

  it('starts with lesson 1 next, lesson 2 locked and the rest later', () => {
    const rungs = build(ladder);
    expect(states(rungs)).toEqual(['next', 'locked', ...Array(8).fill('later')]);
    expect(rungs[1].after).toBe(1);
  });

  it('unlocks lesson 2 when lesson 1 is passed', () => {
    const rungs = build(ladder, ['seats']);
    expect(states(rungs).slice(0, 2)).toEqual(['done', 'next']);
    expect(rungs[1].after).toBeUndefined();
    expect(countDone(rungs)).toBe(1);
  });

  it('has no next once both are passed, and counts two of ten', () => {
    const rungs = build(ladder, ['seats', 'chart']);
    expect(states(rungs).slice(0, 2)).toEqual(['done', 'done']);
    expect(nextRung(rungs)).toBeUndefined();
    expect(countDone(rungs)).toBe(2);
  });

  it('keeps lesson 2 done when it was passed from a screen before lesson 1', () => {
    const rungs = build(ladder, ['chart']);
    expect(states(rungs).slice(0, 2)).toEqual(['next', 'done']);
  });

  it('never counts a pass for a lesson that is not in the ladder', () => {
    expect(countDone(build(['seats'], ['seats', 'chart', 'ghost']))).toBe(1);
  });
});

describe('locking', () => {
  const all = PLANNED_RUNGS.map((rung) => rung.id);

  it('opens a lesson when the lesson before it is passed', () => {
    const rungs = build(all, ['seats', 'chart', 'made-hands']);
    expect(rungs[3].state).toBe('next');
    expect(rungs[4]).toMatchObject({ state: 'locked', after: 4 });
    expect(rungs[9]).toMatchObject({ state: 'locked', after: 9 });
  });

  it('marks a second ready lesson as open, not next, when an earlier one was skipped', () => {
    const rungs = build(all, ['chart']);
    expect(states(rungs).slice(0, 3)).toEqual(['next', 'done', 'open']);
  });

  it('waits for a needed lesson as well as the one before', () => {
    const rungs = build(['seats', 'chart', 'made-hands'], ['chart'], { 'made-hands': ['seats'] });
    expect(rungs[2]).toMatchObject({ state: 'locked', after: 1 });
  });

  it('skips a lesson that is not written when finding the one before', () => {
    const rungs = build(['seats', 'made-hands'], ['seats']);
    expect(rungs[2].state).toBe('next');
  });

  it('has at most one next', () => {
    for (const passed of [[], ['seats'], ['chart'], ['equity'], all]) {
      expect(build(all, passed).filter((rung) => rung.state === 'next').length).toBeLessThanOrEqual(1);
    }
  });
});

describe('rung text', () => {
  it('comes from the lesson file when there is one, and from the plan otherwise', () => {
    const rungs = buildRungs({
      ladder: ['seats'],
      lessonOf: () => ({ ...lesson('seats'), title: 'From the file', minutes: 9 }),
      isPassed: () => false,
    });
    expect(rungs[0]).toMatchObject({ title: 'From the file', minutes: 9 });
    expect(rungs[1].title).toBe('How to read a chart');
  });

  it('lists a lesson that is not in the plan after the ten', () => {
    const rungs = build(['seats', 'extra']);
    expect(rungs).toHaveLength(11);
    expect(rungs[10]).toMatchObject({ id: 'extra', number: 11 });
  });

  it('plans the ten rungs of the plan, with the right chips', () => {
    expect(PLANNED_RUNGS.map((rung) => rung.truth)).toEqual([
      'rules', 'rules', 'rules', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'solver',
    ]);
    expect(new Set(PLANNED_RUNGS.map((rung) => rung.id)).size).toBe(10);
  });

  it('uses no dashes the copy rules forbid', () => {
    expect(JSON.stringify(PLANNED_RUNGS)).not.toMatch(/—|–|\s-\s|--/);
  });
});

describe('the lesson offered after one is done', () => {
  it('is the next lesson that is ready', () => {
    const rungs = build(['seats', 'chart'], ['seats']);
    expect(lessonAfter(rungs, 'seats')?.id).toBe('chart');
  });

  it('is nothing when the next rung is not written yet', () => {
    expect(lessonAfter(build(['seats', 'chart'], ['seats', 'chart']), 'chart')).toBeUndefined();
  });

  it('is nothing for a lesson that is not on the ladder', () => {
    expect(lessonAfter(build(['seats', 'chart']), 'ghost')).toBeUndefined();
  });
});
