import { describe, expect, it } from 'vitest';
import {
  applyAnswer,
  DEFAULT_SETUP,
  emptyProgress,
  parseProgress,
  parseSetup,
  REVIEW_CLEAR_AFTER,
  REVIEW_LIMIT,
  seatAccuracy,
  type AnswerRecord,
} from '../src/lib/progress';

const miss: AnswerRecord = {
  seat: 'CO',
  openSizeBb: 2.5,
  hand: 'KTo',
  raisePct: 60,
  answer: 'fold',
  grade: 'mistake',
  firstAttempt: true,
};
const right: AnswerRecord = { ...miss, answer: 'raise', grade: 'best' };

describe('progress counts', () => {
  it('counts first attempts by grade per seat and size', () => {
    const once = applyAnswer(emptyProgress(), miss, 't1');
    const twice = applyAnswer(once, right, 't2');
    expect(twice.buckets['CO@2.5']).toEqual({ best: 1, fine: 0, rarely: 0, mistake: 1 });
  });

  it('does not count a second look', () => {
    const p = applyAnswer(emptyProgress(), { ...miss, firstAttempt: false }, 't1');
    expect(p.buckets).toEqual({});
    expect(p.review).toHaveLength(1);
  });

  it('keeps sizes and seats apart and sums sizes for a seat', () => {
    let p = applyAnswer(emptyProgress(), miss, 't');
    p = applyAnswer(p, { ...right, openSizeBb: 3 }, 't');
    p = applyAnswer(p, { ...right, seat: 'BTN' }, 't');
    expect(Object.keys(p.buckets).sort()).toEqual(['BTN@2.5', 'CO@2.5', 'CO@3']);
    expect(seatAccuracy(p, 'CO')).toEqual({ answered: 2, correct: 1, accuracyPct: 50 });
    expect(seatAccuracy(p, 'BTN')).toEqual({ answered: 1, correct: 1, accuracyPct: 100 });
    expect(seatAccuracy(p, 'UTG')).toEqual({ answered: 0, correct: 0, accuracyPct: null });
  });

  it('does not mutate the progress it is given', () => {
    const p = applyAnswer(emptyProgress(), miss, 't');
    const copy = structuredClone(p);
    applyAnswer(p, right, 't2');
    expect(p).toEqual(copy);
  });
});

describe('review list', () => {
  it('keeps one entry per seat, size and hand, most recent first', () => {
    let p = applyAnswer(emptyProgress(), miss, 't1');
    p = applyAnswer(p, { ...miss, hand: 'J9s', grade: 'rarely' }, 't2');
    p = applyAnswer(p, miss, 't3');
    expect(p.review.map((e) => e.hand)).toEqual(['KTo', 'J9s']);
    expect(p.review[0].answeredAt).toBe('t3');
    p = applyAnswer(p, { ...miss, seat: 'UTG' }, 't4');
    expect(p.review).toHaveLength(3);
  });

  it('ignores good answers to hands that are not on the list', () => {
    expect(applyAnswer(emptyProgress(), { ...miss, grade: 'fine' }, 't').review).toEqual([]);
  });

  it(`removes a hand after ${REVIEW_CLEAR_AFTER} correct answers in a row`, () => {
    let p = applyAnswer(emptyProgress(), miss, 't1');
    p = applyAnswer(p, { ...right, firstAttempt: false }, 't2');
    expect(p.review).toHaveLength(1);
    expect(p.review[0].correctSince).toBe(1);
    p = applyAnswer(p, { ...right, grade: 'fine' }, 't3');
    expect(p.review).toEqual([]);
  });

  it('starts the count again after another miss', () => {
    let p = applyAnswer(emptyProgress(), miss, 't1');
    p = applyAnswer(p, right, 't2');
    p = applyAnswer(p, miss, 't3');
    expect(p.review[0].correctSince).toBe(0);
    p = applyAnswer(p, right, 't4');
    expect(p.review).toHaveLength(1);
  });

  it('only changes the entry for the same seat, size and hand', () => {
    let p = applyAnswer(emptyProgress(), miss, 't1');
    p = applyAnswer(p, { ...right, openSizeBb: 3 }, 't2');
    p = applyAnswer(p, { ...right, hand: 'J9s' }, 't3');
    expect(p.review[0].correctSince).toBe(0);
  });

  it('caps the list, dropping the oldest', () => {
    let p = emptyProgress();
    const hands = ['AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66', '55', '44', '33', '22'];
    let n = 0;
    for (const seat of ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const) {
      for (const hand of hands) p = applyAnswer(p, { ...miss, seat, hand }, `t${n++}`);
    }
    expect(p.review).toHaveLength(REVIEW_LIMIT);
    expect(p.review[0].answeredAt).toBe('t64');
    expect(p.review.at(-1)?.answeredAt).toBe('t15');
  });
});

