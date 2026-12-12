import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/lib/drill';
import type { DrillSpot, SpotAction, SpotHand } from '../src/lib/drill-spot';
import {
  accuracyPct,
  bestValueAction,
  dealPool,
  dealWeight,
  gradeSpotAnswer,
  LEARNED_STREAK,
  newSession,
  pickHand,
  recordVerdict,
  verdictTitle,
} from '../src/lib/drill-spot-play';
import { SPOT_LEARNED_KEY, parseLearned } from '../src/lib/drill-spot-store';
import { resolveHash, routeHref, spotDrillParam, parseSpotDrillParam } from '../src/shell/routes';

function hand(
  name: string,
  shares: Partial<Record<SpotAction, number>>,
  ev: Partial<Record<SpotAction, number>> | null,
  extra: Partial<SpotHand> = {},
): SpotHand {
  const combos = name.length === 2 ? 6 : name.endsWith('s') ? 4 : 12;
  return { hand: name, combos, reach: 1, shares, ev, close: false, ...extra };
}

describe('grading', () => {
  const split = hand('AJs', { fold: 0, call: 40, raise: 60 }, { fold: 0, call: 1.7, raise: 1.9 });

  it('calls the most played action best', () => {
    expect(gradeSpotAnswer(split, 'raise')).toMatchObject({ outcome: 'best', keepsStreak: true, chosenPct: 60 });
  });

  it('calls another action fine when the solver plays it at least 5% of the time, and keeps the streak', () => {
    const verdict = gradeSpotAnswer(split, 'call');
    expect(verdict).toMatchObject({ outcome: 'fine', keepsStreak: true, chosenPct: 40 });
    const edge = hand('K9s', { fold: 0, call: 5, raise: 95 }, { fold: 0, call: 0.3, raise: 0.9 });
    expect(gradeSpotAnswer(edge, 'call').outcome).toBe('fine');
  });

  it('calls an action under 5% a miss and breaks the streak', () => {
    const rare = hand('K9s', { fold: 0, call: 4.9, raise: 95.1 }, { fold: 0, call: 0.3, raise: 0.9 });
    const verdict = gradeSpotAnswer(rare, 'call');
    expect(verdict.keepsStreak).toBe(false);
    expect(verdict.outcome).toBe('mistake');
  });

  it('words a miss that costs under 0.05bb as a small miss and a bigger one as a mistake', () => {
    const near = hand('T9s', { fold: 100, call: 0, raise: 0 }, { fold: 0, call: -0.02, raise: -0.04 });
    expect(gradeSpotAnswer(near, 'raise')).toMatchObject({ outcome: 'small-miss', keepsStreak: false });
    expect(gradeSpotAnswer(near, 'raise').costBb).toBeCloseTo(0.04, 5);
    const far = hand('72o', { fold: 100, call: 0, raise: 0 }, { fold: 0, call: -0.4, raise: -0.8 });
    expect(gradeSpotAnswer(far, 'raise')).toMatchObject({ outcome: 'mistake', keepsStreak: false });
    // Exactly 0.05bb is a mistake: the small miss is strictly under.
    const edge = hand('62o', { fold: 100 }, { fold: 0, raise: -0.05 });
    expect(gradeSpotAnswer(edge, 'raise').outcome).toBe('mistake');
  });

  it('breaks a tie between actions toward the less aggressive one', () => {
    const tie = hand('A5s', { fold: 0, call: 50, raise: 50 }, { fold: 0, call: 1, raise: 1 });
    expect(gradeSpotAnswer(tie, 'call').outcome).toBe('best');
    expect(gradeSpotAnswer(tie, 'raise').outcome).toBe('fine');
    expect(bestValueAction(tie)).toBe('call');
  });

  it('grades on frequency alone, with no value, when the chart has none', () => {
    const bare = hand('Q7o', { fold: 98, raise: 2 }, null);
    const verdict = gradeSpotAnswer(bare, 'raise');
    expect(verdict).toMatchObject({ outcome: 'mistake', costBb: null, bestValueAction: null });
    expect(gradeSpotAnswer(bare, 'fold').outcome).toBe('best');
  });

  it('words the verdict', () => {
    const name = (action: SpotAction) => ({ fold: 'Fold', call: 'Call', raise: 'Three-bet', allin: 'All-in' })[action];
    expect(verdictTitle(gradeSpotAnswer(split, 'raise'), name)).toBe('Best play.');
    expect(verdictTitle(gradeSpotAnswer(split, 'call'), name)).toBe('Fine. The solver also plays call here 40% of the time.');
    expect(verdictTitle(gradeSpotAnswer(split, 'fold'), name)).toBe('Mistake. Three-bet is the play.');
    const near = hand('T9s', { fold: 100 }, { fold: 0, raise: -0.04 });
    expect(verdictTitle(gradeSpotAnswer(near, 'raise'), name)).toBe('Small miss. Fold is the play.');
  });
});

