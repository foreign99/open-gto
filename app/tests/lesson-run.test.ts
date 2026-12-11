import type { LessonQuestion } from '@schema/lesson.types';
import { describe, expect, it } from 'vitest';
import {
  answerQuestion,
  currentQuestion,
  drawQuestions,
  hasPassed,
  isLastAnswer,
  nextQuestion,
  nextStep,
  runOutcome,
  skipQuestion,
  skipToQuestions,
  startRun,
  type RunState,
} from '../src/lib/lesson-run';

function toQuestions(state: RunState): RunState {
  return skipToQuestions(state);
}

describe('steps', () => {
  it('walk one at a time and then go to the questions', () => {
    let run = startRun(3, 4);
    expect([run.phase, run.step]).toEqual(['steps', 0]);
    run = nextStep(nextStep(run));
    expect(run.step).toBe(2);
    run = nextStep(run);
    expect(run.phase).toBe('questions');
    expect(currentQuestion(run)).toBe(0);
  });

  it('can be skipped to the questions', () => {
    expect(toQuestions(startRun(5, 4)).phase).toBe('questions');
  });

  it('go straight to done when there is nothing to ask, and that is not a pass', () => {
    const run = skipToQuestions(startRun(4, 0));
    expect(run.phase).toBe('done');
    expect(hasPassed(run)).toBe(false);
  });

  it('ignore moves from other phases', () => {
    const run = toQuestions(startRun(4, 2));
    expect(nextStep(run)).toBe(run);
    expect(skipToQuestions(run)).toBe(run);
  });
});

describe('the pass rule', () => {
  it('passes when every question is right the first time', () => {
    let run = toQuestions(startRun(4, 4));
    for (let i = 0; i < 4; i += 1) {
      run = answerQuestion(run, true);
      expect(isLastAnswer(run)).toBe(i === 3 || false);
      run = nextQuestion(run);
    }
    expect(run.phase).toBe('done');
    expect(hasPassed(run)).toBe(true);
  });

  it('sends a missed question to the back and keeps its segment unfilled until it is right', () => {
    let run = toQuestions(startRun(4, 4));
    run = nextQuestion(answerQuestion(run, false));
    expect(run.queue).toEqual([1, 2, 3, 0]);
    expect(run.marks[0]).toBe('bad');
    run = nextQuestion(answerQuestion(run, true));
    run = nextQuestion(answerQuestion(run, true));
    run = nextQuestion(answerQuestion(run, true));
    expect(currentQuestion(run)).toBe(0);
    expect(run.marks[0]).toBe('bad');
    run = answerQuestion(run, true);
    expect(run.marks[0]).toBe('ok');
    expect(isLastAnswer(run)).toBe(true);
    run = nextQuestion(run);
    expect(hasPassed(run)).toBe(true);
  });

  it('keeps the planned count the whole time', () => {
    let run = toQuestions(startRun(4, 4));
    run = nextQuestion(answerQuestion(run, false));
    expect(run.marks).toHaveLength(4);
  });

  it('keeps asking a question that is missed again, and never ends on a miss', () => {
    let run = toQuestions(startRun(4, 1));
    for (let i = 0; i < 3; i += 1) {
      run = nextQuestion(answerQuestion(run, false));
      expect(run.phase).toBe('questions');
      expect(run.queue).toEqual([0]);
      expect(isLastAnswer(answerQuestion(run, false))).toBe(false);
    }
    run = nextQuestion(answerQuestion(run, true));
    expect(hasPassed(run)).toBe(true);
  });

  it('takes one answer per asking and needs an answer before Next', () => {
    const run = toQuestions(startRun(4, 2));
    expect(nextQuestion(run)).toBe(run);
    const answered = answerQuestion(run, false);
    expect(answerQuestion(answered, true)).toBe(answered);
    expect(answered.marks[0]).toBe('bad');
  });

  it('does not change the state it is given', () => {
    const run = toQuestions(startRun(4, 2));
    const copy = structuredClone(run);
    nextQuestion(answerQuestion(run, true));
    expect(run).toEqual(copy);
  });
});

