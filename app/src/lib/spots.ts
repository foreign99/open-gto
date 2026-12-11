import { cardFromString } from '@schema/postflop-chunk';
import {
  ALSO_PLAYED_MIN,
  type ActionFrequencies,
  type CommonSpotsContent,
  type OptionType,
  type Spot,
  type SpotAnswer,
  type SpotGroup,
  type SpotMatchup,
  type SpotOption,
  type SpotQuestion,
  type SpotStreet,
  type SpotVariation,
  type OtherHand,
} from '@schema/spots.types';
import rawContent from '../content/spots/common-spots.json';
import type { CardFace, Suit } from './drill';

/**
 * Common spots: the reviewed content file, read without changing a word of it, and the small
 * amount of logic the screens need (order, neighbours, grading, which line to show).
 * The content is checked at build time (`validate-content.mjs`), so nothing here re-checks it.
 */

export const SPOTS: CommonSpotsContent = rawContent as unknown as CommonSpotsContent;

/** The note shown once on every spot page. */
export const GENERAL_NOTE = SPOTS.generalNote;

/** Spots in learner order: group by group, as the groups list them. */
export function orderedSpots(content: CommonSpotsContent = SPOTS): Spot[] {
  const byId = new Map(content.spots.map((spot) => [spot.id, spot]));
  return content.groups.flatMap((group) => group.spots.flatMap((id) => byId.get(id) ?? []));
}

export interface SpotGroupView {
  group: SpotGroup;
  spots: Spot[];
}

export function groupedSpots(content: CommonSpotsContent = SPOTS): SpotGroupView[] {
  const byId = new Map(content.spots.map((spot) => [spot.id, spot]));
  return content.groups.map((group) => ({ group, spots: group.spots.flatMap((id) => byId.get(id) ?? []) }));
}

export function getSpot(id: string, content: CommonSpotsContent = SPOTS): Spot | undefined {
  return content.spots.find((spot) => spot.id === id);
}

export function isSpotId(id: string): boolean {
  return getSpot(id) !== undefined;
}