describe('parseProgress', () => {
  it('tolerates missing, corrupt, old and wrong-shape data', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('')).toEqual(emptyProgress());
    expect(parseProgress('{not json')).toEqual(emptyProgress());
    expect(parseProgress('{"version":0}')).toEqual(emptyProgress());
    expect(parseProgress('{"version":2,"buckets":{}}')).toEqual(emptyProgress());
    expect(parseProgress('[]')).toEqual(emptyProgress());
    expect(parseProgress('null')).toEqual(emptyProgress());
    expect(parseProgress('"text"')).toEqual(emptyProgress());
    expect(parseProgress('{"version":1,"buckets":5,"review":"x"}')).toEqual(emptyProgress());
  });

  it('round trips', () => {
    let p = applyAnswer(emptyProgress(), miss, 't1');
    p = applyAnswer(p, { ...right, hand: 'AA' }, 't2');
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });

  it('keeps good parts and drops bad ones', () => {
    const p = applyAnswer(emptyProgress(), miss, 't1');
    const raw = JSON.stringify({
      ...p,
      buckets: { ...p.buckets, 'UTG@2': { best: 'many' }, 'HJ@2': { best: -1, fine: 0, rarely: 0, mistake: 0 } },
      review: [...p.review, { hand: 'KTo' }, null, 7, { ...p.review[0], hand: 'ZZ' }, { ...p.review[0] }],
    });
    expect(parseProgress(raw)).toEqual(p);
  });

  it('reads an entry without correctSince as 0', () => {
    const p = applyAnswer(emptyProgress(), miss, 't1');
    const legacy: Record<string, unknown> = { ...p.review[0] };
    delete legacy.correctSince;
    const parsed = parseProgress(JSON.stringify({ ...p, review: [legacy] }));
    expect(parsed.review[0].correctSince).toBe(0);
  });

  it('caps an over-long stored list', () => {
    const entry = applyAnswer(emptyProgress(), miss, 't').review[0];
    const hands = ['AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66', '55', '44', '33', '22'];
    const review = ['UTG', 'HJ', 'CO', 'BTN', 'SB'].flatMap((seat) =>
      hands.map((hand) => ({ ...entry, seat, hand })),
    );
    const parsed = parseProgress(JSON.stringify({ version: 1, buckets: {}, review }));
    expect(parsed.review).toHaveLength(REVIEW_LIMIT);
  });
});

describe('parseSetup', () => {
  it('reads a saved choice', () => {
    expect(parseSetup('{"seat":"BTN","openSizeBb":3}')).toEqual({ seat: 'BTN', openSizeBb: 3 });
    expect(parseSetup('{"seat":"all","openSizeBb":2}')).toEqual({ seat: 'all', openSizeBb: 2 });
  });

  it('falls back to all seats at 2.5bb on anything unusable', () => {
    expect(DEFAULT_SETUP).toEqual({ seat: 'all', openSizeBb: 2.5 });
    for (const raw of [null, '', '{bad', '[]', 'null', '{"seat":"BB","openSizeBb":2.5}', '{"seat":"CO","openSizeBb":4}']) {
      expect(parseSetup(raw)).toEqual(DEFAULT_SETUP);
    }
  });
});
