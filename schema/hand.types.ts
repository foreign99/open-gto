/**
 * The hand record: one hand a player recorded in GTO Libre. Version 1.
 *
 * `hand.schema.json` describes the same shape; `app/src/lib/hands/parse.ts` (`parseHand`) is
 * the only way a hand from storage, a file or a link becomes a `Hand`. Keep the three in step
 * (a test checks the limits and the names that can drift).
 *
 * MONEY. Amounts in the record are in the hand's unit (`game.unit`: big blinds or chips) with
 * at most two decimals. The engine counts in whole hundredths of that unit.
 *
 * WHAT THE UI MUST DO WITH TEXT. Every string in a hand is untrusted: it may come from an
 * imported file or a share link. `title`, `notes`, action note `text`, seat `name`, `tags`
 * and `game.stakesLabel` are free text. Show them only as text (React text nodes or
 * `textContent`). Never `dangerouslySetInnerHTML`, never Markdown, never build a link, a
 * `href`, a route or a `style` from them. `links.lessons` and `links.spots` are ids, not
 * addresses: look each one up in the app's own content and show nothing when it is unknown;
 * build the route from the content entry, never from the id string. `id` is safe to use as a
 * storage key and a DOM id (letters, digits, `_` and `-`), but not as a route without
 * encoding. The parser removes control and bidirectional override characters and cuts
 * text to the limits below; it does not escape anything, because escaping is the output's job.
 */

export const HAND_FORMAT = 'gto-libre-hand' as const;
export const HAND_SCHEMA_VERSION = 1;

/** Sizes the parser enforces. A hand over any limit of count or size is refused; text is cut. */
export const HAND_LIMITS = {
  /** Characters of JSON text for one hand. */
  jsonChars: 1_000_000,
  /** Nesting depth of the whole object, unknown fields included. */
  depth: 10,
  /** Values (objects, arrays, strings, numbers) in the whole object, unknown fields included. */
  nodes: 20_000,
  /** Keys in any one object. */
  keys: 200,
  /** Items in any one array. */
  arrayItems: 2_000,
  /** Characters in any one string of the raw object kept for unknown fields. */
  rawStringChars: 10_000,
  title: 120,
  notes: 5_000,
  actionNote: 1_000,
  actionNotes: 500,
  name: 40,
  stakesLabel: 40,
  tags: 20,
  tagLength: 32,
  links: 20,
  linkLength: 64,
  idLength: 64,
  /** Actions in one street, and in the whole hand. */
  actionsPerStreet: 300,
  actionsPerHand: 1_000,
  /** Amounts: stacks, blinds, antes, bets. */
  maxAmount: 1_000_000_000,
  amountDecimals: 2,
  maxSeats: 9,
} as const;

export type HandStatus = 'draft' | 'complete' | 'ends-early';
export type HandKind = 'played' | 'built';
export type HandUnit = 'bb' | 'chips';
export type HandCurrency = 'USD';
export type AnteType = 'none' | 'every' | 'bb';
export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type ActionKind = 'fold' | 'check' | 'call' | 'bet' | 'raise';

export const HAND_STATUSES: readonly HandStatus[] = ['draft', 'complete', 'ends-early'];
export const HAND_KINDS: readonly HandKind[] = ['played', 'built'];
export const HAND_UNITS: readonly HandUnit[] = ['bb', 'chips'];
export const HAND_CURRENCIES: readonly HandCurrency[] = ['USD'];
export const ANTE_TYPES: readonly AnteType[] = ['none', 'every', 'bb'];
export const STREETS: readonly Street[] = ['preflop', 'flop', 'turn', 'river'];
export const ACTION_KINDS: readonly ActionKind[] = ['fold', 'check', 'call', 'bet', 'raise'];

/** Two characters: rank `A K Q J T 9 8 7 6 5 4 3 2`, suit `s h d c`. */
export type CardText = string;
export type HoleCards = readonly [CardText, CardText];

export interface HandGame {
  variant: 'nlhe';
  /** Physical seats at the table, 2 to 9. */
  tableSize: number;
  unit: HandUnit;
  /** Optional currency when `unit` is `'chips'` (for example `'USD'`). Absent on plain chips and big blind hands. */
  currency?: HandCurrency;
  smallBlind: number;
  bigBlind: number;
  ante: { type: AnteType; amount: number };
  /** One under-the-gun straddle, or null. */
  straddle: { amount: number } | null;
  stakesLabel: string;
}

export interface HandSeat {
  /** Physical seat number, 1 to `tableSize`, clockwise. Empty seats are absent. */
  seat: number;
  stack: number;
  hero?: true;
  name?: string;
  /** Known hole cards, or null when unknown. */
  cards: HoleCards | null;
}

/**
 * One action. `bet` and `raise` carry `to`: the player's total chips in on this street after
 * the action. `call` carries no amount. `allIn` marks an action that puts the whole stack in;
 * the validator checks it against the stack.
 */
export interface HandAction {
  seat: number;
  act: ActionKind;
  to?: number;
  allIn?: true;
}

export interface HandStreet {
  street: Street;
  /** Cards dealt for this street: three on the flop, one on the turn and river. Never on preflop. */
  cards?: readonly CardText[];
  actions: readonly HandAction[];
}

export interface ShownHand {
  seat: number;
  /** The cards shown, or null for "not shown". Must be null when the seat's cards are in `seats`. */
  cards: HoleCards | null;
  mucked: boolean;
}

/** `pot` is 0 for the main pot, 1 for the first side pot, and so on. */
export interface PotWinners {
  pot: number;
  seats: readonly number[];
}

export interface HandShowdown {
  shown: readonly ShownHand[];
  /** Stored only for pots whose winners cannot be worked out from known cards. */
  winners: readonly PotWinners[];
}

export interface ActionNote {
  street: Street;
  /** Index into that street's `actions`. */
  index: number;
  text: string;
}

export interface Hand {
  format: typeof HAND_FORMAT;
  schemaVersion: number;
  minReaderVersion: number;
  id: string;
  /** Counts edits; goes up by one on every save. */
  rev: number;
  createdAt: string;
  updatedAt: string;
  status: HandStatus;
  kind: HandKind;
  /** Calendar date, `YYYY-MM-DD`. */
  playedOn: string;
  title: string;
  game: HandGame;
  /** Seat number of the button. Must be a seat in `seats`. */
  button: number;
  seats: readonly HandSeat[];
  streets: readonly HandStreet[];
  showdown: HandShowdown;
  notes: string;
  actionNotes: readonly ActionNote[];
  tags: readonly string[];
  links: { lessons: readonly string[]; spots: readonly string[] };
}

/** What the engine needs to deal a hand: everything before the first action. */
export type HandSetup = Pick<Hand, 'game' | 'button' | 'seats'>;
