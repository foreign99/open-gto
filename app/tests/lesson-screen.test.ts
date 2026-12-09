import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { QUESTION_KINDS, READY_QUESTION_KINDS, READY_STEP_KINDS, STEP_KINDS, type Lesson } from '@schema/lesson.types';
import { validateLesson } from '@schema/validate-lesson';
import { ChoiceOptions } from '../src/components/lesson/ChoiceOptions';
import { doneLine } from '../src/components/lesson/LessonRun';
import { stepBarLabel } from '../src/components/lesson/StepBar';
import { UnavailableStep } from '../src/components/lesson/UnavailableStep';
import { QUESTION_WIDGETS, STEP_WIDGETS } from '../src/components/lesson/widgets';
import { TruthChip } from '../src/components/truth/TruthChip';
import { getLesson, isLessonId, ladderIds } from '../src/lib/basics';
import { correctOptionIndex } from '../src/lib/lesson-answers';
import { libraryOf, resetLessonLibrary, setLessonLibrary } from '../src/lib/lesson-library';
import { nextStep, skipToQuestions, startRun } from '../src/lib/lesson-run';
import { resolveHash } from '../src/shell/routes';

const FIXTURES = resolve(__dirname, 'fixtures/basics');
const read = (name: string): Lesson => JSON.parse(readFileSync(resolve(FIXTURES, name), 'utf8')) as Lesson;
const TEXT_CHOICE = read('text-choice-lesson.json');
const ALL_KINDS = read('fixture-lesson.json');

afterEach(resetLessonLibrary);

describe('the widget registry', () => {
  it('has a widget for exactly the kinds the release gate accepts', () => {
    expect(Object.keys(STEP_WIDGETS).sort()).toEqual([...READY_STEP_KINDS].sort());
    expect(Object.keys(QUESTION_WIDGETS).sort()).toEqual([...READY_QUESTION_KINDS].sort());
  });

  it('has every kind of step and question ready', () => {
    expect([...READY_STEP_KINDS].sort()).toEqual([...STEP_KINDS].sort());
    expect([...READY_QUESTION_KINDS].sort()).toEqual([...QUESTION_KINDS].sort());
  });
});

describe('the fixture lessons', () => {
  it('are valid, and the text and choice lesson uses only ready kinds', () => {
    expect(validateLesson(TEXT_CHOICE).errors).toEqual([]);
    expect(validateLesson(ALL_KINDS).errors).toEqual([]);
    for (const step of TEXT_CHOICE.steps) expect(READY_STEP_KINDS).toContain(step.kind);
    for (const question of TEXT_CHOICE.questions.pool) expect(READY_QUESTION_KINDS).toContain(question.kind);
  });

  it('give every choice with a rule a right option at both table sizes', () => {
    const rule = TEXT_CHOICE.steps.find((step) => step.kind === 'choice' && 'rule' in step.answer);
    if (rule?.kind !== 'choice') throw new Error('missing rule step');
    for (const format of ['6max', '9max'] as const) {
      expect(correctOptionIndex(rule.options, rule.answer, format)).toBe(1);
    }
  });

  it('are not in the shipped library', () => {
    expect(ladderIds()).toEqual(['seats', 'chart']);
    expect(isLessonId('text-choice-lesson')).toBe(false);
    expect(resolveHash('#/basics/text-choice-lesson', null)).toEqual({ path: '/basics', redirectTo: '/basics' });
  });
});

describe('opening a lesson from a test', () => {
  it('works by giving the app another library, and resetting puts the shipped one back', () => {
    setLessonLibrary(libraryOf([TEXT_CHOICE]));
    expect(isLessonId('text-choice-lesson')).toBe(true);
    expect(getLesson('text-choice-lesson')?.title).toBe('Text and choice lesson');
    expect(resolveHash('#/basics/text-choice-lesson', null)).toEqual({ path: '/basics', param: 'text-choice-lesson' });
    resetLessonLibrary();
    expect(isLessonId('text-choice-lesson')).toBe(false);
  });

  it('does not let a name like __proto__ be a lesson', () => {
    setLessonLibrary(libraryOf([TEXT_CHOICE]));
    expect(isLessonId('__proto__')).toBe(false);
    expect(isLessonId('constructor')).toBe(false);
  });
});

describe('choice answers', () => {
  it('use the key as written and refuse one outside the options', () => {
    expect(correctOptionIndex(['a', 'b'], { key: 1 }, '6max')).toBe(1);
    expect(correctOptionIndex(['a', 'b'], { key: 2 }, '6max')).toBe(-1);
    expect(correctOptionIndex(['a', 'b'], { key: -1 }, '6max')).toBe(-1);
  });

  it('compute players to act from the table size', () => {
    expect(correctOptionIndex(['4', '5', '8'], { rule: 'playersToAct', seat: 'UTG' }, '6max')).toBe(1);
    expect(correctOptionIndex(['4', '5', '8'], { rule: 'playersToAct', seat: 'UTG' }, '9max')).toBe(2);
    expect(correctOptionIndex(['x', 'y'], { rule: 'playersToAct', seat: 'UTG' }, '6max')).toBe(-1);
  });
});

describe('markup', () => {
  const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

  it('names the bar for step, question and done', () => {
    let run = startRun(6, 4);
    expect(stepBarLabel(run)).toBe('Step 1 of 6');
    run = nextStep(run);
    expect(stepBarLabel(run)).toBe('Step 2 of 6');
    expect(stepBarLabel(skipToQuestions(run))).toBe('Question 1 of 4');
    expect(stepBarLabel({ ...run, phase: 'done' })).toBe('Lesson done');
  });

  it('draws choices as plain buttons with number keys, and marks answers in words', () => {
    const marks = new Map<number, 'right' | 'wrong'>([[1, 'right'], [0, 'wrong']]);
    const out = html(createElement(ChoiceOptions, { options: ['A', 'B', 'C'], marks, locked: true, onChoose: () => {} }));
    expect(out).toContain('role="group"');
    expect(out).toContain('aria-keyshortcuts="1"');
    expect(out).toContain('aria-keyshortcuts="3"');
    expect(out).toContain(', right answer');
    expect(out).toContain(', wrong');
    expect(out).not.toMatch(/ disabled/);
    expect(out).toContain('aria-disabled="true"');
    expect(out).not.toContain('role="radio');
  });

  it('shows a step with no widget as not available, with a way past it', () => {
    const out = html(createElement(UnavailableStep, { kind: 'table-tap', onSkip: () => {} }));
    expect(out).toContain('This step is not available yet.');
    expect(out).toContain('table-tap');
    expect(out).toContain('Skip this step');
    expect(out).toContain('role="note"');
  });

  it('draws the truth chip as text', () => {
    expect(html(createElement(TruthChip, { truth: 'rules' }))).toContain('Rules of the game');
    expect(html(createElement(TruthChip, { truth: 'exact' }))).toContain('Exact maths');
    expect(html(createElement(TruthChip, { truth: 'solver' }))).toContain('Solver-backed');
  });
});

describe('the done screen line', () => {
  it('says every question was right only for a pass, and says read, not passed after a skip', () => {
    expect(doneLine('passed')).toBe('You answered every question right.');
    expect(doneLine('read')).toBe('You have read this lesson. Its questions are not available yet.');
    expect(doneLine('skipped')).toBe('You skipped questions whose charts are not ready yet, so this lesson is read but not passed.');
  });
});
