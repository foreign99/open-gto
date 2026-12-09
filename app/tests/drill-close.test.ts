import type { PreflopDataset } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  drillChartsFromDataset,
  gradeAnswer,
  gradeCard,
  nextCard,
  summarise,
} from '../src/lib/drill';

const charts = drillChartsFromDataset(cash6Max as unknown as PreflopDataset);
const btn3 = chartsFor(charts, 'BTN', 3)[0];

/** The card for one hand of the 3bb button chart, dealt through the same path as a session. */
function cardFor(hand: string) {
  const session = buildReviewSession([{ seat: 'BTN', openSizeBb: 3, hand }], charts, 1);
  return nextCard(session)!;
}

describe('grading a close decision', () => {
  it('never grades the less frequent action below fine', () => {
    expect(gradeAnswer(0, 'raise', 100, true)).toBe('fine');
    expect(gradeAnswer(100, 'fold', 0, true)).toBe('fine');
    expect(gradeAnswer(10, 'raise', 90, true)).toBe('fine');
  });

  it('keeps best for the more frequent action and leaves clear hands graded as before', () => {
    expect(gradeAnswer(0, 'fold', 100, true)).toBe('best');
    expect(gradeAnswer(0, 'raise', 100)).toBe('mistake');
    expect(gradeAnswer(10, 'raise', 90)).toBe('rarely');
    expect(gradeAnswer(30, 'raise', 70, true)).toBe('fine');
  });
});

describe('drill cards from the solved charts', () => {
  it('carry the close flag of the chart', () => {
    expect(btn3.closeHands).toContain('65s');
    expect(btn3.closeHands).not.toContain('AA');
    expect(cardFor('65s').isClose).toBe(true);
    expect(cardFor('AA').isClose).toBe(false);
  });

  it('grade the near-tie 65s at 3bb as fine when raised, though the chart folds it 100%', () => {
    const card = cardFor('65s');
    expect(card.raisePct).toBe(0);
    expect(gradeCard(card, 'fold')).toBe('best');
    expect(gradeCard(card, 'raise')).toBe('fine');
  });

  it('still grade a clear fold as a mistake when raised', () => {
    const card = cardFor('72o');
    expect(card.isClose).toBe(false);
    expect(gradeCard(card, 'raise')).toBe('mistake');
  });

  it('count the other action on a close hand as right, with no second look', () => {
    const session = buildReviewSession(
      [
        { seat: 'BTN', openSizeBb: 3, hand: '65s' },
        { seat: 'BTN', openSizeBb: 3, hand: '72o' },
      ],
      charts,
      7,
    );
    let current = session;
    for (let i = 0; i < 2; i++) {
      const card = nextCard(current)!;
      current = answer(current, card.id, 'raise');
    }
    const summary = summarise(current);
    expect(summary.counts).toMatchObject({ fine: 1, mistake: 1 });
    expect(summary.missed.map((m) => m.card.hand)).toEqual(['72o']);
  });

  it('are dealt from a normal session without error', () => {
    expect(buildSession([btn3], 3).cards.every((card) => typeof card.isClose === 'boolean')).toBe(true);
  });
});
