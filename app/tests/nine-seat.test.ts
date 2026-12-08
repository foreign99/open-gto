import {
  ALL_CANONICAL_HANDS,
  getOpeningSeatsForFormat,
  OPENING_SEATS_9MAX,
  type PreflopDataset,
} from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import { findOpenChart, listOpenSizes, loadOpeningDataset } from '../src/lib/charts';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  drillChartsFromDataset,
  drillSeats,
  nextCard,
  playersToAct,
  summarise,
  type Session,
} from '../src/lib/drill';
import { explainHand, explainSeat } from '../src/lib/explain';
import { learnFormat, parseLearnPrefs } from '../src/lib/learn-prefs';
import { getSeatInfo, openingSeats, seatPhrase } from '../src/lib/preflop';
import {
  applyAnswer,
  bucketKey,
  emptyProgress,
  parseProgress,
  parseSetup,
  reviewForFormat,
  seatAccuracy,
  setupFormat,
  type AnswerRecord,
} from '../src/lib/progress';
import { raiseSizeText, SEAT_INFO, toActText } from '../src/components/drill/seat-info';

const BEHIND_9MAX = { UTG: 8, 'UTG+1': 7, 'UTG+2': 6, LJ: 5, HJ: 4, CO: 3, BTN: 2, SB: 1, BB: 0 };

async function nineSeatDataset(): Promise<PreflopDataset> {
  return loadOpeningDataset('9max');
}

