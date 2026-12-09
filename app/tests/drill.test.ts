import type { PreflopDataset } from '@schema/preflop.types';
import { ALL_CANONICAL_HANDS, getComboCount } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import { classifyOpen } from '../src/lib/charts';
import {
  answer,
  answerFrequency,
  assignSuits,
  bestAnswer,
  buildReviewSession,
  buildSession,
  chartsFor,
  describeRaiseFrequency,
  drillChartsFromDataset,
  gradeAnswer,
  isCorrect,
  isFinished,
  isInteresting,
  makeRng,
  nextCard,
  playersToAct,
  sessionStatus,
  summarise,
  type DrillChart,
  type OpenAnswer,
  type AnyOpeningSeat,
  type Session,
} from '../src/lib/drill';

const allCharts = drillChartsFromDataset(cash6Max as unknown as PreflopDataset);

/** A chart with the given raise percentage for each of the 169 hands. */
function makeChart(
  seat: AnyOpeningSeat,
  pctFor: (hand: string, index: number) => number,
  openSizeBb = 2.5,
): DrillChart {
  const raisePct: Record<string, number> = {};
  ALL_CANONICAL_HANDS.forEach((hand, index) => {
    raisePct[hand] = pctFor(hand, index);
  });
  return { seat, openSizeBb, raiseLabel: `Raise to ${openSizeBb}bb`, raisePct };
}

/** Only clear hands: every miss is a 'mistake'. */
const clearChart = makeChart('CO', (_hand, index) => (index % 2 === 0 ? 100 : 0));

/** The answer that is worst for this card's frequency. */
function wrongAnswerFor(raisePct: number): OpenAnswer {
  return raisePct >= 50 ? 'fold' : 'raise';
}

function playAll(session: Session, choose: (raisePct: number) => OpenAnswer): Session {
  let current = session;
  let guard = 0;
  for (let card = nextCard(current); card; card = nextCard(current)) {
    current = answer(current, card.id, choose(card.raisePct));
    if (++guard > 500) throw new Error('session did not finish');
  }
  return current;
}

describe('gradeAnswer', () => {
  it('grades a raise by the raise frequency', () => {
    expect(gradeAnswer(100, 'raise')).toBe('best');
    expect(gradeAnswer(50, 'raise')).toBe('best');
    expect(gradeAnswer(49.9, 'raise')).toBe('fine');
    expect(gradeAnswer(25, 'raise')).toBe('fine');
    expect(gradeAnswer(24.9, 'raise')).toBe('rarely');
    expect(gradeAnswer(5, 'raise')).toBe('rarely');
    expect(gradeAnswer(4.9, 'raise')).toBe('mistake');
    expect(gradeAnswer(0, 'raise')).toBe('mistake');
  });

  it('grades a fold by the fold frequency (100 minus raise)', () => {
    expect(gradeAnswer(0, 'fold')).toBe('best');
    expect(gradeAnswer(50, 'fold')).toBe('best');
    expect(gradeAnswer(50.1, 'fold')).toBe('fine');
    expect(gradeAnswer(75, 'fold')).toBe('fine');
    expect(gradeAnswer(75.1, 'fold')).toBe('rarely');
    expect(gradeAnswer(95, 'fold')).toBe('rarely');
    expect(gradeAnswer(95.1, 'fold')).toBe('mistake');
    expect(gradeAnswer(100, 'fold')).toBe('mistake');
  });

  it('calls either choice best when the hand is exactly even', () => {
    expect(gradeAnswer(50, 'raise')).toBe('best');
    expect(gradeAnswer(50, 'fold')).toBe('best');
  });

  it('clamps out of range input', () => {
    expect(gradeAnswer(120, 'raise')).toBe('best');
    expect(gradeAnswer(-5, 'raise')).toBe('mistake');
  });
});

