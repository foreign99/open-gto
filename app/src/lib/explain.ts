import type { Seat, Seat6Max, TableFormat } from '@schema/preflop.types';
import { classifyOpen, type OpenState } from './charts';

export interface ExplainHandInput {
  seat: Seat;
  /** Canonical hand label such as "KTs", "AA" or "72o". */
  hand: string;
  /** How often the solver raises this hand from this seat, 0 to 100. */
  raisePct: number;
  /** Table raise size in big blinds (2, 2.5 or 3). */
  openSizeBb: number;
  /**
   * How to name the hand in the sentence, for example the two cards a drill actually dealt
   * ("K♠9♣"). When left out, suits are picked from the hand class.
   */
  handLabel?: string;
  /** Table format. Defaults to '6max'; it sets how many players are behind the seat. */
  format?: TableFormat;
  /** True for a close decision: raising and folding are worth almost the same. */
  close?: boolean;
}

type OpeningSeat = Exclude<Seat6Max, 'BB'>;

const SEAT_PARAGRAPHS: Record<OpeningSeat, string> = {
  UTG:
    'Under the gun you act first before the flop, and five players are still to act behind you. ' +
    'Each of them could be holding a strong hand, so the chance that someone has you beaten is highest here. ' +
    'That is why this seat raises the fewest hands: the biggest pairs, strong aces and a few hands made of two high cards. ' +
    'You will also act early on every street after the flop, which makes weak hands harder to play.',
  HJ:
    'The hijack sits two seats before the button, so four players are still to act instead of five. ' +
    'One fewer opponent means a slightly smaller chance that someone has a strong hand, so the list of hands you raise grows by a few. ' +
    'Small pairs, more suited aces (an ace and another card of the same suit) and stronger suited connected cards join the list. ' +
    'The change from the first seat is small. The big jumps come in the last three seats.',
  CO:
    'The cutoff sits one seat before the button, so three players are still to act: the button and the two blinds (the forced bets posted before the cards are dealt). ' +
    'If the button folds, you act last after the flop, which is a real edge. ' +
    'Even when the button stays in, you act second to last. That is enough to open many more suited hands and connected cards, ' +
    'because flushes and straights are easier to play when you act late.',
  BTN:
    'The button is the best seat. Only the two blinds are left to act, and after the flop the button acts last on every street. ' +
    'Acting last means you see what your opponent does before you choose, so you can play more hands profitably. ' +
    'The button raises more hands than any other seat, with many suited hands, cards close in rank and some offsuit aces. ' +
    'The blinds fold often, so a raise often wins the pot on its own.',
  SB:
    'The small blind is a different case. It acts first after the flop, which hurts, but only the big blind is left to act, and half a big blind is already in the pot. ' +
    'That is why it raises so many hands, and it raises half a big blind more than the other seats to make up for the bad position. ' +
    'In this release the small blind either raises or folds, and calling is left out on purpose to keep the chart simple.',
};

/** Nine-seat tables: seats whose six-seat paragraph would give the wrong player count. */
const NINE_SEAT_PARAGRAPHS: Partial<Record<Seat, string>> = {
  UTG:
    'Under the gun you act first before the flop, and eight players are still to act behind you. ' +
    'Any of them could be holding a strong hand, so the chance that someone has you beaten is highest at a nine-seat table. ' +
    'That is why this seat raises the fewest hands of all: the medium and big pairs, the strongest aces and a few hands made of two high cards. ' +
    'You will also act early on every street after the flop, which makes weak hands harder to play.',
  'UTG+1':
    'Under the gun plus one is the second seat to act, and seven players are still to act behind you. ' +
    'Only one player has folded ahead of you, which barely changes the odds that someone behind you has a strong hand. ' +
    'So the list of hands you raise is almost as short as from the first seat, with a few more strong hands added. ' +
    'Weak hands stay folded, because so many opponents are still waiting to act after you.',
  'UTG+2':
    'Under the gun plus two is the third seat to act, and six players are still to act behind you. ' +
    'Each fold ahead of you removes one player who could hold a strong hand, so the list of hands you raise grows a little. ' +
    'Some smaller pairs and suited aces (an ace and another card of the same suit) join it. ' +
    'The list is still short, because six opponents can still pick up a good hand.',
  LJ:
    'The lojack sits just before the hijack, so five players are still to act: the hijack, the cutoff, the button and the two blinds (the forced bets posted before the cards are dealt). ' +
    'With three fewer opponents than the first seat, the chance that someone has you beaten is lower, so the list of hands you raise is clearly longer. ' +
    'More suited aces, small pairs and suited connected cards join it. ' +
    'The big jumps still come later, at the cutoff and the button.',
  HJ:
    'The hijack sits two seats before the button, so four players are still to act instead of the five behind the lojack. ' +
    'One fewer opponent means a slightly smaller chance that someone has a strong hand, so the list of hands you raise grows by a few. ' +
    'More small pairs, suited aces and strong suited connected cards join the list. ' +
    'Each step is small from here. The big jumps come at the cutoff and the button.',
};

