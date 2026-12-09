import { describe, expect, it } from 'vitest';
import {
  CARD_COUNT,
  DECK,
  cardText,
  describeScore,
  evaluate,
  evaluateText,
  handClassOf,
  isCardText,
  parseCard,
} from '../src/lib/cards';
import { cardFromString, cardToString } from '@schema/postflop-chunk';

const score = (text: string): number => {
  const result = evaluateText(text.split(' '));
  if (result === null) throw new Error(`bad cards ${text}`);
  return result;
};

const NAMES = ['high card', 'pair', 'two pair', 'three of a kind', 'straight', 'flush', 'full house', 'four of a kind', 'straight flush'];
const classOf = (text: string): string => NAMES[handClassOf(score(text))];

describe('card text and codes', () => {
  it('has 52 distinct cards that round-trip through text', () => {
    expect(DECK).toHaveLength(CARD_COUNT);
    expect(new Set(DECK).size).toBe(52);
    DECK.forEach((text, code) => {
      expect(parseCard(text)).toBe(code);
      expect(cardText(code)).toBe(text);
    });
  });

  it('uses the same codes as the postflop chunk schema', () => {
    for (let code = 0; code < CARD_COUNT; code++) {
      expect(cardToString(code)).toBe(cardText(code));
      expect(cardFromString(cardText(code))).toBe(code);
    }
  });

  it('accepts only upper-case rank and lower-case suit', () => {
    for (const bad of ['ah', 'AH', 'A', 'Ahh', '1h', '10h', 'Ax', '', ' Ah', 'Ah ', null, 5, undefined, {}]) {
      expect(isCardText(bad)).toBe(false);
      expect(parseCard(bad)).toBeNull();
    }
    expect(isCardText('Td')).toBe(true);
  });
});

describe('hand classes', () => {
  it.each([
    ['As Ks Qs Js Ts 2d 3c', 'straight flush'],
    ['9h 8h 7h 6h 5h Ac Kd', 'straight flush'],
    ['Ah Ad Ac As 2d 3c 4h', 'four of a kind'],
    ['Kh Kd Kc 2s 2d 9c 4h', 'full house'],
    ['Kh Kd Kc 2s 2d 2c 4h', 'full house'],
    ['Ah 9h 7h 4h 2h Kd Qc', 'flush'],
    ['9h 8d 7c 6s 5h Ad Kc', 'straight'],
    ['Qh Qd Qc 9s 5d 3c 2h', 'three of a kind'],
    ['Kh Kd 7c 7s 2d 9c 4h', 'two pair'],
    ['Kh Kd 8c 7s 2d 9c 4h', 'pair'],
    ['Ah Kd 8c 7s 2d 9c 4h', 'high card'],
  ])('classifies %s as %s', (cards, name) => {
    expect(classOf(cards)).toBe(name);
  });

  it('ranks the classes in order', () => {
    const ladder = [
      '2h 4d 6c 8s Th Qd Ac',
      'Ah Ad 6c 8s Th Qd 3c',
      'Ah Ad 6c 6s Th Qd 3c',
      'Ah Ad Ac 6s Th Qd 3c',
      '5h 6d 7c 8s 9h Qd Ac',
      '2h 4h 6h 8h Th Qd Ac',
      'Ah Ad Ac 6s 6h Qd 3c',
      'Ah Ad Ac As Th Qd 3c',
      '5h 6h 7h 8h 9h Qd Ac',
    ].map(score);
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]).toBeGreaterThan(ladder[i - 1]);
  });

  it('works with five and six cards as well as seven', () => {
    expect(classOf('Ah Kh Qh Jh Th')).toBe('straight flush');
    expect(classOf('Ah Ad 3c 3s 3h 9d')).toBe('full house');
    expect(() => evaluate([0, 1, 2, 3])).toThrow(RangeError);
    expect(() => evaluate(Array.from({ length: 8 }, (_, i) => i))).toThrow(RangeError);
  });

  it('returns null for text that is not a card', () => {
    expect(evaluateText(['Ah', 'Kh', 'Qh', 'Jh', 'T'])).toBeNull();
  });
});