describe('a question skipped because its chart is not ready', () => {
  it('moves on without an answer and ends the run read, not passed', () => {
    let run = toQuestions(startRun(4, 3));
    run = nextQuestion(answerQuestion(run, true));
    run = skipQuestion(run);
    expect(run.marks).toEqual(['ok', 'skipped', 'todo']);
    expect([run.phase, currentQuestion(run), run.answered]).toEqual(['questions', 2, false]);
    run = nextQuestion(answerQuestion(run, true));
    expect(run.phase).toBe('done');
    expect(hasPassed(run)).toBe(false);
    expect(runOutcome(run)).toBe('skipped');
  });

  it('ends the run when the last question is skipped, and never comes back', () => {
    let run = toQuestions(startRun(4, 1));
    run = skipQuestion(run);
    expect(run.phase).toBe('done');
    expect(run.queue).toEqual([]);
    expect(hasPassed(run)).toBe(false);
  });

  it('does nothing once the question is answered, or outside the questions', () => {
    const answered = answerQuestion(toQuestions(startRun(4, 2)), true);
    expect(skipQuestion(answered)).toBe(answered);
    const steps = startRun(4, 2);
    expect(skipQuestion(steps)).toBe(steps);
  });

  it('tells the three ends apart', () => {
    let passed = toQuestions(startRun(4, 1));
    passed = nextQuestion(answerQuestion(passed, true));
    expect(runOutcome(passed)).toBe('passed');
    expect(runOutcome(skipToQuestions(startRun(4, 0)))).toBe('read');
    expect(runOutcome(startRun(4, 1))).toBe(null);
  });
});

const choice = (ask: string, formats?: ('6max' | '9max')[]): LessonQuestion => ({
  kind: 'choice',
  ask,
  why: 'because',
  options: ['a', 'b'],
  answer: { key: 0 },
  ...(formats ? { formats } : {}),
});
const grid: LessonQuestion = { kind: 'grid-find', ask: 'find', why: 'x', answer: { pick: 'pair' } };

describe('drawing the questions', () => {
  const pool = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map((ask) => choice(ask));
  const any = () => true;

  it('draws the number asked, with no repeats', () => {
    const drawn = drawQuestions(pool, 4, { format: '6max', canShow: any });
    expect(drawn).toHaveLength(4);
    expect(new Set(drawn.map((q) => q.ask)).size).toBe(4);
  });

  it('draws in an order the random source decides', () => {
    const low = drawQuestions(pool, 6, { format: '6max', canShow: any, random: () => 0 });
    const high = drawQuestions(pool, 6, { format: '6max', canShow: any, random: () => 0.999 });
    expect(low.map((q) => q.ask)).not.toEqual(high.map((q) => q.ask));
    expect(high.map((q) => q.ask)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5', 'q6']);
  });

  it('leaves out questions for the other table size', () => {
    const mixed = [choice('six'), choice('nine', ['9max']), choice('both', ['6max', '9max'])];
    const six = drawQuestions(mixed, 3, { format: '6max', canShow: any });
    expect(six.map((q) => q.ask).sort()).toEqual(['both', 'six']);
    expect(drawQuestions(mixed, 3, { format: '9max', canShow: any })).toHaveLength(3);
  });

  it('leaves out kinds the screen cannot show, and gives fewer when the pool runs short', () => {
    const drawn = drawQuestions([choice('a'), grid, grid], 4, { format: '6max', canShow: (q) => q.kind === 'choice' });
    expect(drawn.map((q) => q.kind)).toEqual(['choice']);
  });

  it('does not change the pool', () => {
    const copy = [...pool];
    drawQuestions(pool, 4, { format: '6max', canShow: any });
    expect(pool).toEqual(copy);
  });
});