const BB_TEXT =
  'The big blind has no opening chart: if everyone folds to you the hand is over and you collect the pot, so there is nothing to decide.';

/**
 * One short paragraph saying why this seat opens as wide or as narrow as it does. Plain
 * text, no markup, no dashes used as punctuation. Never throws; deterministic.
 */
export function explainSeat(seat: Seat, format: TableFormat = '6max'): string {
  if (seat === 'BB') return BB_TEXT;
  const nineSeat = format === '9max' || !(seat in SEAT_PARAGRAPHS);
  return (nineSeat ? NINE_SEAT_PARAGRAPHS[seat] : undefined) ?? SEAT_PARAGRAPHS[seat as OpeningSeat];
}

export type HandType =
  | 'pairHigh'
  | 'pairMid'
  | 'pairSmall'
  | 'suitedAceStrong'
  | 'suitedAce'
  | 'suitedBroadway'
  | 'suitedKingQueen'
  | 'suitedConnector'
  | 'suitedGapper'
  | 'suitedWeak'
  | 'offsuitBigAce'
  | 'offsuitBroadway'
  | 'offsuitAce'
  | 'offsuitKingQueen'
  | 'offsuitConnected'
  | 'offsuitJunk';

const RANK_VALUE: Record<string, number> = {
  A: 14,
  K: 13,
  Q: 12,
  J: 11,
  T: 10,
  '9': 9,
  '8': 8,
  '7': 7,
  '6': 6,
  '5': 5,
  '4': 4,
  '3': 3,
  '2': 2,
};

const BROADWAY = 10;

function classifyPair(value: number): HandType {
  if (value >= BROADWAY) return 'pairHigh';
  return value >= 7 ? 'pairMid' : 'pairSmall';
}

function classifySuited(high: number, low: number): HandType {
  if (high === 14) return low >= BROADWAY ? 'suitedAceStrong' : 'suitedAce';
  if (low >= BROADWAY) return 'suitedBroadway';
  if (high >= 12) return 'suitedKingQueen';
  const gap = high - low - 1;
  if (gap === 0) return 'suitedConnector';
  return gap <= 2 ? 'suitedGapper' : 'suitedWeak';
}

function classifyOffsuit(high: number, low: number): HandType {
  if (high === 14) {
    if (low >= 12) return 'offsuitBigAce';
    return low >= BROADWAY ? 'offsuitBroadway' : 'offsuitAce';
  }
  if (low >= BROADWAY) return 'offsuitBroadway';
  if (high >= 12) return 'offsuitKingQueen';
  return high - low <= 2 ? 'offsuitConnected' : 'offsuitJunk';
}

/** Groups a canonical hand ("KTs", "AA", "72o") into the type the explanations key on. */
export function classifyHand(hand: string): HandType {
  const high = RANK_VALUE[hand[0] ?? ''] ?? 2;
  const low = RANK_VALUE[hand[1] ?? ''] ?? 2;
  if (hand.length === 2) return classifyPair(high);
  return hand[2] === 's' ? classifySuited(high, low) : classifyOffsuit(high, low);
}

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'] as const;

/** The hand with suit symbols picked from the hand class: "KTs" gives "K♠T♠". */
export function nameHand(hand: string): string {
  const h = hashText(hand);
  const first = h % 4;
  const second = hand.endsWith('s') ? first : (first + 1 + ((h >>> 3) % 3)) % 4;
  return `${hand[0]}${SUIT_SYMBOLS[first]}${hand[1]}${SUIT_SYMBOLS[second]}`;
}

type Tier = 'early' | 'mid' | 'button' | 'sb';

interface SeatWords {
  tier: Tier;
  from: string;
  left: string;
  still: string;
}