describe('kickers and ties', () => {
  it('breaks pair ties by the best kickers in order', () => {
    expect(score('Ah Ad Kc 7s 4d 3c 2h')).toBeGreaterThan(score('Ac As Qc 7d 4h 3d 2d'));
    expect(score('Ah Ad Kc Js 4d 3c 2h')).toBeGreaterThan(score('Ac As Kd Ts 4h 3d 2d'));
    expect(score('Ah Ad Kc Js 9d 3c 2h')).toBeGreaterThan(score('Ac As Kd Js 8h 3d 2d'));
  });

  it('ignores cards beyond the best five', () => {
    expect(score('Ah Ad Kc Js 9d 3c 2h')).toBe(score('Ac As Kd Js 9h 4d 2d'));
  });

  it('uses the third pair as the kicker for two pair', () => {
    expect(score('Ah Ad Kc Ks 9d 9c 2h')).toBeGreaterThan(score('Ac As Kd Kh 8d 8c 7h'));
    expect(score('Ah Ad Kc Ks 9d 9c 2h')).toBe(score('Ac As Kd Kh 9s 9h 2c'));
    expect(score('Ah Ad Kc Ks Qd Qc 2h')).toBeGreaterThan(score('Ac As Kd Kh 9s 7h 6h'));
  });

  it('compares full houses by trips first, then the pair', () => {
    expect(score('Kh Kd Kc 2s 2d 9c 4h')).toBeGreaterThan(score('Qh Qd Qc Ac Ad 9s 4s'));
    expect(score('Kh Kd Kc 3s 3d 9c 4h')).toBeGreaterThan(score('Kc Ks Kd 2h 2c 9d 4d'));
  });

  it('picks the better pair of a double trips full house', () => {
    expect(describeScore(score('Kh Kd Kc 9s 9d 9c 4h'))).toBe('full house, kings full of nines');
  });

  it('compares flushes card by card, not by the other cards', () => {
    expect(score('Ah Kh 9h 5h 3h 2d 2c')).toBeGreaterThan(score('Ac Kc 9c 5c 2c Qd Qs'));
    expect(score('Ah Kh 9h 5h 3h 2d 2c')).toBe(score('Ac Kc 9c 5c 3c Qd Qs'));
  });

  it('takes the highest flush cards when there are six or seven suited', () => {
    expect(describeScore(score('Ah Kh 9h 5h 3h 2h 7h'))).toBe('flush, ace high');
    expect(score('Ah Kh 9h 5h 3h 2h 7h')).toBeGreaterThan(score('Ah Kh 9h 5h 4h 2c 2d'));
  });

  it('breaks four of a kind ties by the kicker', () => {
    expect(score('Kh Kd Kc Ks 9d 3c 2h')).toBeGreaterThan(score('Kh Kd Kc Ks 8d 3c 2h'));
    expect(score('Kh Kd Kc Ks 9d 9c 9h')).toBe(score('Kh Kd Kc Ks 9s 2c 3h'));
  });
});

describe('straights', () => {
  it('treats the wheel as the lowest straight, five high', () => {
    expect(classOf('Ah 2d 3c 4s 5h 9d Kc')).toBe('straight');
    expect(describeScore(score('Ah 2d 3c 4s 5h 9d Kc'))).toBe('straight, five high');
    expect(score('2h 3d 4c 5s 6h 9d Kc')).toBeGreaterThan(score('Ah 2d 3c 4s 5h 9d Kc'));
  });

  it('treats ace to ten as the highest straight', () => {
    expect(describeScore(score('Ah Kd Qc Js Th 2d 3c'))).toBe('straight, ace high');
    expect(score('Ah Kd Qc Js Th 2d 3c')).toBeGreaterThan(score('9h Kd Qc Js Th 2d 8c'));
  });

  it('does not wrap around the ace', () => {
    expect(classOf('Qh Kd Ac 2s 3h 9d 7c')).toBe('high card');
    expect(classOf('Kh Ad 2c 3s 4h 9d 7c')).toBe('high card');
  });

  it('finds the highest straight among six or seven connected cards', () => {
    expect(describeScore(score('4h 5d 6c 7s 8h 9d 2c'))).toBe('straight, nine high');
    expect(describeScore(score('Ah 2d 3c 4s 5h 6d 7c'))).toBe('straight, seven high');
  });

  it('calls a straight flush the steel wheel when it is five high', () => {
    expect(describeScore(score('Ah 2h 3h 4h 5h 9d Kc'))).toBe('straight flush, five high');
  });

  it('prefers the flush when a straight and a flush are in different cards', () => {
    expect(classOf('2h 5h 9h Jh Kh 3d 4c')).toBe('flush');
    expect(classOf('6h 7h 8h 9h Kc Td 4c')).toBe('straight');
  });

  it('does not make a straight flush from a straight that is not all one suit', () => {
    expect(classOf('5h 6h 7h 8h 4c 9d 2c')).toBe('straight');
  });
});

