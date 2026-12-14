import {
  ACTION_KINDS,
  ANTE_TYPES,
  HAND_FORMAT,
  HAND_KINDS,
  HAND_LIMITS,
  HAND_SCHEMA_VERSION,
  HAND_STATUSES,
  HAND_UNITS,
  STREETS,
  type ActionKind,
  type ActionNote,
  type Hand,
  type HandAction,
  type HandGame,
  type HandSeat,
  type HandShowdown,
  type HandStreet,
  type HoleCards,
  type PotWinners,
  type ShownHand,
  type Street,
} from '@schema/hand.types';
import { isCardText } from '../cards';
import { migrateHand } from './migrate';
import { isRecordAmount } from './money';
import { cloneJson, isPlainObject, reject, Rejected, withUnknownFields, type JsonObject } from './raw';
import { findRepeatedCard, validateHand } from './replay';

/**
 * `parseHand` is the one door every hand comes through: storage, a file, a share link, Drive.
 * It never throws. It rebuilds a fresh hand from known keys only, refuses anything outside
 * the format, cuts text to the limits, and then replays the hand with the engine so an
 * illegal hand is rejected with a plain reason (a hand from a newer version is not replayed).
 * Reasons never repeat the input's text.
 */

export type ParseFailureCode =
  /** Not a hand, or a field is wrong or too big. */
  | 'invalid'
  /** The record is well formed but its actions are not legal, or its status is not honest. */
  | 'illegal'
  /** Written by a newer app that says older apps cannot read it. Keep `raw` untouched. */
  | 'needs-newer-version';

export type ParseResult =
  | {
      ok: true;
      hand: Hand;
      /** A safe copy of the input as read, with unknown fields. Store it next to the hand; never render it. */
      raw: JsonObject;
      /** True when the hand is from a newer version of the format: show it, do not edit it. */
      readOnly: boolean;
      /** The version the hand was written with when it was migrated up, else null. */
      migratedFrom: number | null;
    }
  | { ok: false; code: ParseFailureCode; reason: string; raw: JsonObject | null };

export interface ParseOptions {
  /**
   * Replay the hand with the engine (default true). Turn off only to read a hand the engine
   * would refuse. Hands from a newer version (`readOnly`) are never replayed.
   */
  replay?: boolean;
}

type Obj = Record<string, unknown>;

// ---------------------------------------------------------------- readers

// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const CONTROL_CHARACTERS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const LONE_SURROGATES = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const LINK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CURRENCY = /^[A-Z]{3}$/;
const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?Z$/;

const own = (object: Obj, key: string): unknown => (Object.hasOwn(object, key) ? object[key] : undefined);

function object(value: unknown, label: string): Obj {
  return isPlainObject(value) ? value : reject(`${label} must be an object`);
}

function list(value: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(value)) return reject(`${label} must be a list`);
  return value.length <= max ? value : reject(`${label} has too many items`);
}

function integer(value: unknown, label: string, min: number, max: number): number {
  const ok = typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
  return ok ? value : reject(`${label} must be a whole number from ${min} to ${max}`);
}

function amount(value: unknown, label: string, { positive = false } = {}): number {
  const ok = isRecordAmount(value, HAND_LIMITS.maxAmount) && (!positive || value > 0);
  return ok ? value : reject(`${label} must be ${positive ? 'more than zero' : 'zero or more'}, at most ${HAND_LIMITS.maxAmount} with two decimals`);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : reject(`${label} is not one of the known values`);
}

function boolean(value: unknown, label: string): boolean {
  return typeof value === 'boolean' ? value : reject(`${label} must be true or false`);
}

/** Text from untrusted input: control and bidirectional override characters removed, cut to `max`. */
export function cleanText(value: string, max: number, multiline = false): string {
  let text = value.replace(/\r\n?/g, '\n');
  text = multiline ? text.replace(/\t/g, ' ') : text.replace(/\s+/g, ' ').trim();
  text = text.replace(CONTROL_CHARACTERS, '');
  return text.slice(0, max).replace(LONE_SURROGATES, '');
}