const SEAT_WORDS: Record<OpeningSeat, SeatWords> = {
  UTG: {
    tier: 'early',
    from: 'from under the gun',
    left: 'five players still to act',
    still: 'five players are still to act',
  },
  HJ: {
    tier: 'early',
    from: 'from the hijack',
    left: 'four players still to act',
    still: 'four players are still to act',
  },
  CO: {
    tier: 'mid',
    from: 'from the cutoff',
    left: 'three players still to act',
    still: 'three players are still to act',
  },
  BTN: {
    tier: 'button',
    from: 'on the button',
    left: 'only the two blinds still to act',
    still: 'only the two blinds are still to act',
  },
  SB: {
    tier: 'sb',
    from: 'from the small blind',
    left: 'only the big blind still to act',
    still: 'only the big blind is still to act',
  },
};

/** Nine-seat tables: the early seats have more players behind them. HJ and later read as at six seats. */
const NINE_SEAT_WORDS: Record<Exclude<Seat, 'BB'>, SeatWords> = {
  ...SEAT_WORDS,
  UTG: {
    tier: 'early',
    from: 'from under the gun',
    left: 'eight players still to act',
    still: 'eight players are still to act',
  },
  'UTG+1': {
    tier: 'early',
    from: 'from under the gun plus one',
    left: 'seven players still to act',
    still: 'seven players are still to act',
  },
  'UTG+2': {
    tier: 'early',
    from: 'from under the gun plus two',
    left: 'six players still to act',
    still: 'six players are still to act',
  },
  LJ: {
    tier: 'early',
    from: 'from the lojack',
    left: 'five players still to act',
    still: 'five players are still to act',
  },
};

function seatWords(seat: Exclude<Seat, 'BB'>, format: TableFormat): SeatWords {
  if (format === '6max' && seat in SEAT_WORDS) return SEAT_WORDS[seat as OpeningSeat];
  return NINE_SEAT_WORDS[seat];
}

interface Ctx extends SeatWords {
  n: string;
  hand: string;
  /** Plain-words version of how often the hand is raised. */
  freq: string;
}

type Line = (c: Ctx) => string;

function byTier(c: Ctx, early: string, mid: string, button: string, sb: string): string {
  if (c.tier === 'early') return early;
  if (c.tier === 'mid') return mid;
  return c.tier === 'button' ? button : sb;
}

