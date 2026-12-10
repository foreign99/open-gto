import type { VsRaiseChart, VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { createVsRaiseLibrary, getVsRaiseChart, getVsRaiseCell } from '../src/lib/vs-raise';
import {
  answerVsRaise,
  buildVsRaiseSession,
  currentQuestion,
  dealingPool,
  gradeVsRaise,
  questionFor,
  summariseVsRaise,
} from '../src/lib/vs-raise-drill';

const library = createVsRaiseLibrary(data as unknown as VsRaiseDataset, statusFile as unknown as VsRaiseStatusFile);
const chart = (rest: string) => getVsRaiseChart(library, `cash-100bb-6max-${rest}-2.5`)!;
const btnVsCo = chart('BTN-vs-CO-facing-open');
const utgVsHj = chart('UTG-vs-HJ-facing-3bet');

/** The button chart with one hand changed to a clear 60/40 call and three-bet mix (not close). */
function withMix(): VsRaiseChart {
  const copy = structuredClone(btnVsCo);
  copy.hands.A9s = {
    inRange: true,
    heroWeight: 1,
    fold: 0,
    call: 60,
    raise: 40,
    allin: 0,
    ev: { fold: 0, call: 0.5, raise: 0.4, allin: -1.5 },
    gapBb: 0.1,
    best: 'call',
    close: false,
  };
  return copy;
}

describe('the question', () => {
  it('asks facing an open with every action the chart offers', () => {
    const q = questionFor(btnVsCo, 'AKo')!;
    expect(q.prompt).toBe('You are on the button. The cutoff raised to 2.5 big blinds. What do you do?');
    expect(q.options.map((o) => o.label)).toEqual(['Fold', 'Call 2.5bb', 'Three-bet to 7.5bb', 'All-in 100bb']);
    expect(q.id).toBe('vr:cash-100bb-6max-BTN-vs-CO-facing-open-2.5:AKo');
    expect([q.toCallBb, q.potBb]).toEqual([2.5, 4]);
  });

  it('asks the opener facing a re-raise', () => {
    const q = questionFor(utgVsHj, 'AKs')!;
    expect(q.prompt).toBe('You raised to 2.5 big blinds from under the gun. The hijack re-raised to 7.5 big blinds. What do you do?');
    expect(q.options.map((o) => o.action)).toEqual(['fold', 'call', 'raise', 'allin']);
  });
});

describe('grading', () => {
  it('a 60/40 call and three-bet hand: both are right, fold and all-in are wrong', () => {
    const q = questionFor(withMix(), 'A9s')!;
    expect(gradeVsRaise(q, 'call')).toMatchObject({ grade: 'best', correct: true, chosenPct: 60 });
    expect(gradeVsRaise(q, 'raise')).toMatchObject({ grade: 'fine', correct: true, chosenPct: 40 });
    const fold = gradeVsRaise(q, 'fold');
    expect(fold).toMatchObject({ grade: 'mistake', correct: false, mostFrequent: 'call' });
    expect(fold.sharesText).toBe('The solve calls 60% and three-bets 40% of the time with this hand.');
    expect(gradeVsRaise(q, 'allin').correct).toBe(false);
  });

  it('a pure fold: only fold is right, and a wrong answer shows the shares', () => {
    const q = questionFor(utgVsHj, 'KQo')!;
    expect(q.isClose).toBe(false);
    expect(gradeVsRaise(q, 'fold')).toMatchObject({ grade: 'best', correct: true });
    const call = gradeVsRaise(q, 'call');
    expect(call).toMatchObject({ grade: 'mistake', correct: false, chosenPct: 0 });
    expect(call.sharesText).toBe('The solve folds 100% of the time with this hand.');
  });

  it('a close hand: the near-equal action is right even at 0.1%, an action far below the best is not', () => {
    const q = questionFor(btnVsCo, '33')!;
    expect(q).toMatchObject({ isClose: true, best: 'fold' });
    expect(q.shares).toEqual({ fold: 99.9, call: 0.1, raise: 0, allin: 0 });
    expect(gradeVsRaise(q, 'call')).toMatchObject({ grade: 'fine', correct: true, rightBecauseClose: true });
    expect(gradeVsRaise(q, 'raise')).toMatchObject({ grade: 'mistake', correct: false });
    expect(gradeVsRaise(q, 'fold')).toMatchObject({ grade: 'best', correct: true, rightBecauseClose: false });
  });

  it('a close 60/40 hand from the data: both near-equal actions are right', () => {
    const q = questionFor(btnVsCo, '55')!;
    expect(gradeVsRaise(q, 'raise').grade).toBe('best');
    expect(gradeVsRaise(q, 'call').grade).toBe('fine');
  });

  it('follows the opening drill thresholds: 5% to under 25% is rarely right and counts as wrong', () => {
    const q = questionFor(btnVsCo, 'A4s')!;
    const copy = { ...q, isClose: false };
    expect(gradeVsRaise(copy, 'raise')).toMatchObject({ grade: 'rarely', correct: false, chosenPct: 9.4 });
  });
});

describe('hands outside the range', () => {
  it('are never made into a question: not stored, or stored under 0.05 weight', () => {
    expect(questionFor(utgVsHj, '22')).toBeNull();
    expect(getVsRaiseCell(utgVsHj, 'K6s')!.weight).toBeGreaterThan(0);
    expect(questionFor(utgVsHj, 'K6s')).toBeNull();
  });

  it('are never in the dealing pool and never dealt', () => {
    const pool = dealingPool(utgVsHj).map((c) => c.hand);
    expect(pool).not.toContain('22');
    expect(pool).not.toContain('K6s');
    const session = buildVsRaiseSession([utgVsHj], 3, 200);
    for (const q of session.questions) expect(q.weight).toBeGreaterThanOrEqual(0.05);
  });
});

describe('a session', () => {
  it('is set by the seed, has no hand twice, and mixes situations', () => {
    const charts = [btnVsCo, utgVsHj];
    const a = buildVsRaiseSession(charts, 11);
    expect(buildVsRaiseSession(charts, 11)).toEqual(a);
    expect(a.questions).toHaveLength(20);
    expect(new Set(a.questions.map((q) => q.hand)).size).toBe(20);
    expect(new Set(a.questions.map((q) => q.situation))).toEqual(new Set(['facing-open', 'facing-3bet']));
  });

  it('asks a missed hand again later, and counts first attempts only', () => {
    let session = buildVsRaiseSession([btnVsCo], 5, 8);
    const first = currentQuestion(session)!;
    const wrong = first.options.map((o) => o.action).find((a) => !gradeVsRaise(first, a).correct)!;
    session = answerVsRaise(session, first.id, wrong);
    expect(session.queue.some((item) => item.questionId === first.id && item.attemptNo === 2)).toBe(true);
    while (currentQuestion(session)) {
      const q = currentQuestion(session)!;
      session = answerVsRaise(session, q.id, q.mostFrequent);
    }
    const summary = summariseVsRaise(session);
    expect(summary.firstAttempts).toBe(8);
    expect(summary.correct).toBe(7);
    expect(summary.missed.map((m) => m.question.id)).toEqual([first.id]);
  });
});