describe('opening seats by format', () => {
  it('lists the eight nine-seat opening seats in order of action', () => {
    expect(OPENING_SEATS_9MAX).toEqual(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB']);
    expect(getOpeningSeatsForFormat('9max')).toBe(OPENING_SEATS_9MAX);
    expect(openingSeats('9max')).toEqual(OPENING_SEATS_9MAX);
    expect(openingSeats()).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
    expect(drillSeats('9max')).toEqual(OPENING_SEATS_9MAX);
    expect(drillSeats()).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
  });
});

describe('seat info', () => {
  it('names every nine-seat opening seat with a label and a gloss', () => {
    for (const seat of OPENING_SEATS_9MAX) {
      const info = getSeatInfo(seat, '9max');
      expect(info.seat).toBe(seat);
      expect(info.label).toBe(`${seat} (${info.name})`);
      expect(info.gloss.length).toBeGreaterThan(20);
    }
    expect(getSeatInfo('UTG+1', '9max').name).toBe('under the gun plus one');
    expect(getSeatInfo('UTG+2', '9max').label).toBe('UTG+2 (under the gun plus two)');
    expect(getSeatInfo('LJ', '9max').label).toBe('LJ (lojack)');
  });

  it('counts the players still to act per format in the gloss', () => {
    expect(getSeatInfo('UTG').gloss).toContain('Five players');
    expect(getSeatInfo('UTG', '9max').gloss).toContain('Eight players');
    expect(getSeatInfo('UTG+1', '9max').gloss).toContain('Seven players');
    expect(getSeatInfo('UTG+2', '9max').gloss).toContain('Six players');
    expect(getSeatInfo('LJ', '9max').gloss).toContain('Five players');
    expect(getSeatInfo('HJ', '9max').gloss).toBe(getSeatInfo('HJ').gloss);
  });

  it('reads well after "From"', () => {
    expect(`From ${seatPhrase('UTG+1')} you raise`).toBe('From under the gun plus one you raise');
    expect(seatPhrase('UTG+2')).toBe('under the gun plus two');
    expect(seatPhrase('LJ')).toBe('the lojack');
    expect(seatPhrase('CO')).toBe('the cutoff');
  });

  it('has drill names and player counts for the new seats', () => {
    for (const seat of OPENING_SEATS_9MAX) expect(SEAT_INFO[seat].name.length).toBeGreaterThan(0);
    expect(toActText('UTG', '9max')).toBe('8 players still to act');
    expect(toActText('UTG')).toBe('5 players still to act');
    expect(toActText('SB', '9max')).toBe('1 player still to act');
  });

  it('words the raise size the same way whichever label the chart carries', () => {
    expect(raiseSizeText('Raise to 2.5bb')).toBe('to 2.5bb');
    expect(raiseSizeText('Open 2.5bb')).toBe('to 2.5bb');
    expect(raiseSizeText('Raise 3bb')).toBe('to 3bb');
    expect(raiseSizeText('All in')).toBe('All in');
  });
});

describe('playersToAct', () => {
  it('counts players behind in both formats', () => {
    expect(playersToAct('UTG')).toBe(5);
    expect(playersToAct('BTN')).toBe(2);
    expect(playersToAct('BB')).toBe(0);
    for (const [seat, behind] of Object.entries(BEHIND_9MAX)) {
      expect(playersToAct(seat as keyof typeof BEHIND_9MAX, '9max'), seat).toBe(behind);
    }
  });
});

describe('nine-seat dataset', () => {
  it('loads and has an opening chart for every opening seat', async () => {
    const dataset = await nineSeatDataset();
    expect(dataset.format).toBe('9max');
    for (const seat of OPENING_SEATS_9MAX) {
      const sizes = listOpenSizes(dataset, seat);
      expect(sizes.length, seat).toBeGreaterThan(0);
      for (const size of sizes) expect(findOpenChart(dataset, seat, size), seat).toBeDefined();
    }
  });

  it('still loads the six-seat dataset by default', async () => {
    expect((await loadOpeningDataset()).format).toBe('6max');
    expect((await loadOpeningDataset('6max')).format).toBe('6max');
  });

  it('turns only opening charts of the dataset format into drill charts', async () => {
    const dataset = await nineSeatDataset();
    const charts = drillChartsFromDataset(dataset);
    expect(new Set(charts.map((c) => c.seat))).toEqual(new Set(OPENING_SEATS_9MAX));
    expect(charts.every((c) => c.format === '9max')).toBe(true);
    const six = drillChartsFromDataset(cash6Max as unknown as PreflopDataset);
    expect(six.every((c) => c.format === '6max')).toBe(true);
  });
});

describe('nine-seat drill session', () => {
  it('deals the same cards for the same seed and carries the format', async () => {
    const charts = drillChartsFromDataset(await nineSeatDataset());
    const pick = chartsFor(charts, 'all', 2.5, '9max');
    expect(pick).toHaveLength(OPENING_SEATS_9MAX.length);
    const a = buildSession(pick, 42);
    const b = buildSession(pick, 42);
    expect(a.cards).toEqual(b.cards);
    expect(a.cards).toHaveLength(20);
    expect(new Set(a.cards.map((c) => c.id)).size).toBe(20);
    expect(a.cards.every((c) => c.format === '9max' && c.id.startsWith('9max:'))).toBe(true);
    expect(new Set(a.cards.map((c) => c.seat)).size).toBeGreaterThan(4);
  });

  it('filters by format and seat', async () => {
    const nine = drillChartsFromDataset(await nineSeatDataset());
    const six = drillChartsFromDataset(cash6Max as unknown as PreflopDataset);
    const both = [...six, ...nine];
    expect(chartsFor(both, 'UTG', 2.5, '9max').every((c) => c.format === '9max')).toBe(true);
    expect(chartsFor(both, 'UTG', 2.5, '6max').every((c) => c.format === '6max')).toBe(true);
    expect(chartsFor(both, 'UTG+1', 2.5, '9max')).toHaveLength(1);
    expect(chartsFor(both, 'UTG+1', 2.5, '6max')).toHaveLength(0);
  });

  it('plays through and summarises, and review keeps formats apart', async () => {
    const nine = drillChartsFromDataset(await nineSeatDataset());
    const six = drillChartsFromDataset(cash6Max as unknown as PreflopDataset);
    let session: Session = buildSession(chartsFor(nine, 'LJ', 2.5, '9max'), 7, 10);
    for (let card = nextCard(session); card; card = nextCard(session)) {
      session = answer(session, card.id, card.raisePct >= 50 ? 'fold' : 'raise');
    }
    const summary = summarise(session);
    expect(summary.firstAttempts).toBe(10);
    const target = { seat: 'LJ' as const, openSizeBb: 2.5, hand: session.cards[0].hand, format: '9max' as const };
    const inNine = buildReviewSession([target], nine, 1);
    expect(inNine.cards).toHaveLength(1);
    expect(inNine.cards[0].format).toBe('9max');
    expect(buildReviewSession([target], six, 1).cards).toHaveLength(0);
    const sixTarget = { seat: 'CO' as const, openSizeBb: 2.5, hand: 'AKs' };
    expect(buildReviewSession([sixTarget], nine, 1).cards).toHaveLength(0);
    expect(buildReviewSession([sixTarget], six, 1).cards[0].id).toBe('CO@2.5:AKs');
    const nineCo = { ...sixTarget, format: '9max' as const };
    expect(buildReviewSession([nineCo], nine, 1).cards[0].id).toBe('9max:CO@2.5:AKs');
  });
});

describe('progress by format', () => {
  const six: AnswerRecord = {
    seat: 'UTG',
    openSizeBb: 2.5,
    hand: 'KTo',
    raisePct: 0,
    answer: 'raise',
    grade: 'mistake',
    firstAttempt: true,
  };
  const nine: AnswerRecord = { ...six, format: '9max' };

  it('uses the old key at six seats and a distinct key at nine', () => {
    expect(bucketKey('UTG', 2.5)).toBe('UTG@2.5');
    expect(bucketKey('UTG', 2.5, '6max')).toBe('UTG@2.5');
    expect(bucketKey('UTG+1', 2, '9max')).toBe('9max:UTG+1@2');
  });

  it('keeps answers, accuracy and review apart', () => {
    let p = applyAnswer(emptyProgress(), six, 't1');
    p = applyAnswer(p, { ...nine, answer: 'fold', grade: 'best', hand: 'AA', raisePct: 100 }, 't2');
    p = applyAnswer(p, { ...nine, seat: 'UTG+1', grade: 'best', answer: 'fold' }, 't3');
    expect(Object.keys(p.buckets).sort()).toEqual(['9max:UTG+1@2.5', '9max:UTG@2.5', 'UTG@2.5']);
    expect(seatAccuracy(p, 'UTG').accuracyPct).toBe(0);
    expect(seatAccuracy(p, 'UTG', '9max').answered).toBe(1);
    expect(seatAccuracy(p, 'UTG+1').answered).toBe(0);
    expect(seatAccuracy(p, 'UTG+1', '9max').accuracyPct).toBe(100);
    expect(reviewForFormat(p)).toHaveLength(1);
    expect(reviewForFormat(p, '9max')).toHaveLength(0);
    const back = parseProgress(JSON.stringify(p));
    expect(back).toEqual(p);
  });

  it('keeps the same hand from the same seat at two formats as two review entries', () => {
    let p = applyAnswer(emptyProgress(), six, 't1');
    p = applyAnswer(p, nine, 't2');
    expect(p.review).toHaveLength(2);
    expect(reviewForFormat(p, '9max')[0].format).toBe('9max');
    expect('format' in reviewForFormat(p)[0]).toBe(false);
  });

  it('still reads progress saved before nine-seat support', () => {
    const saved = JSON.stringify({
      version: 1,
      buckets: { 'CO@2.5': { best: 3, fine: 1, rarely: 0, mistake: 2 } },
      review: [
        {
          seat: 'CO',
          openSizeBb: 2.5,
          hand: 'KTo',
          raisePct: 60,
          answer: 'fold',
          grade: 'mistake',
          answeredAt: '2025-01-01T00:00:00.000Z',
          correctSince: 1,
        },
      ],
    });
    const p = parseProgress(saved);
    expect(p.buckets['CO@2.5']).toEqual({ best: 3, fine: 1, rarely: 0, mistake: 2 });
    expect(reviewForFormat(p)).toHaveLength(1);
    expect(reviewForFormat(p)[0].correctSince).toBe(1);
    expect(seatAccuracy(p, 'CO').answered).toBe(6);
  });

  it('drops review entries with a bad format or a seat the format lacks', () => {
    const entry = { ...six, answeredAt: 't', grade: 'mistake' };
    const parse = (e: object) => parseProgress(JSON.stringify({ version: 1, buckets: {}, review: [e] }));
    expect(parse({ ...entry, seat: 'UTG+1' }).review).toHaveLength(0);
    expect(parse({ ...entry, seat: 'UTG+1', format: '9max' }).review).toHaveLength(1);
    expect(parse({ ...entry, format: '12max' }).review).toHaveLength(0);
    expect(parse({ ...entry, seat: 'BB', format: '9max' }).review).toHaveLength(0);
  });
});

describe('setup and learn prefs by format', () => {
  it('reads a nine-seat setup and defaults a missing format to six seats', () => {
    const nine = parseSetup('{"seat":"UTG+2","openSizeBb":2.5,"format":"9max"}');
    expect(nine).toEqual({ seat: 'UTG+2', openSizeBb: 2.5, format: '9max' });
    expect(setupFormat(nine)).toBe('9max');
    expect(parseSetup('{"seat":"all","openSizeBb":2,"format":"9max"}').format).toBe('9max');
    const old = parseSetup('{"seat":"CO","openSizeBb":3}');
    expect(setupFormat(old)).toBe('6max');
  });

  it('falls back to the default for a seat the format lacks or a bad format', () => {
    const fallback = parseSetup(null);
    expect(parseSetup('{"seat":"UTG+1","openSizeBb":2.5}')).toEqual(fallback);
    expect(parseSetup('{"seat":"UTG+1","openSizeBb":2.5,"format":"6max"}')).toEqual(fallback);
    expect(parseSetup('{"seat":"CO","openSizeBb":2.5,"format":"12max"}')).toEqual(fallback);
    expect(parseSetup('{"seat":"BB","openSizeBb":2.5,"format":"9max"}')).toEqual(fallback);
  });

  it('reads nine-seat learn prefs and checks the seat against the format', () => {
    const prefs = parseLearnPrefs('{"seat":"LJ","openSizeBb":2.5,"format":"9max"}');
    expect(prefs).toEqual({ seat: 'LJ', openSizeBb: 2.5, format: '9max' });
    expect(learnFormat(prefs)).toBe('9max');
    const sixSeat = parseLearnPrefs('{"seat":"LJ","openSizeBb":2.5}');
    expect(sixSeat.seat).toBe('CO');
    expect(learnFormat(sixSeat)).toBe('6max');
    expect(parseLearnPrefs('{"seat":"HJ","format":"nope"}').seat).toBe('HJ');
  });
});

describe('nine-seat explanations', () => {
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
  const NINE_TEXTS = OPENING_SEATS_9MAX.map((seat) => explainSeat(seat, '9max'));

  it('writes a paragraph of 60 to 90 words for every opening seat', () => {
    OPENING_SEATS_9MAX.forEach((seat, i) => {
      expect(words(NINE_TEXTS[i]), seat).toBeGreaterThanOrEqual(60);
      expect(words(NINE_TEXTS[i]), seat).toBeLessThanOrEqual(90);
    });
    expect(new Set(NINE_TEXTS).size).toBe(NINE_TEXTS.length);
  });

  it('gives the right player counts and leaves six-seat text alone', () => {
    expect(explainSeat('UTG', '9max')).toContain('eight players are still to act');
    expect(explainSeat('UTG+1', '9max')).toContain('seven players are still to act');
    expect(explainSeat('UTG+2', '9max')).toContain('six players are still to act');
    expect(explainSeat('LJ', '9max')).toContain('five players are still to act');
    expect(explainSeat('UTG')).toContain('five players are still to act');
    expect(explainSeat('UTG', '6max')).toBe(explainSeat('UTG'));
    expect(explainSeat('CO', '9max')).toBe(explainSeat('CO'));
    expect(explainSeat('BB', '9max')).toBe(explainSeat('BB'));
  });

  it('follows the copy rules', () => {
    const banned = ['unlock', 'seamless', 'dive in', 'elevate', 'empower', 'game-changer', 'simply'];
    for (const text of NINE_TEXTS) {
      expect(text).not.toMatch(/—|–|--|\s-\s/);
      for (const phrase of banned) expect(text.toLowerCase()).not.toContain(phrase);
    }
  });

  it('explains every hand from every nine-seat seat by name and player count', () => {
    for (const seat of OPENING_SEATS_9MAX) {
      for (const hand of ALL_CANONICAL_HANDS) {
        for (const raisePct of [0, 50, 100]) {
          const text = explainHand({ seat, hand, raisePct, openSizeBb: 2.5, format: '9max' });
          expect(text, `${seat} ${hand} ${raisePct}`).toContain(hand[0]);
          expect(text).not.toMatch(/—|–|--|undefined/);
        }
      }
    }
  });

  it('says how many players are behind in nine-seat hand lines', () => {
    const lines = ALL_CANONICAL_HANDS.map((hand) =>
      explainHand({ seat: 'UTG', hand, raisePct: 100, openSizeBb: 2.5, format: '9max' }),
    );
    expect(lines.some((line) => line.includes('eight players'))).toBe(true);
    expect(lines.some((line) => line.includes('five players'))).toBe(false);
  });

  it('leaves six-seat hand lines byte for byte the same when the format is stated', () => {
    for (const hand of ALL_CANONICAL_HANDS) {
      const base = { seat: 'UTG', hand, raisePct: 100, openSizeBb: 2.5 } as const;
      expect(explainHand({ ...base, format: '6max' })).toBe(explainHand(base));
    }
  });
});