/** Why a hand that plays after the flop is easier or harder to play from this seat. */
function playsBecause(c: Ctx): string {
  return byTier(
    c,
    'it wins big pots when it hits',
    'acting late after the flop helps you play it',
    'you act last after the flop',
    'only one opponent is left to beat',
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const SET_ODDS = 'about one time in eight';

const ALWAYS: Record<HandType, Line[]> = {
  pairHigh: [
    (c) => `${c.n} is a raise every time ${c.from}: a big pair is ahead of most hands anyone else holds.`,
    (c) => `${c.n} is an automatic raise ${c.from}. A pair this high wins a lot of pots on its own, so you want the pot to grow.`,
    (c) =>
      byTier(
        c,
        `Even with ${c.left}, ${c.n} is a raise ${c.from}, because few hands beat a pair this big.`,
        `Even with ${c.left}, ${c.n} is a raise ${c.from}, because few hands beat a pair this big.`,
        `${c.n} is a raise ${c.from}: ${c.still}, and a pair this big beats most of what they hold.`,
        `${c.n} is a raise ${c.from}: ${c.still}, and a pair this big beats most of what it holds.`,
      ),
  ],
  pairMid: [
    (c) => `${c.n} is a raise ${c.from}: a middle pair is already a made hand and needs no help from the flop.`,
    (c) => `${c.n} is raised every time ${c.from}. A middle pair holds up well against two unpaired cards.`,
    (c) => `${c.n} is a raise ${c.from}: it wins pots as it is and gains a lot when the flop brings a third card of its rank.`,
  ],
  pairSmall: [
    (c) => `${c.n} is a raise ${c.from}: small pairs win mostly by making three of a kind on the flop, ${SET_ODDS}.`,
    (c) => `${c.n} is raised every time ${c.from}. A small pair is cheap to play, and it wins a big pot when the flop brings a third card of its rank.`,
    (c) => `${c.n} is a raise ${c.from}: it can win the pot now, or flop three of a kind ${SET_ODDS}.`,
  ],
  suitedAceStrong: [
    (c) => `${c.n} is a raise ${c.from}: a high ace of one suit makes top pair often and can make the best flush.`,
    (c) => `${c.n} is raised every time ${c.from}. It makes strong pairs, and sharing a suit adds the chance of the best flush.`,
    (c) => `${c.n} is a clear raise ${c.from}: both cards are high and share a suit, so it plays well in any pot.`,
  ],
  suitedAce: [
    (c) => `${c.n} is a raise ${c.from}: the ace makes the best flush when the suit shows up, and it leaves opponents less likely to hold a strong ace.`,
    (c) => `${c.n} is a raise ${c.from}. It wins with a flush, and the ace also wins small pots by pairing up.`,
    (c) =>
      c.hand[1] !== undefined && (RANK_VALUE[c.hand[1]] ?? 0) <= 5
        ? `${c.n} is a raise ${c.from}: an ace with a low card makes a straight from ace to five, and a flush when the suit comes.`
        : `${c.n} is a raise ${c.from}: the suit gives it flush chances, and the ace pairs up for top pair.`,
  ],
  suitedBroadway: [
    (c) => `${c.n} is a raise ${c.from}: two high cards of one suit make strong pairs, high straights and high flushes.`,
    (c) => `${c.n} is raised every time ${c.from}. Both cards are ten or higher and share a suit, so it pairs up well and can make a high straight or flush.`,
    (c) => `${c.n} is a raise ${c.from}: it makes top pair often, and the suit adds flush chances when the flop does not pair you.`,
  ],
  suitedKingQueen: [
    (c) => `${c.n} is a raise ${c.from}: the suit gives it flush chances, and ${byTier(c, 'it still makes strong pairs', 'you act late after the flop', 'you act last after the flop', 'only the big blind is left to call')}.`,
    (c) => `${c.n} is raised every time ${c.from}. A suited ${c.hand[0] === 'K' ? 'king' : 'queen'} makes pairs and flushes, though a pair can lose to the same card with a better second card.`,
  ],
  suitedConnector: [
    (c) => `${c.n} is a raise ${c.from}: two cards in a row of one suit make straights and flushes, and ${playsBecause(c)}.`,
    (c) => `${c.n} is raised every time ${c.from}. It misses most flops, but when it hits it makes hands that are hard for others to see coming.`,
  ],
  suitedGapper: [
    (c) => `${c.n} is a raise ${c.from}: cards of one suit with a gap still make straights and flushes, and ${playsBecause(c)}.`,
    (c) => `${c.n} is raised every time ${c.from}. The gap means fewer straights than connected cards, but the suit still gives it flush chances.`,
  ],
  suitedWeak: [
    (c) => `${c.n} is a raise ${c.from}: the suit gives it flush chances, and ${playsBecause(c)}.`,
    (c) => `${c.n} is raised every time ${c.from}, even though it is a weak hand: the suit gives it flush chances.`,
  ],
  offsuitBigAce: [
    (c) => `${c.n} is a raise ${c.from}: an ace with a king or queen makes top pair with a strong second card.`,
    (c) => `${c.n} is raised every time ${c.from}. Few hands that call a raise are ahead of it.`,
  ],
  offsuitBroadway: [
    (c) => `${c.n} is a raise ${c.from}: two high cards make top pair often, and with ${c.left}, that is worth raising.`,
    (c) => `${c.n} is raised every time ${c.from}. It makes top pair often, though a better second card can still beat it.`,
  ],
  offsuitAce: [
    (c) =>
      byTier(
        c,
        `${c.n} is raised every time ${c.from}, even though a better ace beats it.`,
        `${c.n} is raised every time ${c.from}, even though a better ace beats it.`,
        `${c.n} is a raise ${c.from}: with ${c.left}, an ace is often enough to take the pot right away.`,
        `${c.n} is a raise ${c.from}: with ${c.left}, an ace is often enough to take the pot right away.`,
      ),
    (c) =>
      byTier(
        c,
        `${c.n} is a raise ${c.from}: the ace can lose to a better ace after a call, but the chart raises it every time.`,
        `${c.n} is a raise ${c.from}: the ace can lose to a better ace after a call, but the chart raises it every time.`,
        `${c.n} is raised every time ${c.from}. A weak ace can lose to a better one, but ${c.still}, so the raise often wins the pot now.`,
        `${c.n} is raised every time ${c.from}. A weak ace can lose to a better one, but ${c.still}, so the raise often wins the pot now.`,
      ),
  ],
  offsuitKingQueen: [
    (c) =>
      byTier(
        c,
        `${c.n} is raised every time ${c.from}, even though a better second card beats it.`,
        `${c.n} is raised every time ${c.from}, even though a better second card beats it.`,
        `${c.n} is a raise ${c.from}: with ${c.left}, a high card is often enough to take the pot right away.`,
        `${c.n} is a raise ${c.from}: with ${c.left}, a high card is often enough to take the pot right away.`,
      ),
    (c) =>
      byTier(
        c,
        `${c.n} is raised every time ${c.from}, which is unusual for a hand that a better second card beats.`,
        `${c.n} is raised every time ${c.from}, which is unusual for a hand that a better second card beats.`,
        `${c.n} is raised every time ${c.from}. The pair it makes can lose to a better second card, but ${c.still}.`,
        `${c.n} is raised every time ${c.from}. The pair it makes can lose to a better second card, but ${c.still}.`,
      ),
  ],
  offsuitConnected: [
    (c) => `${c.n} is a raise ${c.from}: cards close in rank make straights, and ${playsBecause(c)}.`,
    (c) =>
      byTier(
        c,
        `${c.n} is raised every time ${c.from}. Without a suit it has no flush chances, but cards close in rank make straights.`,
        `${c.n} is raised every time ${c.from}. Without a suit it has no flush chances, but cards close in rank make straights.`,
        `${c.n} is raised every time ${c.from}. Without a suit it has no flush chances, but ${c.still}.`,
        `${c.n} is raised every time ${c.from}. Without a suit it has no flush chances, but ${c.still}.`,
      ),
  ],
  offsuitJunk: [
    (c) =>
      byTier(
        c,
        `${c.n} is raised every time ${c.from}, which is unusual for a hand this weak.`,
        `${c.n} is raised every time ${c.from}, which is unusual for a hand this weak.`,
        `${c.n} is a raise ${c.from}: it is a weak hand, but ${c.still} and a raise often wins the pot now.`,
        `${c.n} is a raise ${c.from}: it is a weak hand, but ${c.still} and a raise often wins the pot now.`,
      ),
    (c) => `${c.n} is raised every time ${c.from}, even though the cards are weak.`,
  ],
};

const SOMETIMES: Record<HandType, Line[]> = {
  pairHigh: [
    (c) =>
      byTier(
        c,
        `a big pair is strong, but with ${c.left} a bigger one can be out there`,
        `a big pair is strong, but with ${c.left} a bigger one can be out there`,
        'a big pair is strong, so this is one of the rare spots where the chart mixes in a fold',
        'a big pair is strong, so this is one of the rare spots where the chart mixes in a fold',
      ),
    () => 'a pair this big is far ahead of most hands, and the chart still keeps both options open',
  ],
  pairMid: [
    (c) =>
      byTier(
        c,
        `with ${c.left}, someone may hold a bigger pair, so a middle pair is only just worth a raise`,
        `with ${c.left}, someone may hold a bigger pair, so a middle pair is only just worth a raise`,
        'a middle pair is decent, but a call from a bigger pair is bad news',
        'a middle pair is decent, but a call from a bigger pair is bad news',
      ),
    () => `a middle pair is decent, but three of a kind on the flop comes only ${SET_ODDS}`,
  ],
  pairSmall: [
    () => `small pairs win mostly by making three of a kind on the flop, ${SET_ODDS}`,
    (c) =>
      byTier(
        c,
        `a small pair is weak against ${c.left}, so it relies on hitting the flop`,
        `a small pair is weak against ${c.left}, so it relies on hitting the flop`,
        'you act last after the flop, but a pair this small still needs help',
        'only the big blind is left, but a pair this small still needs help from the flop',
      ),
  ],
  suitedAceStrong: [
    () => 'a high ace of one suit is strong, but a better ace can beat its pair',
    () => 'it makes the best flush and strong pairs, but this seat is tight enough that the chart mixes in folds',
  ],
  suitedAce: [
    () => 'the suit gives flush chances, but a pair of aces here can lose to a better ace',
    () => 'it makes the best flush when the suit comes, but pairing the ace alone often loses to a better ace',
  ],
  suitedBroadway: [
    () => 'two high cards of one suit make strong hands, but the pairs they make can lose to better ones',
    (c) => (c.tier === 'early' || c.tier === 'mid' ? c.still : 'the suit helps, but its pairs can lose to better ones'),
    (c) => `it often makes top pair, but with ${c.left} a better pair is a real risk`,
  ],
  suitedKingQueen: [
    () => 'the suit gives flush chances, but its pairs often lose to the same card with a better partner',
    (c) =>
      byTier(
        c,
        `with ${c.left}, someone often holds a better ${c.hand[0] === 'K' ? 'king' : 'queen'}`,
        `with ${c.left}, someone may hold a better ${c.hand[0] === 'K' ? 'king' : 'queen'}`,
        'you act last after the flop, which helps, but its pairs can still be beaten',
        'only the big blind is left, but its pairs can still lose to a better second card',
      ),
  ],
  suitedConnector: [
    (c) => `two cards in a row of one suit make straights and flushes, and ${playsBecause(c)}`,
    () => 'it misses most flops, but the straights and flushes it makes are hard for others to see coming',
  ],
  suitedGapper: [
    (c) => `the gap means fewer straights, so it leans on the suit, and ${playsBecause(c)}`,
    () => 'a suit and a gap make fewer straights than connected cards, but the flush chances remain',
  ],
  suitedWeak: [
    () => 'the suit gives flush chances, but cards this low and far apart rarely make anything strong',
    () => 'the suit helps, but the pairs it makes lose to better ones',
  ],
  offsuitBigAce: [
    (c) => `with ${c.left}, someone may hold a better ace`,
    () => 'an ace with a king or queen is strong, but a better ace or a big pair beats it',
  ],
  offsuitBroadway: [
    () => 'it makes top pair often, but a pair can lose to the same card with a better second card',
    (c) => (c.tier === 'early' || c.tier === 'mid' ? c.still : 'a better second card beats its top pair'),
    (c) =>
      byTier(
        c,
        `two high cards make top pair often, but with ${c.left} a better hand is likely behind you`,
        `two high cards make top pair often, but with ${c.left} a better hand is likely behind you`,
        'two high cards make top pair often, but a better second card still beats it',
        'two high cards make top pair often, but a better second card still beats it',
      ),
  ],
  offsuitAce: [
    () => 'an ace with a weak second card loses to any other ace with a better one',
    (c) => (c.tier === 'early' || c.tier === 'mid' ? c.still : 'a weak ace loses to a better ace when called'),
    (c) =>
      byTier(
        c,
        `with ${c.left}, an ace seldom wins alone and loses to a better ace when called`,
        `with ${c.left}, an ace seldom wins alone and loses to a better ace when called`,
        `with ${c.left}, an ace often wins now, but loses to a better ace when called`,
        `with ${c.left}, an ace often wins now, but loses to a better ace when called`,
      ),
  ],
  offsuitKingQueen: [
    () => 'a king or queen with a weak second card loses to the same card with a better partner',
    (c) =>
      byTier(
        c,
        `with ${c.left}, a high card seldom wins on its own and loses a lot when called`,
        `with ${c.left}, a high card seldom wins on its own and loses a lot when called`,
        `with ${c.left}, a high card often wins now, but loses a lot when called`,
        `with ${c.left}, a high card often wins now, but loses a lot when called`,
      ),
  ],
  offsuitConnected: [
    () => 'cards close in rank make straights, but without a suit there are no flush chances',
    () => 'it misses most flops, and without a suit it has fewer ways to win a big pot',
  ],
  offsuitJunk: [
    () => 'it is a weak hand that rarely makes anything strong',
    (c) =>
      byTier(
        c,
        `the hand is weak, and with ${c.left} a raise rarely takes the pot on its own`,
        `the hand is weak, and with ${c.left} a raise rarely takes the pot on its own`,
        `a raise can win now since ${c.still}, but the hand is weak once called`,
        `a raise can win now since ${c.still}, but the hand is weak once called`,
      ),
  ],
};

const NEVER: Record<HandType, Line[]> = {
  pairHigh: [
    () => 'the chart folds it here, which is unusual for a pair this big',
    () => 'it is a big pair, but this spot is an exception in the chart',
  ],
  pairMid: [
    (c) => `with ${c.left}, a bigger pair is likely out there, and a middle pair rarely improves`,
    () => `three of a kind on the flop comes only ${SET_ODDS}, and that is not enough from here`,
  ],
  pairSmall: [
    (c) => `with ${c.left}, a raise often meets a bigger pair, and a small pair rarely improves`,
    () => `three of a kind on the flop comes only ${SET_ODDS}, and that is not enough from here`,
  ],
  suitedAceStrong: [
    () => 'the chart folds it here, which is unusual for an ace with a high card of the same suit',
    () => 'it is a strong hand, but this spot is an exception in the chart',
  ],
  suitedAce: [
    () => 'a flush draw is nice, but a pair of aces often loses to a better ace',
    (c) => `with ${c.left}, an ace with a weak second card runs into too many better hands`,
  ],
  suitedBroadway: [
    (c) => `with ${c.left}, someone often holds a better version of these high cards`,
    () => 'two high cards sound good, but their pairs lose to better ones too often from here',
  ],
  suitedKingQueen: [
    () => 'its pairs often lose to the same card with a better partner, and the suit alone is not enough',
    (c) =>
      byTier(
        c,
        `with ${c.left}, you usually run into a better king or queen`,
        `with ${c.left}, you often run into a better king or queen`,
        'even acting last after the flop, its pairs lose to better ones too often',
        'only the big blind is left, but its pairs lose to better ones too often',
      ),
  ],
  suitedConnector: [
    () => 'low cards of one suit make small straights and flushes, which lose to bigger ones',
    (c) => `it needs the flop to hit it, and with ${c.left} a miss costs chips`,
  ],
  suitedGapper: [
    (c) => `the gap makes straights harder, and with ${c.left} a hand this speculative loses chips`,
    () => 'cards of one suit with a gap hit rarely, and the straights and flushes they make are often small',
  ],
  suitedWeak: [
    () => 'the suit gives flush chances, but cards this low and far apart rarely make anything strong',
    () => 'a small flush or a low pair is the best it usually makes, and both lose to better hands',
  ],
  offsuitBigAce: [
    () => 'the chart folds it here, which is unusual for an ace with a king or queen',
    () => 'it is a strong hand, but this spot is an exception in the chart',
  ],
  offsuitBroadway: [
    () => 'it makes top pair often, but a pair with a better second card beats it',
    (c) => `with ${c.left}, someone may hold your high card with a better second card`,
  ],
  offsuitAce: [
    () => 'an ace with a weak second card loses to any better ace, and someone often has one',
    () => 'it looks strong, but it wins small pots and loses big ones against a better ace',
  ],
  offsuitKingQueen: [
    () => 'a king or queen with a weak second card loses to the same card with a better partner',
    () => 'it wins small pots and loses big ones against the same high card with a better partner',
  ],
  offsuitConnected: [
    () => 'without a suit it has fewer ways to make a flush, and its straights come too rarely',
    () => 'cards close in rank without a suit miss most flops, and its pairs often lose',
  ],
  offsuitJunk: [
    () => 'both cards are too weak to make hands worth playing',
    () => 'the cards are low, far apart and of different suits, so it rarely wins a big pot',
  ],
};

type Head = (c: Ctx, reason: string) => string;

const SOMETIMES_HEADS: Head[] = [
  (c, r) => `${c.n} is a sometimes-raise ${c.from}: ${r}.`,
  (c, r) => `${c.n} is a mixed spot ${c.from}: ${r}.`,
  (c, r) => `${c.n} is borderline ${c.from}: ${r}.`,
];

const MIXED_TAILS: ((c: Ctx) => string)[] = [
  () => 'Raising and folding earn almost the same.',
  (c) => `The chart raises it ${c.freq}, and either choice is fine.`,
  (c) => `Raising and folding are close, and the chart raises it ${c.freq}.`,
];

const MOSTLY_FOLD_TAILS: ((c: Ctx) => string)[] = [
  (c) => `Folding is the usual play here, and the chart raises it only ${c.freq}.`,
  () => 'Folding is the usual play here, and raising is the rare choice.',
];

const MOSTLY_RAISE_TAILS: ((c: Ctx) => string)[] = [
  (c) => `Raising is the usual play here, and the chart raises it ${c.freq}.`,
  () => 'Raising is the usual play here, and folding is the rare choice.',
];

function sometimesTails(raisePct: number): ((c: Ctx) => string)[] {
  if (raisePct < 25) return MOSTLY_FOLD_TAILS;
  return raisePct > 75 ? MOSTLY_RAISE_TAILS : MIXED_TAILS;
}

const NEVER_HEADS: Head[] = [
  (c, r) => `${c.n} is a fold ${c.from}: ${r}.`,
  (c, r) => `${c.n} is not worth raising ${c.from}: ${r}.`,
  (c, r) => `Fold ${c.n} ${c.from}: ${r}.`,
  (c, r) => `${capitalize(c.from)}, ${c.n} is better folded: ${r}.`,
];

/** Fractions the plain-word phrase can round to: [percentage, words]. */
const FRACTIONS: readonly (readonly [number, string])[] = [
  [5, 'one time in twenty'],
  [10, 'one time in ten'],
  [100 / 7, 'one time in seven'],
  [20, 'one time in five'],
  [25, 'one time in four'],
  [100 / 3, 'one time in three'],
  [40, 'two times in five'],
  [50, 'half the time'],
  [60, 'three times in five'],
  [200 / 3, 'two times in three'],
  [75, 'three times in four'],
  [80, 'four times in five'],
  [600 / 7, 'six times in seven'],
  [90, 'nine times in ten'],
  [95, 'nineteen times in twenty'],
];

/**
 * How often a hand is raised, in plain words. The one shared wording for the drill and the
 * hand explanations. "every time" only from 99.5% and "never" only up to 0.5%; just inside
 * those, 95% to 99.5% is "almost every time" and 0.5% to 5% is "almost never". In between it
 * is the nearest simple fraction (never more than about 5 points off), such as "about one
 * time in four".
 */
export function describeFrequency(raisePct: number): string {
  if (raisePct >= 99.5) return 'every time';
  if (raisePct >= 95) return 'almost every time';
  if (raisePct <= 0.5) return 'never';
  if (raisePct <= 5) return 'almost never';
  let best = FRACTIONS[0];
  for (const entry of FRACTIONS) {
    if (Math.abs(entry[0] - raisePct) < Math.abs(best[0] - raisePct)) best = entry;
  }
  return `about ${best[1]}`;
}

/** Percentages where the grade, the chart state or the wording changes. */
const EDGES = [0.5, 5, 25, 50, 75, 95, 99.5] as const;

/**
 * The percentage to print next to the words. Whole percentages, except within 1 point of a
 * grade edge, where it is cut (not rounded) to one decimal place, so the number shown never
 * lands on the other side of the edge from the true value. "5.0" prints as "5".
 */
export function describePercent(raisePct: number): string {
  const value = Math.min(100, Math.max(0, raisePct));
  const nearEdge = EDGES.some((edge) => Math.abs(value - edge) < 1);
  if (!nearEdge) return `${Math.round(value)}%`;
  const cut = Math.floor(value * 10 + 1e-9) / 10;
  return `${Number.isInteger(cut) ? cut : cut.toFixed(1)}%`;
}

/** Why a raise of `n` big blinds costs what it costs; says nothing about how often it is used. */
function sizeSentence(openSizeBb: number): string {
  if (openSizeBb >= 3) {
    return `At ${openSizeBb} big blinds the raise risks more chips to win the same blinds.`;
  }
  return `At ${openSizeBb} big blinds the raise risks fewer chips to win the same blinds.`;
}

/** Keeps "every time" and "automatic" for 99.5% and above; a hand just under that is not absolute. */
function softenAlways(line: string): string {
  return line.replace(/every time/g, 'almost every time').replace(/an automatic raise/g, 'almost an automatic raise');
}

function pick<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length] as T;
}

