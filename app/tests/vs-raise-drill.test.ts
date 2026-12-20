import type { VsRaiseAction, VsRaiseChart, VsRaiseDataset } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import { getVsRaiseCell } from '../src/lib/vs-raise';
import {
  answerVsRaise,
  buildVsRaiseSession,
  currentQuestion,
  dealingPool,
  gradeVsRaise,
  questionFor,
  summariseVsRaise,
} from '../src/lib/vs-raise-drill';

const dataset = data as unknown as VsRaiseDataset;
/** A chart by id from the data file, held or not: these tests change hands on a copy, so only the sizes and labels matter. */
const chart = (rest: string) => dataset.charts.find((c) => c.id === `cash-100bb-6max-${rest}-2.5`)!;
const btnVsCo = chart('BTN-vs-CO-facing-open');
const btnVsBb = chart('BTN-vs-BB-facing-3bet');

type Shares = Partial<Record<VsRaiseAction, number>>;

/** A copy of the chart with one hand set to the given shares and values, in range at full weight. */
function withHand(base: VsRaiseChart, hand: string, shares: Shares, ev: Shares, close = false, best?: VsRaiseAction): VsRaiseChart {
  const copy = structuredClone(base);
  const all = { fold: 0, call: 0, raise: 0, allin: 0, ...shares };
  const values = { fold: 0, call: -9, raise: -9, allin: -9, ...ev };
  const ranked = (Object.keys(values) as VsRaiseAction[]).sort((x, y) => (values[y] ?? 0) - (values[x] ?? 0));
  copy.hands[hand] = {
    inRange: true,
    heroWeight: 1,
    ...all,
    ev: values,
    gapBb: Math.abs((values[ranked[0]] ?? 0) - (values[ranked[1]] ?? 0)),
    best: best ?? ranked[0],
    close,
  };
  return copy;
}

/** The question for a hand set to the given play on a copy of `base`. */
function askWith(base: VsRaiseChart, shares: Shares, ev: Shares, close = false, best?: VsRaiseAction) {
  return questionFor(withHand(base, 'A9s', shares, ev, close, best), 'A9s')!;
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
    const q = askWith(btnVsBb, { raise: 100 }, { raise: 3, call: 1 });
    expect(q.prompt).toBe('You raised to 2.5 big blinds from the button. The big blind re-raised to 10 big blinds. What do you do?');
    expect(q.options.map((o) => o.label)).toEqual(['Fold', 'Call 10bb', 'Four-bet to 25bb', 'All-in 100bb']);
    expect(gradeVsRaise(q, 'raise').grade).toBe('best');
  });

  it('asks the three-bettor facing a four-bet, with fold, call and all-in', () => {
    const base = chart('BB-vs-SB-facing-4bet');
    const q = askWith(base, { allin: 100 }, { allin: 3, call: 1 });
    expect(q.prompt).toBe('You re-raised to 9 big blinds from the big blind. The small blind four-bet to 22.5 big blinds. What do you do?');
    expect(q.options.map((o) => o.label)).toEqual(['Fold', 'Call 22.5bb', 'All-in 100bb']);
    expect(gradeVsRaise(q, 'allin').grade).toBe('best');
    expect(gradeVsRaise(q, 'fold').correct).toBe(false);
  });

  it('asks the opener facing the all-in, with fold and call', () => {
    const base = chart('SB-vs-BB-facing-5bet-allin');
    const q = askWith(base, { call: 100 }, { call: 5 });
    expect(q.prompt).toBe(
      'You raised to 3 big blinds from the small blind, the big blind re-raised to 9 big blinds and you four-bet to 22.5 big blinds. The big blind went all-in for 100 big blinds. What do you do?',
    );
    expect(q.options.map((o) => o.label)).toEqual(['Fold', 'Call 100bb']);
    expect(gradeVsRaise(q, 'call').grade).toBe('best');
  });
});

