import { buildAllCanonicalHands, type Seat6Max } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import {
  classifyHand,
  describeFrequency,
  explainHand,
  explainSeat,
  nameHand,
  type HandType,
} from '../src/lib/explain';

const OPENING_SEATS: Seat6Max[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
const ALL_SEATS: Seat6Max[] = [...OPENING_SEATS, 'BB'];
const HANDS = buildAllCanonicalHands();
const PERCENTAGES = [0, 3, 30, 60, 97, 100];
const SIZES = [2, 2.5, 3];

const BANNED_PHRASES = [
  'unlock',
  'seamless',
  'dive in',
  'elevate',
  'empower',
  'game-changer',
  "it's not just",
  'remember',
  'simply',
  'essentially',
  'crucial',
  'key',
  'navigate',
  'leverage',
  'powerful',
  "let's",
  'rfi',
  'oop',
  'gto',
  'solver frequencies',
  'equity',
  'blockers',
  'equilibrium',
  'ev',
];

interface Sample {
  seat: Seat6Max;
  hand: string;
  raisePct: number;
  openSizeBb: number;
  text: string;
}

function allSamples(): Sample[] {
  const samples: Sample[] = [];
  for (const seat of OPENING_SEATS) {
    for (const hand of HANDS) {
      for (const raisePct of PERCENTAGES) {
        for (const openSizeBb of SIZES) {
          const text = explainHand({ seat, hand, raisePct, openSizeBb });
          samples.push({ seat, hand, raisePct, openSizeBb, text });
        }
      }
    }
  }
  return samples;
}

const SAMPLES = allSamples();
const SEAT_TEXTS = ALL_SEATS.map((seat) => explainSeat(seat));
const EVERYTHING = [...SEAT_TEXTS, ...SAMPLES.map((s) => s.text)];

function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
}

function containsPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${escaped}($|[^a-z])`, 'i').test(text);
}

/** The sentence with the hand name and any numbers removed. */
function patternOf(sample: Sample): string {
  const name = nameHand(sample.hand);
  return sample.text
    .split(name)
    .join('#')
    .replace(/\d+(\.\d+)?/g, '')
    .replace(/\b(now and then|about one time in \w+|about half the time|about two times in three|about three times in four|most of the time)\b/g, '~');
}

describe('explainHand coverage', () => {
  it('writes a line naming both ranks for every hand, seat, percentage and size', () => {
    expect(SAMPLES).toHaveLength(169 * 5 * PERCENTAGES.length * SIZES.length);
    for (const s of SAMPLES) {
      expect(s.text.length).toBeGreaterThan(0);
      expect(s.text, `${s.seat} ${s.hand}`).toContain(s.hand[0]);
      expect(s.text, `${s.seat} ${s.hand}`).toContain(s.hand[1]);
    }
  });

  it('names suited hands with one suit, offsuit hands and pairs with two', () => {
    for (const hand of HANDS) {
      const name = nameHand(hand);
      expect(name).toHaveLength(4);
      const suits = [name[1], name[3]];
      expect(suits[0] === suits[1]).toBe(hand.endsWith('s'));
    }
  });

  it('classifies a sample of hands into the expected types', () => {
    const expected: Record<string, HandType> = {
      AA: 'pairHigh',
      '88': 'pairMid',
      '22': 'pairSmall',
      AKs: 'suitedAceStrong',
      A5s: 'suitedAce',
      KTs: 'suitedBroadway',
      K9s: 'suitedKingQueen',
      '98s': 'suitedConnector',
      T9s: 'suitedConnector',
      J9s: 'suitedGapper',
      '73s': 'suitedWeak',
      AKo: 'offsuitBigAce',
      ATo: 'offsuitBroadway',
      KJo: 'offsuitBroadway',
      A8o: 'offsuitAce',
      K9o: 'offsuitKingQueen',
      T9o: 'offsuitConnected',
      '72o': 'offsuitJunk',
    };
    for (const [hand, type] of Object.entries(expected)) {
      expect(classifyHand(hand), hand).toBe(type);
    }
  });

  it('puts every one of the 169 hands in a type', () => {
    for (const hand of HANDS) expect(classifyHand(hand)).toBeTruthy();
  });

  it('answers the big blind with one sentence', () => {
    const text = explainSeat('BB');
    expect(sentencesOf(text).length).toBe(1);
    expect(text).toContain('big blind');
  });
});

describe('writing rules', () => {
  it('uses no dash characters as punctuation', () => {
    for (const text of EVERYTHING) {
      expect(text).not.toMatch(/—|–|--/);
    }
  });

  it('uses no banned phrase', () => {
    for (const text of EVERYTHING) {
      for (const phrase of BANNED_PHRASES) {
        expect(containsPhrase(text, phrase), `"${phrase}" in: ${text}`).toBe(false);
      }
    }
  }, 20_000);

  it('keeps every sentence to 30 words or fewer', () => {
    for (const text of EVERYTHING) {
      for (const sentence of sentencesOf(text)) {
        expect(wordsOf(sentence).length, sentence).toBeLessThanOrEqual(30);
      }
    }
  });

  it('keeps each seat paragraph between 60 and 90 words', () => {
    for (const seat of OPENING_SEATS) {
      const count = wordsOf(explainSeat(seat)).length;
      expect(count, seat).toBeGreaterThanOrEqual(60);
      expect(count, seat).toBeLessThanOrEqual(90);
    }
  });

  it('gives each seat paragraph its own text', () => {
    expect(new Set(SEAT_TEXTS).size).toBe(ALL_SEATS.length);
  });

});

describe('determinism and variety', () => {
  it('returns the same text for the same input', () => {
    for (const s of SAMPLES.filter((_, i) => i % 7 === 0)) {
      const again = explainHand({
        seat: s.seat,
        hand: s.hand,
        raisePct: s.raisePct,
        openSizeBb: s.openSizeBb,
      });
      expect(again).toBe(s.text);
    }
  });

  it.each(OPENING_SEATS)('uses at least four sentence patterns in %s for each state', (seat) => {
    for (const pct of [0, 30, 100]) {
      const patterns = new Set(
        SAMPLES.filter((s) => s.seat === seat && s.raisePct === pct && s.openSizeBb === 2.5).map(
          patternOf,
        ),
      );
      expect(patterns.size, `${seat} at ${pct}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('varies the line within one hand type and state', () => {
    const pairs = HANDS.filter((h) => classifyHand(h) === 'offsuitJunk');
    const patterns = new Set(
      pairs.map((hand) =>
        patternOf({
          seat: 'UTG',
          hand,
          raisePct: 0,
          openSizeBb: 2.5,
          text: explainHand({ seat: 'UTG', hand, raisePct: 0, openSizeBb: 2.5 }),
        }),
      ),
    );
    expect(patterns.size).toBeGreaterThanOrEqual(3);
  });
});