function text(value: unknown, label: string, max: number, multiline = false): string {
  return typeof value === 'string' ? cleanText(value, max, multiline) : reject(`${label} must be text`);
}

function optionalText(object_: Obj, key: string, label: string, max: number, multiline = false): string {
  const value = own(object_, key);
  return value === undefined ? '' : text(value, label, max, multiline);
}

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function dateText(value: unknown, label: string): string {
  const match = typeof value === 'string' ? DATE.exec(value) : null;
  return match && isRealDate(+match[1], +match[2], +match[3]) ? (value as string) : reject(`${label} must be a date like 2026-12-09`);
}

function timestamp(value: unknown, label: string): string {
  const match = typeof value === 'string' ? TIMESTAMP.exec(value) : null;
  const ok = match && isRealDate(+match[1], +match[2], +match[3]) && +match[4] < 24 && +match[5] < 60 && +match[6] < 60;
  return ok ? (value as string) : reject(`${label} must be a time like 2026-12-09T21:14:03.120Z`);
}

function card(value: unknown, label: string): string {
  return isCardText(value) ? value : reject(`${label} is not a card`);
}

function holeCards(value: unknown, label: string): HoleCards | null {
  if (value === null || value === undefined) return null;
  const cards = list(value, label, 2);
  if (cards.length !== 2) return reject(`${label} must be two cards or null`);
  return [card(cards[0], label), card(cards[1], label)];
}

// ---------------------------------------------------------------- the record

function readGame(value: unknown): HandGame {
  const game = object(value, 'game');
  if (own(game, 'variant') !== 'nlhe') reject("Only no-limit hold'em hands can be read");
  const ante = object(own(game, 'ante') ?? { type: 'none', amount: 0 }, 'ante');
  const anteType = oneOf(own(ante, 'type'), ANTE_TYPES, 'ante type');
  const straddleValue = own(game, 'straddle');
  const straddle = straddleValue == null ? null : { amount: amount(own(object(straddleValue, 'straddle'), 'amount'), 'straddle', { positive: true }) };
  const smallBlind = amount(own(game, 'smallBlind'), 'small blind', { positive: true });
  const bigBlind = amount(own(game, 'bigBlind'), 'big blind', { positive: true });
  if (smallBlind > bigBlind) reject('The small blind is more than the big blind');
  if (straddle && straddle.amount <= bigBlind) reject('The straddle must be more than the big blind');
  const unit = oneOf(own(game, 'unit'), HAND_UNITS, 'unit');
  const currencyValue = own(game, 'currency');
  const currency =
    currencyValue === undefined
      ? undefined
      : typeof currencyValue === 'string' && CURRENCY.test(currencyValue)
        ? currencyValue
        : reject('currency must be three upper-case letters');
  if (currency && unit !== 'chips') reject('A currency can only be set on a chips hand');
  return {
    variant: 'nlhe',
    tableSize: integer(own(game, 'tableSize'), 'table size', 2, HAND_LIMITS.maxSeats),
    unit,
    ...(currency ? { currency } : {}),
    smallBlind,
    bigBlind,
    ante: { type: anteType, amount: anteType === 'none' ? 0 : amount(own(ante, 'amount'), 'ante') },
    straddle,
    stakesLabel: optionalText(game, 'stakesLabel', 'stakes', HAND_LIMITS.stakesLabel),
  };
}