describe('boards that play', () => {
  it('ties every hand that cannot improve the board', () => {
    const board = 'Ah Kh Qh Jh Th';
    expect(score(`${board} 2c 3d`)).toBe(score(`${board} 4c 5d`));
    expect(describeScore(score(`${board} 2c 3d`))).toBe('straight flush, ace high');
  });

  it('lets a higher kicker win on a paired board', () => {
    const board = 'Kh Kd 7c 7s 2d';
    expect(score(`${board} Ah 3c`)).toBeGreaterThan(score(`${board} Qh 3c`));
    expect(score(`${board} Ah 3c`)).toBe(score(`${board} Ac 4c`));
  });

  it('plays the board straight when the hole cards are lower', () => {
    expect(score('9h Td Jc Qs Kh 2d 3c')).toBe(score('9h Td Jc Qs Kh 4d 5c'));
    expect(score('9h Td Jc Qs Kh Ad 3c')).toBeGreaterThan(score('9h Td Jc Qs Kh 4d 5c'));
  });
});

describe('describeScore', () => {
  it.each([
    ['Ah Kd 8c 7s 2d 9c 4h', 'ace high'],
    ['Kh Kd 8c 7s 2d 9c 4h', 'pair of kings'],
    ['Kh Kd 7c 7s 2d 9c 4h', 'two pair, kings and sevens'],
    ['Qh Qd Qc 9s 5d 3c 2h', 'three of a kind, queens'],
    ['Ah Ad Ac As 2d 3c 4h', 'four of a kind, aces'],
    ['Kh Kd Kc 2s 2d 9c 4h', 'full house, kings full of twos'],
    ['Ah 9h 7h 4h 2h Kd Qc', 'flush, ace high'],
    ['Jh Th 9h 8h 7h Kd Qc', 'straight flush, jack high'],
  ])('names %s as %s', (cards, name) => {
    expect(describeScore(score(cards))).toBe(name);
  });
});

/** An independent reference: rank every five-card subset by sorting, then take the best. */
function referenceFive(cards: readonly number[]): number[] {
  const ranks = cards.map((c) => c >> 2).sort((a, b) => b - a);
  const flush = cards.every((c) => (c & 3) === (cards[0] & 3));
  const distinct = new Set(ranks).size === 5;
  const high = ranks[0] - ranks[4] === 4 ? ranks[0] : ranks.join() === '12,3,2,1,0' ? 3 : -1;
  const straight = distinct && high >= 0;
  const groups = [...new Set(ranks)]
    .map((rank) => ({ rank, n: ranks.filter((r) => r === rank).length }))
    .sort((a, b) => b.n - a.n || b.rank - a.rank);
  const shape = groups.map((g) => g.n).join('');
  const byGroup = groups.map((g) => g.rank);
  if (straight && flush) return [8, high];
  if (shape === '41') return [7, ...byGroup];
  if (shape === '32') return [6, ...byGroup];
  if (flush) return [5, ...ranks];
  if (straight) return [4, high];
  if (shape === '311') return [3, ...byGroup];
  if (shape === '221') return [2, ...byGroup];
  if (shape === '2111') return [1, ...byGroup];
  return [0, ...ranks];
}

function compareLists(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

function referenceBest(cards: readonly number[]): number[] {
  let best: number[] | null = null;
  const n = cards.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const s = referenceFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || compareLists(s, best) > 0) best = s;
          }
  return best as number[];
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deal(random: () => number, count: number): number[] {
  const deck = Array.from({ length: CARD_COUNT }, (_, i) => i);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (deck.length - i));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, count);
}

describe('against an independent reference', () => {
  it('orders random seven-card hands the same way as the reference', () => {
    const random = mulberry32(2026);
    for (let i = 0; i < 6000; i++) {
      const cards = deal(random, 14);
      const a = cards.slice(0, 7);
      const b = cards.slice(7);
      const expected = compareLists(referenceBest(a), referenceBest(b));
      expect(Math.sign(evaluate(a) - evaluate(b))).toBe(expected);
    }
  });

  it('gives the same class as the reference for random hands', () => {
    const random = mulberry32(7);
    for (let i = 0; i < 4000; i++) {
      const cards = deal(random, 7);
      expect(handClassOf(evaluate(cards))).toBe(referenceBest(cards)[0]);
    }
  });

  it('counts every five-card hand class correctly (all 2,598,960 hands)', () => {
    const counts = new Array<number>(9).fill(0);
    for (let a = 0; a < 48; a++)
      for (let b = a + 1; b < 49; b++)
        for (let c = b + 1; c < 50; c++)
          for (let d = c + 1; d < 51; d++)
            for (let e = d + 1; e < 52; e++) counts[handClassOf(evaluate([a, b, c, d, e]))]++;
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  }, 60_000);
});