describe('grading', () => {
  it('the most frequent action is graded best even under 50%', () => {
    const q = askWith(btnVsCo, { fold: 1.1, call: 49.9, raise: 49 }, { call: 0.5, raise: 0.4 });
    expect(q.shares.call).toBeLessThan(50);
    expect(q.mostFrequent).toBe('call');
    expect(gradeVsRaise(q, 'call')).toMatchObject({ grade: 'best', correct: true });
    expect(gradeVsRaise(q, 'raise').grade).toBe('fine');
  });

  it('a 60/40 call and three-bet hand: both are right, fold and all-in are wrong', () => {
    const q = askWith(btnVsCo, { call: 60, raise: 40 }, { call: 0.5, raise: 0.4, allin: -1.5 });
    expect(gradeVsRaise(q, 'call')).toMatchObject({ grade: 'best', correct: true, chosenPct: 60 });
    expect(gradeVsRaise(q, 'raise')).toMatchObject({ grade: 'fine', correct: true, chosenPct: 40 });
    const fold = gradeVsRaise(q, 'fold');
    expect(fold).toMatchObject({ grade: 'mistake', correct: false, mostFrequent: 'call' });
    expect(fold.sharesText).toBe('The solve calls 60% and three-bets 40% of the time with this hand.');
    expect(gradeVsRaise(q, 'raise').callRaiseSplit).toEqual({ call: 60, raise: 40 });
    expect(gradeVsRaise(q, 'allin').correct).toBe(false);
  });

  it('a pure fold: only fold is right, and a wrong answer shows the shares', () => {
    const q = askWith(btnVsBb, { fold: 100 }, { call: -2, raise: -4 });
    expect(q.isClose).toBe(false);
    expect(gradeVsRaise(q, 'fold')).toMatchObject({ grade: 'best', correct: true });
    const call = gradeVsRaise(q, 'call');
    expect(call).toMatchObject({ grade: 'mistake', correct: false, chosenPct: 0 });
    expect(call.sharesText).toBe('The solve folds 100% of the time with this hand.');
  });

  it('a close hand: the near-equal action is right even at 0.2%, an action far below the best is not', () => {
    const q = askWith(btnVsCo, { fold: 99.8, call: 0.2 }, { call: -0.01, raise: -2 }, true);
    expect(q).toMatchObject({ isClose: true, best: 'fold' });
    expect(q.shares).toEqual({ fold: 99.8, call: 0.2, raise: 0, allin: 0 });
    expect(gradeVsRaise(q, 'call')).toMatchObject({ grade: 'fine', correct: true, rightBecauseClose: true });
    expect(gradeVsRaise(q, 'raise')).toMatchObject({ grade: 'mistake', correct: false });
    expect(gradeVsRaise(q, 'fold')).toMatchObject({ grade: 'best', correct: true, rightBecauseClose: false });
  });

  it('a close 51/49 hand: both near-equal actions are right', () => {
    const q = askWith(btnVsCo, { call: 51, raise: 49 }, { call: 0.5, raise: 0.49 }, true);
    expect(gradeVsRaise(q, 'call').grade).toBe('best');
    expect(gradeVsRaise(q, 'raise').grade).toBe('fine');
  });

  it('facing an open, a close hand whose best action is a call: call and three-bet are both right, with both shares', () => {
    const q = askWith(btnVsCo, { call: 97.8, raise: 2.2 }, { call: 0.5, raise: 0.47 }, true);
    expect(q.shares).toEqual({ fold: 0, call: 97.8, raise: 2.2, allin: 0 });
    const raise = gradeVsRaise(q, 'raise');
    expect(raise).toMatchObject({ grade: 'fine', correct: true, rightBecauseClose: true });
    expect(raise.callRaiseSplit).toEqual({ call: 97.8, raise: 2.2 });
  });

  it('facing an open, a fold stays wrong when the solve continues 75% or more, even on a close hand', () => {
    const q = askWith(btnVsCo, { fold: 3, call: 97 }, { call: 0.03, raise: -1 }, true);
    expect(q.ev.call! - q.ev.fold!).toBeLessThan(0.05);
    expect(gradeVsRaise(q, 'fold')).toMatchObject({ grade: 'mistake', correct: false, rightBecauseClose: false });
  });

  it('facing an open, a call and three-bet split under 25% that is not close keeps the usual grade', () => {
    const q = askWith(btnVsCo, { call: 85, raise: 15 }, { call: 0.5, raise: 0.3, allin: -1 });
    expect(gradeVsRaise(q, 'raise')).toMatchObject({ grade: 'rarely', correct: false, callRaiseSplit: null });
  });

  it('follows the opening drill thresholds: 5% to under 25% is rarely right and counts as wrong', () => {
    const q = { ...askWith(btnVsCo, { fold: 94, raise: 6 }, { raise: 0.2, call: -1 }), isClose: false };
    expect(gradeVsRaise(q, 'raise')).toMatchObject({ grade: 'rarely', correct: false, chosenPct: 6 });
  });

  it('grades a facing-4bet all-in by its share like any other action', () => {
    const q = askWith(chart('BB-vs-SB-facing-4bet'), { fold: 50, call: 20, allin: 30 }, { call: 1, allin: 0.8 });
    expect(gradeVsRaise(q, 'fold').grade).toBe('best');
    expect(gradeVsRaise(q, 'allin')).toMatchObject({ grade: 'fine', correct: true });
    expect(gradeVsRaise(q, 'allin').sharesText).toBe('The solve folds 50%, calls 20% and goes all-in 30% of the time with this hand.');
  });
});

/** A chart of the data with a stored hand under 0.05 weight, and a hand the solve did not store, if the data has them. */
function rangeEdges() {
  const all = dataset.charts.filter((c) => c.situation === 'facing-3bet');
  const notStored = all.flatMap((c) => Object.keys(c.hands).filter((h) => !c.hands[h].inRange).map((hand) => ({ c, hand })))[0];
  const rare = all.flatMap((c) => Object.keys(c.hands).filter((h) => c.hands[h].inRange && c.hands[h].heroWeight < 0.05).map((hand) => ({ c, hand })))[0];
  return { notStored, rare };
}

describe('hands outside the range', () => {
  it('are never made into a question: not stored, or stored under 0.05 weight', () => {
    const { notStored, rare } = rangeEdges();
    expect(notStored, 'the data has a hand the solve did not store').toBeDefined();
    expect(rare, 'the data has a stored hand under 0.05 weight').toBeDefined();
    expect(questionFor(notStored.c, notStored.hand)).toBeNull();
    expect(getVsRaiseCell(rare.c, rare.hand)!.weight).toBeGreaterThan(0);
    expect(questionFor(rare.c, rare.hand)).toBeNull();
  });

  it('are never in the dealing pool and never dealt', () => {
    const { notStored, rare } = rangeEdges();
    const pool = dealingPool(rare.c).map((c) => c.hand);
    expect(pool).not.toContain(rare.hand);
    expect(pool).not.toContain(notStored.hand);
    const session = buildVsRaiseSession([rare.c], 3, 200);
    for (const q of session.questions) expect(q.weight).toBeGreaterThanOrEqual(0.05);
  });
});

describe('a session', () => {
  it('is set by the seed, has no hand twice, and mixes situations', () => {
    const charts = [btnVsCo, btnVsBb];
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