function readSeats(value: unknown, tableSize: number): HandSeat[] {
  const items = list(value, 'seats', HAND_LIMITS.maxSeats);
  if (items.length < 2) reject('A hand needs at least two players');
  const seen = new Set<number>();
  let heroes = 0;
  const seats = items.map((item): HandSeat => {
    const entry = object(item, 'A seat');
    const seat = integer(own(entry, 'seat'), 'A seat number', 1, tableSize);
    if (seen.has(seat)) reject(`Seat ${seat} is used twice`);
    seen.add(seat);
    const heroValue = own(entry, 'hero');
    const hero = heroValue === undefined ? false : boolean(heroValue, `Seat ${seat} hero`);
    heroes += hero ? 1 : 0;
    const name = optionalText(entry, 'name', `Seat ${seat} name`, HAND_LIMITS.name);
    return {
      seat,
      stack: amount(own(entry, 'stack'), `Seat ${seat} stack`, { positive: true }),
      ...(hero ? { hero: true as const } : {}),
      ...(name ? { name } : {}),
      cards: holeCards(own(entry, 'cards'), `Seat ${seat} cards`),
    };
  });
  if (heroes > 1) reject('More than one seat is marked as the hero');
  return seats.sort((a, b) => a.seat - b.seat);
}

function readAction(value: unknown, tableSize: number): HandAction {
  const entry = object(value, 'An action');
  const seat = integer(own(entry, 'seat'), 'An action seat', 1, tableSize);
  const act: ActionKind = oneOf(own(entry, 'act'), ACTION_KINDS, 'An action');
  const allInValue = own(entry, 'allIn');
  const allIn = allInValue === undefined ? false : boolean(allInValue, 'allIn');
  const action: { seat: number; act: ActionKind; to?: number; allIn?: true } = { seat, act };
  if (act === 'bet' || act === 'raise') action.to = amount(own(entry, 'to'), `Seat ${seat} ${act} amount`, { positive: true });
  if (allIn) action.allIn = true;
  return action;
}

const CARDS_ON_STREET: Readonly<Record<Street, number>> = { preflop: 0, flop: 3, turn: 1, river: 1 };

function readStreet(value: unknown, tableSize: number): HandStreet {
  const entry = object(value, 'A street');
  const street = oneOf(own(entry, 'street'), STREETS, 'A street');
  const cardsValue = own(entry, 'cards');
  const cards = cardsValue === undefined ? undefined : list(cardsValue, `The ${street} cards`, 3).map((c) => card(c, `A ${street} card`));
  if (cards && cards.length !== CARDS_ON_STREET[street]) reject(`The ${street} must have ${CARDS_ON_STREET[street]} cards`);
  const actions = list(own(entry, 'actions') ?? [], `The ${street} actions`, HAND_LIMITS.actionsPerStreet).map((a) => readAction(a, tableSize));
  return { street, ...(cards ? { cards } : {}), actions };
}

function readStreets(value: unknown, tableSize: number): HandStreet[] {
  const streets = list(value, 'streets', STREETS.length).map((s) => readStreet(s, tableSize));
  streets.forEach((entry, i) => {
    if (STREETS.indexOf(entry.street) <= (i === 0 ? -1 : STREETS.indexOf(streets[i - 1].street))) reject('The streets are repeated or out of order');
  });
  const actionCount = streets.reduce((sum, s) => sum + s.actions.length, 0);
  return actionCount <= HAND_LIMITS.actionsPerHand ? streets : reject('The hand has too many actions');
}

function readShown(value: unknown, tableSize: number): ShownHand {
  const entry = object(value, 'A shown hand');
  const mucked = own(entry, 'mucked');
  return {
    seat: integer(own(entry, 'seat'), 'A shown seat', 1, tableSize),
    cards: holeCards(own(entry, 'cards'), 'Shown cards'),
    mucked: mucked === undefined ? false : boolean(mucked, 'mucked'),
  };
}

function readWinners(value: unknown, tableSize: number): PotWinners {
  const entry = object(value, 'A pot winner entry');
  const seats = list(own(entry, 'seats'), 'Winning seats', HAND_LIMITS.maxSeats).map((s) => integer(s, 'A winning seat', 1, tableSize));
  return { pot: integer(own(entry, 'pot'), 'A pot number', 0, HAND_LIMITS.maxSeats - 1), seats };
}