/** The place of a spot in the learner order, counting from 1, and the neighbours either side. */
export function spotPlace(id: string, content: CommonSpotsContent = SPOTS) {
  const ordered = orderedSpots(content);
  const index = ordered.findIndex((spot) => spot.id === id);
  return {
    number: index + 1,
    total: ordered.length,
    previous: index > 0 ? ordered[index - 1] : undefined,
    next: index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : undefined,
  };
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

const SUITS: readonly string[] = ['s', 'h', 'd', 'c'];

/** "Ah" as a card face for the shared card component. */
export function faceOf(card: string): CardFace {
  const suit = SUITS.includes(card[1]) ? (card[1] as Suit) : 's';
  return { rank: card[0], suit };
}

/** The board as the numbers the Explore board band draws. */
export function boardNumbers(board: readonly string[]): number[] {
  return board.map(cardFromString);
}

const SUIT_SYMBOL: Readonly<Record<string, string>> = { s: '♠', h: '♥', d: '♦', c: '♣' };

/** "Ks" as "K♠". */
export function cardText(card: string): string {
  return `${card[0]}${SUIT_SYMBOL[card[1]] ?? ''}`;
}

export function cardsText(cards: readonly string[]): string {
  return cards.map(cardText).join('');
}

// ---------------------------------------------------------------------------
// The node on screen: the spot itself, or one of its variations
// ---------------------------------------------------------------------------

/** Everything the top of the page and the reveal draw for one node. */
export interface SpotView {
  /** "base" for the spot itself, otherwise the variation id. */
  key: string;
  label: string;
  matchup: SpotMatchup;
  hero: readonly string[];
  board: readonly string[];
  street: SpotStreet;
  potBb: number;
  toCallBb: number;
  stacksBb: Readonly<Record<string, number>>;
  question: SpotQuestion;
  answer: SpotAnswer;
  otherHands: readonly OtherHand[];
  caveat: string | null;
  line: readonly string[];
  /** The contrast sentence of a variation; absent on the spot itself. */
  contrast?: string;
}

export const BASE_KEY = 'base';

export function variationsOf(spot: Spot): SpotVariation[] {
  return spot.whatChangesIt.filter((change): change is SpotVariation => change.kind === 'variation' && change.published === true);
}

const DEALT_STEP = /^(Flop|Turn|River) .+\.$/;

/**
 * The steps so far for a variation. A variation that restates the line uses its own. One that
 * does not shares the spot's steps, with the dealt-card steps ("Flop K♠7♦2♣.") rewritten from
 * the variation's own board so the text never names a card that is not on screen.
 */
export function lineFor(spot: Spot, variation?: SpotVariation): readonly string[] {
  if (!variation) return spot.line;
  if (variation.line) return variation.line;
  return spot.line.map((step) => {
    const match = DEALT_STEP.exec(step);
    if (!match) return step;
    const word = match[1];
    const cards = word === 'Flop' ? variation.board.slice(0, 3) : word === 'Turn' ? variation.board.slice(3, 4) : variation.board.slice(4, 5);
    return cards.length > 0 ? `${word} ${cardsText(cards)}.` : step;
  });
}

export function viewOf(spot: Spot, key: string): SpotView {
  const variation = key === BASE_KEY ? undefined : variationsOf(spot).find((entry) => entry.variation === key);
  if (!variation) {
    return {
      key: BASE_KEY,
      label: 'This spot',
      matchup: spot.matchup,
      hero: spot.hero,
      board: spot.board,
      street: spot.street,
      potBb: spot.potBb,
      toCallBb: spot.toCallBb,
      stacksBb: spot.stacksBb,
      question: spot.question,
      answer: spot.answer,
      otherHands: spot.otherHands,
      caveat: spot.caveat,
      line: spot.line,
    };
  }
  return {
    key: variation.variation,
    label: variation.label,
    matchup: variation.matchup,
    hero: variation.hero,
    board: variation.board,
    street: variation.street,
    potBb: variation.potBb,
    toCallBb: variation.toCallBb,
    stacksBb: variation.stacksBb,
    question: variation.question,
    answer: variation.answer,
    otherHands: variation.otherHands ?? [],
    caveat: variation.caveat ?? null,
    line: lineFor(spot, variation),
    contrast: variation.text,
  };
}

// ---------------------------------------------------------------------------
// Grading and wording
// ---------------------------------------------------------------------------

export type PickGrade = 'most' | 'also' | 'rare';

export interface PickResult {
  grade: PickGrade;
  /** How often the solve plays the picked action, 0 to 1. */
  share: number;
}

/** The action the solve plays most often; the first one listed wins a tie. */
export function mostFrequentAction(freq: ActionFrequencies): string {
  let best = '';
  let top = -1;
  for (const [action, share] of Object.entries(freq)) {
    if (share > top) {
      best = action;
      top = share;
    }
  }
  return best;
}

/**
 * The grade of a pick: "most" when it is the most frequent action, "also" when the solve plays
 * it at least a quarter of the time, otherwise "rare". The share is always the solve's own.
 */
export function gradePick(freq: ActionFrequencies, pick: string): PickResult {
  const share = freq[pick] ?? 0;
  if (pick === mostFrequentAction(freq)) return { grade: 'most', share };
  return { grade: share >= ALSO_PLAYED_MIN ? 'also' : 'rare', share };
}

/** A whole-number percentage: 0.9925 is 99. */
export function wholePercent(share: number): number {
  return Math.round(share * 100);
}

/** The note shown under a frequency list whose shown whole numbers do not add up to 100. */
export const ROUNDING_NOTE = 'Rounded figures may not add up to 100.';

/** True when the whole-number percentages shown for these actions do not add up to 100. */
export function roundedFiguresMissHundred(options: readonly { action: string }[], freq: ActionFrequencies): boolean {
  const total = options.reduce((sum, option) => sum + wholePercent(freq[option.action] ?? 0), 0);
  return total !== 100;
}

// ---------------------------------------------------------------------------
// Action names: bets by their share of the pot, amounts second
// ---------------------------------------------------------------------------

/** Bet sizes with a name, as a percentage of the pot. A size within POT_SHARE_SLACK of one takes its name. */
const POT_SHARE_WORDS: ReadonlyArray<readonly [number, string]> = [
  [25, 'a quarter of the pot'],
  [100 / 3, 'a third of the pot'],
  [50, 'half the pot'],
  [200 / 3, 'two thirds of the pot'],
  [75, 'three quarters of the pot'],
  [100, 'the pot'],
  [125, 'one and a quarter times the pot'],
  [150, 'one and a half times the pot'],
  [200, 'twice the pot'],
];
const POT_SHARE_SLACK = 2;

/** "a third of the pot" for 33.09; a size with no name is "40% of the pot". */
export function potShareWords(pctPot: number): string {
  const named = POT_SHARE_WORDS.find(([pct]) => Math.abs(pct - pctPot) <= POT_SHARE_SLACK);
  return named ? named[1] : `${Math.round(pctPot)}% of the pot`;
}

/** Big blinds to one place, without a trailing zero: 1.82 is "1.8 bb", 6.03 is "6 bb". */
export function bbText(amount: number): string {
  return `${Math.round(amount * 10) / 10} bb`;
}

/** An answer as the screens name it. `name` leads; `amount` (big blinds) is shown after it, smaller. */
export interface NamedOption extends SpotOption {
  name: string;
  amount: string | null;
  /** The name with the amount in brackets: "Bet a third of the pot (1.8 bb)". */
  text: string;
  /** The name inside a sentence, without the amount: "bet a third of the pot". */
  inSentence: string;
}

function nameOf(option: SpotOption, potBb: number): Pick<NamedOption, 'name' | 'amount'> {
  const amount = bbText(option.amountBb);
  switch (option.type) {
    case 'fold':
      return { name: 'Fold', amount: null };
    case 'check':
      return { name: 'Check', amount: null };
    case 'call':
      return { name: `Call ${amount}`, amount: null };
    case 'raise':
      return { name: `Raise to ${amount}`, amount: null };
    case 'allin':
      return { name: 'All-in', amount };
    case 'bet': {
      const pct = option.pctPot ?? (potBb > 0 ? (option.amountBb / potBb) * 100 : 0);
      return { name: `Bet ${potShareWords(pct)}`, amount };
    }
  }
}

/** The answers of one node with their names. The pot is used only when the content gives no pot share. */
export function namedOptions(options: readonly SpotOption[], potBb: number): NamedOption[] {
  return options.map((option) => {
    const { name, amount } = nameOf(option, potBb);
    return {
      ...option,
      name,
      amount,
      text: amount ? `${name} (${amount})` : name,
      inSentence: `${name.charAt(0).toLowerCase()}${name.slice(1)}`,
    };
  });
}

/** The named answer for the solve's action label, if the node offers it. */
export function optionOf(options: readonly NamedOption[], action: string): NamedOption | undefined {
  return options.find((option) => option.action === action);
}

export interface ValueGap {
  /** The action the solve plays most often, and the runner up by frequency. */
  top: string;
  second: string;
  /** Value of the top action minus the value of the second, in big blinds. */
  gapBb: number;
  /** True only when the content says the gap is small and both actions pass the 25% rule. */
  valuesAreClose: boolean;
}

export function valueGapOf(answer: SpotAnswer): ValueGap {
  const main = answer.freq.main;
  const secondShare = main[answer.secondByFrequency] ?? 0;
  const topShare = main[answer.mostFrequent] ?? 0;
  return {
    top: answer.mostFrequent,
    second: answer.secondByFrequency,
    gapBb: answer.valueGapBb,
    valuesAreClose: answer.smallValueGap && topShare >= ALSO_PLAYED_MIN && secondShare >= ALSO_PLAYED_MIN,
  };
}

/** Big blinds to two places, or three when the gap would round to nothing. */
export function formatBb(value: number): string {
  const size = Math.abs(value);
  return size > 0 && size < 0.01 ? size.toFixed(3) : size.toFixed(2);
}

// ---------------------------------------------------------------------------
// Frequency bar tones
// ---------------------------------------------------------------------------

export type Tone = 'fold' | 'passive' | 'small' | 'big' | 'allin';

const TYPE_TONE: Partial<Record<OptionType, Tone>> = { fold: 'fold', check: 'passive', call: 'passive', allin: 'allin' };

/**
 * A tone for each answer, by what it does: folds are grey, checks and calls teal, the smaller
 * bet or raise orange, the bigger red, an all-in amber. The bar never relies on the tone
 * alone: every segment has its own label and percentage.
 */
export function tonesOf(options: readonly SpotOption[]): Map<string, Tone> {
  const sizes = options.filter((option) => option.type === 'bet' || option.type === 'raise').sort((a, b) => a.amountBb - b.amountBb);
  const tones = new Map<string, Tone>();
  for (const option of options) {
    const fixed = TYPE_TONE[option.type];
    if (fixed) tones.set(option.action, fixed);
    else tones.set(option.action, sizes.length > 1 && sizes[sizes.length - 1] === option ? 'big' : 'small');
  }
  return tones;
}

/** The keys that choose an answer besides the numbers: F for a fold and R for the raise. */
export function shortcutKeys(options: readonly SpotOption[]): Map<string, number> {
  const keys = new Map<string, number>();
  options.forEach((option, index) => {
    keys.set(String(index + 1), index);
    if (option.type === 'fold') keys.set('f', index);
    if (option.type === 'raise') keys.set('r', index);
  });
  return keys;
}

const SEAT_WORDS: Readonly<Record<string, string>> = {
  BTN: 'button',
  BB: 'big blind',
  SB: 'small blind',
  CO: 'cutoff',
  HJ: 'hijack',
  LJ: 'lojack',
  UTG: 'under the gun',
};

/** A seat code in plain words: "BB" is "big blind"; `capital` gives "Big blind". */
export function seatWords(code: string, capital = false): string {
  const word = SEAT_WORDS[code] ?? code;
  return capital ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word;
}