function buildLine(state: OpenState, ctx: Ctx, seed: number, type: HandType, raisePct: number): string {
  if (state === 'always') {
    const line = pick(ALWAYS[type], seed)(ctx);
    return raisePct >= 99.5 ? line : softenAlways(line);
  }
  const reasons = state === 'sometimes' ? SOMETIMES[type] : NEVER[type];
  const heads = state === 'sometimes' ? SOMETIMES_HEADS : NEVER_HEADS;
  const reason = pick(reasons, seed >>> 2)(ctx);
  const head = pick(heads, seed >>> 5)(ctx, reason);
  return state === 'sometimes' ? `${head} ${pick(sometimesTails(raisePct), seed >>> 8)(ctx)}` : head;
}

/**
 * What to say about a close decision. No hand-type reason: the choice was a coin flip for the
 * model, so there is no poker lesson in which way it went.
 */
export function explainCloseHand(raisePct: number): string {
  const side = raisePct >= 50 ? 'raises' : 'folds';
  return `The chart ${side} this hand, but only just. Raising and folding are worth almost the same here, so there is no poker lesson in which way it went.`;
}

/**
 * One sentence about a single hand from a single seat, built from the arguments only (no
 * randomness, no network). Works for all 169 hands and every opening seat of either table format. The BB has no
 * opening chart, so it gets the seat sentence.
 */
export function explainHand(input: ExplainHandInput): string {
  const { seat, hand, raisePct, openSizeBb, format = '6max' } = input;
  if (seat === 'BB') return BB_TEXT;
  if (input.close) return explainCloseHand(raisePct);
  const state = classifyOpen(raisePct);
  const seed = hashText(`${seat}|${hand}|${state}`);
  const ctx: Ctx = {
    ...seatWords(seat, format),
    n: input.handLabel ?? nameHand(hand),
    hand,
    freq: describeFrequency(raisePct),
  };
  const line = buildLine(state, ctx, seed, classifyHand(hand), raisePct);
  const addSize = state === 'sometimes' && openSizeBb !== 2.5 && seed % 2 === 0;
  return addSize ? `${line} ${sizeSentence(openSizeBb + (seat === 'SB' ? 0.5 : 0))}` : line;
}