describe('answer helpers', () => {
  it('picks the more frequent action and its frequency', () => {
    expect(bestAnswer(60)).toBe('raise');
    expect(bestAnswer(49.9)).toBe('fold');
    expect(bestAnswer(50)).toBe('raise');
    expect(answerFrequency(30, 'raise')).toBe(30);
    expect(answerFrequency(30, 'fold')).toBe(70);
  });

  it('counts best and fine as right, rarely and mistake as wrong', () => {
    expect(isCorrect('best')).toBe(true);
    expect(isCorrect('fine')).toBe(true);
    expect(isCorrect('rarely')).toBe(false);
    expect(isCorrect('mistake')).toBe(false);
  });

  it('puts the raise frequency in words and numbers', () => {
    const say = describeRaiseFrequency;
    const lead = 'The solver';
    expect(say(3)).toBe(`${lead} almost never raises this hand (3%).`);
    expect(say(5)).toBe(`${lead} almost never raises this hand (5%).`);
    expect(say(12)).toBe(`${lead} raises this hand about one time in ten (12%).`);
    expect(say(24.9)).toBe(`${lead} raises this hand about one time in four (24.9%).`);
    expect(say(25)).toBe(`${lead} raises this hand about one time in four (25%).`);
    expect(say(40)).toBe(`${lead} raises this hand about two times in five (40%).`);
    expect(say(49.9)).toBe(`${lead} raises this hand about half the time (49.9%).`);
    expect(say(50)).toBe(`${lead} raises this hand about half the time (50%).`);
    expect(say(75)).toBe(`${lead} raises this hand about three times in four (75%).`);
    expect(say(95)).toBe(`${lead} raises this hand almost every time (95%).`);
    expect(say(97)).toBe(`${lead} raises this hand almost every time (97%).`);
    expect(say(100)).toBe(`${lead} raises this hand every time (100%).`);
    expect(say(0)).toBe(`${lead} never raises this hand (0%).`);
  });

  it('counts the players still to act', () => {
    expect(playersToAct('UTG')).toBe(5);
    expect(playersToAct('BTN')).toBe(2);
    expect(playersToAct('SB')).toBe(1);
  });
});

describe('assignSuits', () => {
  it('gives valid suits for all 169 hands and many seeds', () => {
    const rng = makeRng(7);
    for (const hand of ALL_CANONICAL_HANDS) {
      for (let i = 0; i < 20; i++) {
        const [a, b] = assignSuits(hand, rng);
        expect(a.rank).toBe(hand[0]);
        expect(b.rank).toBe(hand[1]);
        if (hand.endsWith('s')) expect(a.suit).toBe(b.suit);
        else expect(a.suit).not.toBe(b.suit);
      }
    }
  });

  it('uses all four suits over time', () => {
    const rng = makeRng(1);
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(assignSuits('AKs', rng)[0].suit);
    expect(seen.size).toBe(4);
  });
});

describe('drillChartsFromDataset and chartsFor', () => {
  it('reads the 15 opening charts and filters by seat and size', () => {
    expect(allCharts).toHaveLength(15);
    expect(chartsFor(allCharts, 'all', 2.5)).toHaveLength(5);
    expect(chartsFor(allCharts, 'BTN', 3).map((c) => c.seat)).toEqual(['BTN']);
    expect(chartsFor(allCharts, 'BTN', 4)).toEqual([]);
  });
});