function readShowdown(value: unknown, tableSize: number): HandShowdown {
  if (value === undefined || value === null) return { shown: [], winners: [] };
  const showdown = object(value, 'showdown');
  const shown = list(own(showdown, 'shown') ?? [], 'shown', HAND_LIMITS.maxSeats).map((s) => readShown(s, tableSize));
  const winners = list(own(showdown, 'winners') ?? [], 'winners', HAND_LIMITS.maxSeats).map((w) => readWinners(w, tableSize));
  return { shown, winners };
}

function readActionNotes(value: unknown, streets: readonly HandStreet[]): ActionNote[] {
  const notes: ActionNote[] = [];
  const seen = new Set<string>();
  for (const item of list(value ?? [], 'actionNotes', HAND_LIMITS.actionNotes)) {
    const entry = object(item, 'An action note');
    const street = oneOf(own(entry, 'street'), STREETS, 'An action note street');
    const index = integer(own(entry, 'index'), 'An action note index', 0, HAND_LIMITS.actionsPerStreet);
    const body = text(own(entry, 'text'), 'An action note', HAND_LIMITS.actionNote, true);
    const target = streets.find((s) => s.street === street)?.actions[index];
    if (!target || !body || seen.has(`${street}#${index}`)) continue;
    seen.add(`${street}#${index}`);
    notes.push({ street, index, text: body });
  }
  return notes;
}

function readTags(value: unknown): string[] {
  const tags: string[] = [];
  for (const item of list(value ?? [], 'tags', HAND_LIMITS.arrayItems)) {
    const tag = text(item, 'A tag', HAND_LIMITS.tagLength);
    if (tag && !tags.includes(tag) && tags.length < HAND_LIMITS.tags) tags.push(tag);
  }
  return tags;
}

function readLinkIds(value: unknown, label: string): string[] {
  const ids: string[] = [];
  for (const item of list(value ?? [], label, HAND_LIMITS.arrayItems)) {
    if (typeof item === 'string' && LINK_ID.test(item) && !ids.includes(item) && ids.length < HAND_LIMITS.links) ids.push(item);
  }
  return ids;
}

function readLinks(value: unknown): Hand['links'] {
  const links = value === undefined || value === null ? {} : object(value, 'links');
  return { lessons: readLinkIds(own(links, 'lessons'), 'lesson links'), spots: readLinkIds(own(links, 'spots'), 'spot links') };
}

function readHand(raw: Obj): Hand {
  const game = readGame(own(raw, 'game'));
  const seats = readSeats(own(raw, 'seats'), game.tableSize);
  const button = integer(own(raw, 'button'), 'The button', 1, game.tableSize);
  if (!seats.some((s) => s.seat === button)) reject('The button is not on a seat that is dealt in');
  const streets = readStreets(own(raw, 'streets'), game.tableSize);
  const id = own(raw, 'id');
  return {
    format: HAND_FORMAT,
    schemaVersion: integer(own(raw, 'schemaVersion'), 'schemaVersion', 1, 1_000_000),
    minReaderVersion: integer(own(raw, 'minReaderVersion'), 'minReaderVersion', 1, 1_000_000),
    id: typeof id === 'string' && SAFE_ID.test(id) ? id : reject('The hand id must be 1 to 64 letters, digits, dashes or underscores'),
    rev: integer(own(raw, 'rev'), 'rev', 0, 1_000_000_000),
    createdAt: timestamp(own(raw, 'createdAt'), 'createdAt'),
    updatedAt: timestamp(own(raw, 'updatedAt'), 'updatedAt'),
    status: oneOf(own(raw, 'status'), HAND_STATUSES, 'status'),
    kind: oneOf(own(raw, 'kind'), HAND_KINDS, 'kind'),
    playedOn: dateText(own(raw, 'playedOn'), 'playedOn'),
    title: optionalText(raw, 'title', 'title', HAND_LIMITS.title),
    game,
    button,
    seats,
    streets,
    showdown: readShowdown(own(raw, 'showdown'), game.tableSize),
    notes: optionalText(raw, 'notes', 'notes', HAND_LIMITS.notes, true),
    actionNotes: readActionNotes(own(raw, 'actionNotes'), streets),
    tags: readTags(own(raw, 'tags')),
    links: readLinks(own(raw, 'links')),
  };
}

