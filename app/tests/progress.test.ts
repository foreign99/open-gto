import { describe, expect, it } from 'vitest';
import {
  applyAnswer,
  emptyProgress,
  parseProgress,
  REVIEW_LIMIT,
  type AnswerRecord,
} from '../src/lib/progress';

const miss: AnswerRecord = {
  seat: 'CO',
  openSizeBb: 2.5,
  hand: 'KTo',
  raisePct: 60,
  answer: 'fold',
  grade: 'mistake',
};

describe('progress storage shape', () => {
  it('counts grades per seat and size', () => {
    const once = applyAnswer(emptyProgress(), miss, 't1');
    const twice = applyAnswer(once, { ...miss, grade: 'best', answer: 'raise' }, 't2');
    expect(twice.buckets['CO@2.5']).toEqual({ best: 1, fine: 0, rarely: 0, mistake: 1 });
  });

  it('keeps one review entry per hand, most recent first', () => {
    let p = applyAnswer(emptyProgress(), miss, 't1');
    p = applyAnswer(p, { ...miss, hand: 'J9s', grade: 'rarely' }, 't2');
    p = applyAnswer(p, miss, 't3');
    expect(p.review.map((e) => e.hand)).toEqual(['KTo', 'J9s']);
    expect(p.review[0].answeredAt).toBe('t3');
  });

  it('does not add good answers to the review list and caps it', () => {
    expect(applyAnswer(emptyProgress(), { ...miss, grade: 'fine' }, 't').review).toEqual([]);
    let p = emptyProgress();
    for (let i = 0; i < REVIEW_LIMIT + 5; i++) p = applyAnswer(p, { ...miss, hand: `h${i}` }, 't');
    expect(p.review).toHaveLength(REVIEW_LIMIT);
  });

  it('tolerates missing, corrupt or old data', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('{not json')).toEqual(emptyProgress());
    expect(parseProgress('{"version":0}')).toEqual(emptyProgress());
    expect(parseProgress('[]')).toEqual(emptyProgress());
  });

  it('round trips', () => {
    const p = applyAnswer(emptyProgress(), miss, 't1');
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });
});