describe('buildSession', () => {
  const charts = chartsFor(allCharts, 'all', 2.5);

  it('is deterministic for a seed and differs between seeds', () => {
    expect(buildSession(charts, 42)).toEqual(buildSession(charts, 42));
    const ids = (seed: number) => buildSession(charts, seed).cards.map((c) => c.id);
    expect(ids(1)).not.toEqual(ids(2));
  });

  it('deals 20 hands, queued once each, with no hand class twice', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const session = buildSession(charts, seed);
      expect(session.cards).toHaveLength(20);
      expect(session.queue.map((q) => q.cardId)).toEqual(session.cards.map((c) => c.id));
      expect(new Set(session.cards.map((c) => c.hand)).size).toBe(20);
    }
  });

  it('honours a different size and stops when a chart has too few hands', () => {
    expect(buildSession(charts, 3, 12).cards).toHaveLength(12);
    const tiny = makeChart('UTG', (_h, i) => (i < 5 ? 100 : -1));
    const small = { ...tiny, raisePct: Object.fromEntries(Object.entries(tiny.raisePct).slice(0, 7)) };
    expect(buildSession([small], 3).cards).toHaveLength(7);
    expect(buildSession([], 3).cards).toHaveLength(0);
  });

  it('copies chart values into each card and keeps the card legal', () => {
    for (const card of buildSession(charts, 9).cards) {
      const chart = charts.find((c) => c.seat === card.seat);
      expect(card.raisePct).toBe(chart?.raisePct[card.hand]);
      expect(card.openSizeBb).toBe(2.5);
      const [a, b] = card.faces;
      expect(a.rank).toBe(card.hand[0]);
      expect(b.rank).toBe(card.hand[1]);
      if (card.hand.endsWith('s')) expect(a.suit).toBe(b.suit);
      else expect(a.suit).not.toBe(b.suit);
    }
  });

  it('always includes at least 4 clear raises and 4 clear folds, on every chart', () => {
    for (const chart of allCharts) {
      for (let seed = 1; seed <= 40; seed++) {
        const states = buildSession([chart], seed).cards.map((c) => classifyOpen(c.raisePct));
        expect(states.filter((s) => s === 'always').length).toBeGreaterThanOrEqual(4);
        expect(states.filter((s) => s === 'never').length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('over-represents mixed hands compared with their share of combinations', () => {
    for (const chart of allCharts) {
      let combos = 0;
      let interestingCombos = 0;
      for (const [hand, pct] of Object.entries(chart.raisePct)) {
        combos += getComboCount(hand);
        if (isInteresting(pct)) interestingCombos += getComboCount(hand);
      }
      if (interestingCombos === 0) continue; // a chart with no mixed hands has none to favour
      const baseShare = interestingCombos / combos;
      let interesting = 0;
      let dealt = 0;
      for (let seed = 1; seed <= 200; seed++) {
        for (const card of buildSession([chart], seed).cards) {
          dealt++;
          if (isInteresting(card.raisePct)) interesting++;
        }
      }
      // The 40% clear-case floor holds the share down, so compare with the chart's share.
      expect(interesting / dealt).toBeGreaterThan(baseShare);
    }
  });

  it('deals edge hands more than their combinations alone would', () => {
    // Every hand is clear. Only the boundary between raise and fold differs.
    const chart = makeChart('BTN', (hand) => (hand.startsWith('A') || hand.startsWith('K') ? 100 : 0));
    const grid = ALL_CANONICAL_HANDS;
    const isEdge = (hand: string): boolean => {
      const i = grid.indexOf(hand);
      return [i - 13, i + 13, i % 13 ? i - 1 : -1, i % 13 < 12 ? i + 1 : -1]
        .filter((j) => j >= 0 && j < 169)
        .some((j) => classifyOpen(chart.raisePct[grid[j]]) !== classifyOpen(chart.raisePct[hand]));
    };
    let edgeDealt = 0;
    let dealt = 0;
    let edgeCombos = 0;
    let combos = 0;
    for (const hand of grid) {
      combos += getComboCount(hand);
      if (isEdge(hand)) edgeCombos += getComboCount(hand);
    }
    for (let seed = 1; seed <= 200; seed++) {
      for (const card of buildSession([chart], seed).cards) {
        dealt++;
        if (isEdge(card.hand)) edgeDealt++;
      }
    }
    expect(edgeDealt / dealt).toBeGreaterThan(edgeCombos / combos);
  });

  it('falls back to plain combination weights when nothing is mixed', () => {
    const session = buildSession([clearChart], 5);
    expect(session.cards).toHaveLength(20);
    expect(session.cards.every((c) => !isInteresting(c.raisePct))).toBe(true);
  });

  it('fills the session when a chart has fewer than 4 clear raises', () => {
    const chart = makeChart('UTG', (_h, i) => (i < 2 ? 100 : i % 2 ? 0 : 50));
    const states = buildSession([chart], 11).cards.map((c) => classifyOpen(c.raisePct));
    expect(states).toHaveLength(20);
    expect(states.filter((s) => s === 'always')).toHaveLength(2);
  });

  it('mixes seats in all-seats mode, each card stating its seat', () => {
    const counts: Record<string, number> = {};
    for (let seed = 1; seed <= 50; seed++) {
      const seats = new Set<string>();
      for (const card of buildSession(charts, seed).cards) {
        seats.add(card.seat);
        counts[card.seat] = (counts[card.seat] ?? 0) + 1;
      }
      expect(seats.size).toBeGreaterThanOrEqual(4);
    }
    expect(Object.keys(counts).sort()).toEqual(['BTN', 'CO', 'HJ', 'SB', 'UTG']);
    for (const total of Object.values(counts)) expect(total).toBeGreaterThan(50 * 20 * 0.1);
  });

  it('deals one seat only in single-seat mode', () => {
    const session = buildSession(chartsFor(allCharts, 'SB', 3), 4);
    expect(new Set(session.cards.map((c) => c.seat))).toEqual(new Set(['SB']));
    expect(session.cards[0].raiseLabel).toBe('Raise to 3.5bb');
  });
});

describe('re-queue', () => {
  const base = () => buildSession([clearChart], 21);

  it('puts a missed card back 3 to 5 cards later, whatever the seed', () => {
    const positions = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const session = buildSession([clearChart], seed);
      const first = nextCard(session)!;
      const after = answer(session, first.id, wrongAnswerFor(first.raisePct));
      const index = after.queue.findIndex((q) => q.cardId === first.id);
      // queue[0] is the next card (1 later), so "3 later" is index 2 and "5 later" index 4.
      expect(index).toBeGreaterThanOrEqual(2);
      expect(index).toBeLessThanOrEqual(4);
      expect(after.queue[index].attemptNo).toBe(2);
      expect(after.queue).toHaveLength(20);
      positions.add(index);
    }
    expect(positions.size).toBe(3);
  });

  it('does not put back a correct answer', () => {
    const session = base();
    const first = nextCard(session)!;
    const after = answer(session, first.id, bestAnswer(first.raisePct));
    expect(after.queue).toHaveLength(19);
    expect(after.queue.some((q) => q.cardId === first.id)).toBe(false);
  });

  it('counts fine as right: no re-queue', () => {
    const chart = makeChart('CO', () => 30);
    const session = buildSession([chart], 2);
    const first = nextCard(session)!;
    // Raise is 30%: fine.
    expect(answer(session, first.id, 'raise').queue).toHaveLength(19);
    // Fold is 70%: best.
    expect(answer(session, first.id, 'fold').queue).toHaveLength(19);
  });

  it('re-queues rarely as well as mistake', () => {
    const chart = makeChart('CO', () => 10);
    const session = buildSession([chart], 2);
    const first = nextCard(session)!;
    expect(gradeAnswer(10, 'raise')).toBe('rarely');
    expect(answer(session, first.id, 'raise').queue).toHaveLength(20);
  });

  it('asks a card again once only: all wrong gives 20 plus the misses', () => {
    const finished = playAll(base(), wrongAnswerFor);
    expect(isFinished(finished)).toBe(true);
    expect(finished.attempts).toHaveLength(40);
    expect(finished.attempts.filter((a) => a.attemptNo === 2)).toHaveLength(20);
  });

  it('is deterministic, and the repeat comes back in the same session', () => {
    const run = () => playAll(base(), wrongAnswerFor).attempts.map((a) => `${a.card.id}#${a.attemptNo}`);
    expect(run()).toEqual(run());
    const finished = playAll(base(), wrongAnswerFor);
    const ids = finished.attempts.filter((a) => a.attemptNo === 2).map((a) => a.card.id);
    expect(new Set(ids).size).toBe(20);
  });

  it('puts the card at the end when fewer than 3 cards remain', () => {
    let session = buildSession([clearChart], 8, 3);
    const first = nextCard(session)!;
    session = answer(session, first.id, wrongAnswerFor(first.raisePct));
    expect(session.queue).toHaveLength(3);
    expect(session.queue[2].cardId).toBe(first.id);
  });

  it('ignores an answer for a card that is not the one being asked', () => {
    const session = base();
    expect(answer(session, 'nope', 'raise')).toBe(session);
    expect(answer(session, session.cards[1].id, 'raise')).toBe(session);
  });

  it('does not change the session it is given', () => {
    const session = base();
    const copy = structuredClone(session);
    answer(session, nextCard(session)!.id, 'raise');
    expect(session).toEqual(copy);
  });
});

describe('summary and accuracy', () => {
  it('counts first attempts only', () => {
    let session = buildSession([clearChart], 33);
    const missedCard = nextCard(session)!;
    session = answer(session, missedCard.id, wrongAnswerFor(missedCard.raisePct));
    // Answer everything else right, including the second look at the missed card.
    session = playAll(session, bestAnswer);
    const summary = summarise(session);
    expect(summary.firstAttempts).toBe(20);
    expect(summary.correct).toBe(19);
    expect(summary.accuracyPct).toBe(95);
    expect(summary.counts).toEqual({ best: 19, fine: 0, rarely: 0, mistake: 1 });
    expect(summary.missed).toHaveLength(1);
    expect(summary.missed[0]).toMatchObject({
      grade: 'mistake',
      bestAnswer: bestAnswer(missedCard.raisePct),
      retryGrade: 'best',
    });
    expect(summary.missed[0].card.id).toBe(missedCard.id);
  });

  it('reports no accuracy before any answer and tracks progress', () => {
    const session = buildSession([clearChart], 1);
    expect(summarise(session).accuracyPct).toBeNull();
    expect(sessionStatus(session)).toEqual({ done: 0, total: 20, retry: false });
    const first = nextCard(session)!;
    const next = answer(session, first.id, bestAnswer(first.raisePct));
    expect(sessionStatus(next).done).toBe(1);
  });

  it('leaves the second look out of accuracy even when it is wrong again', () => {
    const finished = playAll(buildSession([clearChart], 5), wrongAnswerFor);
    const summary = summarise(finished);
    expect(summary.firstAttempts).toBe(20);
    expect(summary.accuracyPct).toBe(0);
    expect(summary.missed.every((m) => m.retryGrade === 'mistake')).toBe(true);
  });
});

describe('buildReviewSession', () => {
  it('builds from review hands, skipping missing charts and duplicates', () => {
    const targets = [
      { seat: 'CO' as const, openSizeBb: 2.5, hand: 'KTo' },
      { seat: 'CO' as const, openSizeBb: 2.5, hand: 'KTo' },
      { seat: 'UTG' as const, openSizeBb: 2.5, hand: 'J9s' },
      { seat: 'UTG' as const, openSizeBb: 4, hand: 'AA' },
      { seat: 'BB' as const, openSizeBb: 2.5, hand: 'AA' },
    ];
    const session = buildReviewSession(targets, allCharts, 6);
    expect(session.cards.map((c) => c.id).sort()).toEqual(['CO@2.5:KTo', 'UTG@2.5:J9s']);
    expect(buildReviewSession(targets, allCharts, 6)).toEqual(session);
  });

  it('keeps at most one session of hands', () => {
    const targets = ALL_CANONICAL_HANDS.slice(0, 40).map((hand) => ({
      seat: 'BTN' as const,
      openSizeBb: 2.5,
      hand,
    }));
    expect(buildReviewSession(targets, allCharts, 1).cards).toHaveLength(20);
  });
});
