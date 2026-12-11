import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Lesson } from '@schema/lesson.types';
import { Ladder } from '../src/components/basics/Ladder';
import { WhereYouAre } from '../src/components/basics/WhereYouAre';
import { buildRungs } from '../src/lib/ladder';

const TEXT_CHOICE = JSON.parse(readFileSync(resolve(__dirname, 'fixtures/basics/text-choice-lesson.json'), 'utf8')) as Lesson;

describe('the basics home', () => {
  const rungsFor = (ladder: string[], passed: string[]) =>
    buildRungs({ ladder, lessonOf: (id) => (ladder.includes(id) ? ({ ...TEXT_CHOICE, id } as Lesson) : undefined), isPassed: (id) => passed.includes(id) });
  const homeHtml = (ladder: string[], passed: string[]) => {
    const rungs = rungsFor(ladder, passed);
    return renderToStaticMarkup(
      createElement('div', null, createElement(WhereYouAre, { rungs, canReset: false, onReset: () => {} }), createElement(Ladder, { rungs })),
    );
  };

  it('works with an empty ladder: ten rungs, none a link, no start button', () => {
    const out = homeHtml([], []);
    expect(out).toContain('0 of 10 lessons done');
    expect(out).toContain('The first lessons are being written');
    expect(out.match(/Coming later/g)).toHaveLength(10);
    expect(out).not.toContain('href=');
  });

  it('shows next, locked and later with two lessons', () => {
    const out = homeHtml(['seats', 'chart'], []);
    expect(out).toContain('href="#/basics/seats"');
    expect(out).not.toContain('href="#/basics/chart"');
    expect(out).toContain('After lesson 1');
    expect(out.match(/Coming later/g)).toHaveLength(8);
    expect(out).toContain('aria-current="step"');
    expect(out).toContain('Start: Text and choice lesson');
  });

  it('shows done and the continue button after lesson 1', () => {
    const out = homeHtml(['seats', 'chart'], ['seats']);
    expect(out).toContain('1 of 10 lessons done');
    expect(out).toContain('Continue: ');
    expect(out).toContain('Done');
    expect(out).not.toContain('After lesson');
  });

  it('says so when every lesson written is done', () => {
    expect(homeHtml(['seats', 'chart'], ['seats', 'chart'])).toContain('You have done every lesson written so far.');
  });

  it('gives the progress bar a spoken label', () => {
    expect(homeHtml(['seats'], ['seats'])).toContain('aria-label="1 of 10 lessons done"');
  });
});