// ---------------------------------------------------------------- the door

const failure = (code: ParseFailureCode, reason: string, raw: JsonObject | null = null): ParseResult => ({ ok: false, code, reason, raw });

function checkVersions(raw: JsonObject): { schemaVersion: number; minReaderVersion: number } {
  if (raw.format !== HAND_FORMAT) return reject('This is not a GTO Libre hand');
  const schemaVersion = integer(raw.schemaVersion, 'schemaVersion', 1, 1_000_000);
  const minReaderVersion = integer(raw.minReaderVersion, 'minReaderVersion', 1, 1_000_000);
  if (minReaderVersion > schemaVersion) reject('minReaderVersion is newer than schemaVersion');
  return { schemaVersion, minReaderVersion };
}

function readSafely(input: unknown, options: ParseOptions): ParseResult {
  const cloned = cloneJson(input);
  if (!isPlainObject(cloned)) return failure('invalid', 'A hand must be an object');
  const raw = cloned as JsonObject;
  const { schemaVersion, minReaderVersion } = checkVersions(raw);
  if (minReaderVersion > HAND_SCHEMA_VERSION) {
    return failure('needs-newer-version', 'Needs a newer version of GTO Libre', raw);
  }
  const migrated = schemaVersion < HAND_SCHEMA_VERSION;
  const hand = readHand(migrated ? migrateHand(raw, schemaVersion) : raw);
  const duplicate = findRepeatedCard(hand);
  if (duplicate) return failure('invalid', duplicate, raw);
  // A hand from a newer version may use a rule this engine lacks, so it is not replayed: it
  // opens read-only instead of failing as illegal. The checks above still apply to it.
  const readOnly = schemaVersion > HAND_SCHEMA_VERSION;
  if (options.replay !== false && !readOnly) {
    const verdict = validateHand(hand);
    if (!verdict.ok) return failure('illegal', verdict.reason, raw);
  }
  return { ok: true, hand, raw, readOnly, migratedFrom: migrated ? schemaVersion : null };
}

/**
 * Reads one hand from untrusted input (an already parsed value). Never throws. Returns the
 * rebuilt `hand`, the safe copy `raw` with any fields this version does not know (use
 * `withUnknownFields` when saving), and `readOnly` for hands from a newer version.
 */
export function parseHand(input: unknown, options: ParseOptions = {}): ParseResult {
  try {
    return readSafely(input, options);
  } catch (error) {
    return failure('invalid', error instanceof Rejected ? error.message : 'The hand could not be read');
  }
}

/** Reads one hand from JSON text. Refuses text over `HAND_LIMITS.jsonChars` before parsing it. */
export function parseHandText(source: unknown, options: ParseOptions = {}): ParseResult {
  if (typeof source !== 'string') return failure('invalid', 'A hand file must be text');
  if (source.length > HAND_LIMITS.jsonChars) return failure('invalid', 'The hand file is too big');
  try {
    return parseHand(JSON.parse(source.replace(/^\uFEFF/, '')), options);
  } catch {
    return failure('invalid', 'The hand file is not valid JSON');
  }
}

/** The JSON object to store or export: the hand plus the unknown fields of the `raw` it was read from. */
export function handToJson(hand: Hand, raw: JsonObject | null = null): JsonObject {
  return withUnknownFields(JSON.parse(JSON.stringify(hand)) as JsonObject, raw);
}