describe('dealing', () => {
  const pair = hand('AA', { raise: 100 }, null);
  const suited = hand('AKs', { raise: 100 }, null);
  const offsuit = hand('AKo', { raise: 100 }, null);

  it('weights a hand by its combos, 6 for a pair, 4 suited, 12 offsuit', () => {
    expect([pair, suited, offsuit].map(dealWeight)).toEqual([6, 4, 12]);
  });

  it('weights a hand by how often it reaches the spot as well', () => {
    expect(dealWeight({ combos: 12, reach: 0.25 })).toBe(3);
  });

  it('deals hands in proportion to their combos', () => {
    const rng = makeRng(12345);
    const counts: Record<string, number> = { AA: 0, AKs: 0, AKo: 0 };
    const draws = 22000;
    for (let i = 0; i < draws; i++) counts[pickHand([pair, suited, offsuit], null, rng).hand]++;
    expect(counts.AA / draws).toBeCloseTo(6 / 22, 1);
    expect(counts.AKs / draws).toBeCloseTo(4 / 22, 1);
    expect(counts.AKo / draws).toBeCloseTo(12 / 22, 1);
  });

  it('never deals the hand it just dealt when there is another', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 200; i++) expect(pickHand([pair, suited, offsuit], 'AKo', rng).hand).not.toBe('AKo');
    expect(pickHand([pair], 'AA', rng).hand).toBe('AA');
  });

  const spot = {
    hands: {
      AA: pair,
      AKs: { ...suited, close: true },
      AKo: offsuit,
    },
  } as unknown as DrillSpot;

  it('draws from all hands, from the close decisions, or from the missed hands', () => {
    expect(dealPool(spot, 'all', new Set()).map((h) => h.hand)).toEqual(['AA', 'AKs', 'AKo']);
    expect(dealPool(spot, 'close', new Set()).map((h) => h.hand)).toEqual(['AKs']);
    expect(dealPool(spot, 'missed', new Set(['AKo', 'AA'])).map((h) => h.hand)).toEqual(['AA', 'AKo']);
  });

  it('falls back to all hands when a mode has none', () => {
    expect(dealPool(spot, 'missed', new Set())).toHaveLength(3);
    const noClose = { hands: { AA: pair } } as unknown as DrillSpot;
    expect(dealPool(noClose, 'close', new Set())).toHaveLength(1);
  });
});

describe('the session', () => {
  const best = gradeSpotAnswer(hand('AA', { raise: 100 }, null), 'raise');
  const fine = gradeSpotAnswer(hand('AJs', { call: 40, raise: 60 }, null), 'call');
  const miss = gradeSpotAnswer(hand('72o', { fold: 100 }, null), 'raise');

  it('counts a streak that a miss breaks, and accuracy over all answers', () => {
    let session = newSession();
    session = recordVerdict(session, 'AA', best);
    session = recordVerdict(session, 'AJs', fine);
    expect(session).toMatchObject({ streak: 2, count: 2, right: 2 });
    session = recordVerdict(session, '72o', miss);
    expect(session).toMatchObject({ streak: 0, count: 3, right: 2 });
    expect(accuracyPct(session)).toBe(67);
    expect(accuracyPct(newSession())).toBe(0);
  });

  it('marks each hand by its latest answer', () => {
    let session = recordVerdict(newSession(), 'AA', best);
    session = recordVerdict(session, 'AJs', fine);
    session = recordVerdict(session, '72o', miss);
    expect(session.marks).toEqual({ AA: 'good', AJs: 'ok', '72o': 'bad' });
    session = recordVerdict(session, '72o', gradeSpotAnswer(hand('72o', { fold: 100 }, null), 'fold'));
    expect(session.marks['72o']).toBe('good');
  });

  it('lists a missed hand once, and drops it when it is answered well', () => {
    let session = recordVerdict(newSession(), '72o', miss);
    session = recordVerdict(session, '72o', miss);
    expect(session.missed).toEqual(['72o']);
    session = recordVerdict(session, '83o', miss);
    expect(session.missed).toEqual(['72o', '83o']);
    session = recordVerdict(session, '72o', gradeSpotAnswer(hand('72o', { fold: 100 }, null), 'fold'));
    expect(session.missed).toEqual(['83o']);
  });

  it('marks the spot learned at 20 in a row, and not before', () => {
    let session = newSession();
    for (let i = 0; i < LEARNED_STREAK - 1; i++) session = recordVerdict(session, 'AA', best);
    expect(session.learned).toBe(false);
    session = recordVerdict(session, 'AA', best);
    expect(session.learned).toBe(true);
    session = recordVerdict(session, '72o', miss);
    expect(session.streak).toBe(0);
    expect(session.learned).toBe(true);
  });

  it('does not count a miss toward the streak that was almost there', () => {
    let session = newSession();
    for (let i = 0; i < 19; i++) session = recordVerdict(session, 'AA', best);
    session = recordVerdict(session, '72o', miss);
    for (let i = 0; i < 19; i++) session = recordVerdict(session, 'AA', best);
    expect(session.learned).toBe(false);
  });
});

describe('the learned flag and the address', () => {
  it('reads only a list of short strings', () => {
    expect(SPOT_LEARNED_KEY).toBe('opengto.spotLearned.v1');
    expect(parseLearned(null)).toEqual([]);
    expect(parseLearned('not json')).toEqual([]);
    expect(parseLearned('{"a":1}')).toEqual([]);
    expect(parseLearned('["a",3,"b",""]')).toEqual(['a', 'b']);
  });

  it('opens a spot at #/practice/spot/<chart id>', () => {
    const id = 'cash-100bb-9max-utg+1-open';
    expect(spotDrillParam(id)).toBe(`spot/${id}`);
    expect(parseSpotDrillParam(`spot/${id}`)).toBe(id);
    expect(parseSpotDrillParam('raise/abc')).toBeUndefined();
    expect(resolveHash(routeHref('/practice', spotDrillParam(id)), null)).toEqual({ path: '/practice', param: `spot/${id}` });
    expect(resolveHash('#/practice/spot/', null).path).not.toBe('/practice/spot');
    expect(resolveHash('#/practice/spot/bad id!', null)).toMatchObject({ path: '/practice', redirectTo: '/practice' });
  });
});