describe('consistency with the data', () => {
  it('never recommends raising a hand that is never raised', () => {
    for (const s of SAMPLES.filter((x) => x.raisePct === 0)) {
      expect(s.text, s.text).not.toMatch(/raise it|is a raise|raised every time|automatic raise|clear raise|sometimes-raise/i);
    }
  });

  it('never says fold for a hand that is always raised', () => {
    for (const s of SAMPLES.filter((x) => x.raisePct === 100)) {
      expect(s.text, s.text).not.toMatch(/fold/i);
    }
  });

  it('says plainly that both choices are close for sometimes hands', () => {
    for (const s of SAMPLES.filter((x) => x.raisePct === 30)) {
      expect(s.text, s.text).toMatch(/Raising and folding|either choice/i);
    }
  });

  it('does not call a rarely or mostly raised hand an even choice', () => {
    for (const pct of [12, 85]) {
      for (const hand of HANDS) {
        const text = explainHand({ seat: 'CO', hand, raisePct: pct, openSizeBb: 2.5 });
        expect(text, text).toContain('usual play');
        expect(text, text).not.toMatch(/either choice is fine|earn almost the same/i);
      }
    }
  });

  it('describes how often a hand is raised in plain words', () => {
    expect(describeFrequency(10)).toBe('about one time in ten');
    expect(describeFrequency(33)).toBe('about one time in three');
    expect(describeFrequency(50)).toBe('about half the time');
    expect(describeFrequency(90)).toBe('about nine times in ten');
    expect(describeFrequency(100)).toBe('every time');
    expect(describeFrequency(97)).toBe('almost every time');
    expect(describeFrequency(0)).toBe('never');
    expect(describeFrequency(3)).toBe('almost never');
  });

  it('mentions the raise size only for sometimes hands', () => {
    for (const s of SAMPLES.filter((x) => x.raisePct !== 30 && x.raisePct !== 60)) {
      expect(s.text).not.toMatch(/At \d(\.\d)? big blinds/);
    }
  });
});

describe('explainHand hand label', () => {
  it('names the hand with the label it is given, such as the cards a drill dealt', () => {
    const line = explainHand({
      seat: 'BTN',
      hand: 'K9o',
      raisePct: 55,
      openSizeBb: 2.5,
      handLabel: 'K♠9♣',
    });
    expect(line).toContain('K♠9♣');
  });
});
