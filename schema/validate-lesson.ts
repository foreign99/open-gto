import {
  OPENING_SEATS_9MAX,
  ALL_CANONICAL_HANDS,
  SEATS_6MAX,
  SEATS_9MAX,
  type HandFrequencies,
  type TableFormat,
} from './preflop.types.ts';
import {
  clearFoldHands,
  clearRaiseHands,
  closeHands,
  MIN_HANDS_PER_KIND,
  MIN_PICK_HANDS,
  mixedHands,
} from './chart-hands.ts';
import {
  CARD_PATTERN,
  CHART_HAND_KINDS,
  HAND_KINDS,
  isLessonIdSyntax,
  LESSON_FORMATS,
  LESSON_LINKS,
  MAX_BOARD_CARDS,
  MAX_LESSON_ID_LENGTH,
  MAX_STEPS,
  MIN_BOARD_CARDS,
  MIN_STEPS,
  QUESTION_KINDS,
  READY_QUESTION_KINDS,
  READY_STEP_KINDS,
  SEAT_RULES,
  STEP_KINDS,
  STREETS,
  TABLE_SHOWS,
  TRUTH_CLASSES,
} from './lesson.types.ts';

/**
 * Checks "Start from the basics" content. Every problem names where it is, in words a
 * content author can follow: `step 3 "The blinds" > answer.seat: ...`. Nothing here throws:
 * any value, however wrong, gives a list of problems.
 */

export interface ValidationIssue {
  /** Where the problem is: a step or question, then the field inside it. */
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}

/** A problem in one file of the content folder. */
export interface ContentIssue extends ValidationIssue {
  file: string;
}

const MAX_TITLE = 80;
const MAX_LINE = 200;
const MAX_TEXT = 700;
const MAX_OPTION = 80;
const MAX_MINUTES = 30;
const MAX_ASK_COUNT = 10;
const OPTION_RANGE = [2, 6] as const;
const MAX_FIND_HANDS = 5;

const SIX_SEATS: readonly string[] = SEATS_6MAX;
const NINE_SEATS: readonly string[] = SEATS_9MAX;
const CHART_SEATS: readonly string[] = OPENING_SEATS_9MAX;
/** Screens that can lead to a lesson (plan, section 2.1). The entry points task may rename them but must keep this list. */
const SCREEN_KEYS: readonly string[] = ['learn', 'hand-detail', 'practise-setup', 'practise-hand', 'practise-result', 'practise-summary'];
const HAND_SET = new Set<string>(ALL_CANONICAL_HANDS);
const ALL_FORMATS: readonly TableFormat[] = ['6max', '9max'];

/** The same dash rules as the copy test for the app source. */
const DASH_PROBLEMS: readonly [string, RegExp][] = [
  ['an em dash', /—|&mdash;/],
  ['an en dash', /–|&ndash;/],
  ['a spaced hyphen used as a dash', /\s-\s/],
  ['a double hyphen', /\s--\s|\w--\w/],
];

interface Ctx {
  loc: string;
  errors: ValidationIssue[];
}

type Obj = Record<string, unknown>;

function isRecord(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function get(obj: Obj, key: string): unknown {
  return Object.hasOwn(obj, key) ? obj[key] : undefined;
}

function fail(ctx: Ctx, field: string, message: string): void {
  const path = field ? (ctx.loc ? `${ctx.loc} > ${field}` : field) : ctx.loc;
  ctx.errors.push({ path, message });
}

function quote(value: unknown): string {
  if (value === undefined) return 'missing';
  const json = JSON.stringify(value);
  return json === undefined ? String(value) : json.length > 60 ? `${json.slice(0, 57)}...` : json;
}

function isOneOf(list: readonly unknown[], value: unknown): boolean {
  return list.includes(value);
}

function oneOf(values: readonly string[]): string {
  return values.map((v) => `"${v}"`).join(', ');
}

/** Reports every key of `obj` that is not in `allowed`, so a misspelt field is not silently ignored. */
function rejectUnknownKeys(ctx: Ctx, obj: Obj, allowed: readonly string[], prefix = ''): void {
  for (const key of Object.keys(obj)) {
    if (allowed.includes(key)) continue;
    fail(ctx, `${prefix}${key}`, `unknown field. The fields allowed here are: ${allowed.join(', ')}`);
  }
}

function readObject(ctx: Ctx, parent: Obj, field: string): Obj | undefined {
  const value = get(parent, field);
  if (isRecord(value)) return value;
  fail(ctx, field, `must be an object (got ${quote(value)})`);
  return undefined;
}

function readArray(ctx: Ctx, parent: Obj, field: string, label = field): unknown[] | undefined {
  const value = get(parent, field);
  if (Array.isArray(value)) return value;
  fail(ctx, label, `must be a list (got ${quote(value)})`);
  return undefined;
}

/** Control characters and invisible marks that can reorder or hide the text beside them. */
// eslint-disable-next-line no-control-regex -- the point is to match control characters
const HIDDEN_CHARACTER = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;

function checkCopy(ctx: Ctx, field: string, text: string): void {
  const hidden = HIDDEN_CHARACTER.exec(text);
  if (hidden) fail(ctx, field, `contains a hidden or control character at position ${hidden.index}`);
  for (const [name, pattern] of DASH_PROBLEMS) {
    if (pattern.test(text)) fail(ctx, field, `contains ${name}; write the sentence without one`);
  }
}

/** A required, non-empty line of user-facing text no longer than `max`. */
function readText(ctx: Ctx, parent: Obj, field: string, max: number): string | undefined {
  const value = get(parent, field);
  if (typeof value !== 'string' || value.trim() === '') {
    fail(ctx, field, `must be a non-empty piece of text (got ${quote(value)})`);
    return undefined;
  }
  if (value.length > max) fail(ctx, field, `is ${value.length} characters long; the limit is ${max}`);
  checkCopy(ctx, field, value);
  return value;
}

function readId(ctx: Ctx, value: unknown, field: string): string | undefined {
  if (isLessonIdSyntax(value)) return value;
  fail(ctx, field, `must be lower case words joined by hyphens, up to ${MAX_LESSON_ID_LENGTH} characters (got ${quote(value)})`);
  return undefined;
}

function readInteger(ctx: Ctx, parent: Obj, field: string, min: number, max: number, label = field): number | undefined {
  const value = get(parent, field);
  if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) return value;
  fail(ctx, label, `must be a whole number from ${min} to ${max} (got ${quote(value)})`);
  return undefined;
}

function readChoice(ctx: Ctx, parent: Obj, field: string, allowed: readonly string[], label = field): string | undefined {
  const value = get(parent, field);
  if (typeof value === 'string' && allowed.includes(value)) return value;
  fail(ctx, label, `must be one of ${oneOf(allowed)} (got ${quote(value)})`);
  return undefined;
}

/** The table sizes a piece of content can be shown at, from its `formats` and its table. */
function formatsFor(formats: readonly TableFormat[] | undefined, tableFormat: unknown): TableFormat[] {
  if (formats && formats.length > 0) return [...formats];
  if (tableFormat === '9max') return ['9max'];
  if (tableFormat === '6max') return ['6max'];
  return ['6max', '9max'];
}

/** What to do about a nine-seat name in content that can be shown at six seats. */
function nineSeatAdvice(ctx: Ctx, tableless: boolean): string {
  if (!ctx.loc.startsWith('step ')) return 'Set "formats" to ["9max"] so it is never asked at a six-seat table';
  return tableless ? 'Use a seat every table has' : 'Set table.format to "9max", or use a seat every table has';
}

/**
 * A seat name that exists at every table size the content is shown at. `tableless` is for a
 * step field (a grid) that has no table to give a size.
 */
function checkSeat(ctx: Ctx, field: string, value: unknown, formats: readonly TableFormat[], tableless = false): void {
  if (typeof value !== 'string' || !NINE_SEATS.includes(value)) {
    fail(ctx, field, `must be a seat name: ${oneOf(NINE_SEATS)} (got ${quote(value)})`);
    return;
  }
  if (formats.includes('6max') && !SIX_SEATS.includes(value)) {
    fail(ctx, field, `"${value}" exists only at nine seats. ${nineSeatAdvice(ctx, tableless)}`);
  }
}

const TABLE_FIELDS = ['format', 'show', 'inHand', 'hero', 'named', 'namedOnRight', 'board'];

/** Where a table is used, which decides what it may say. */
interface TableUse {
  /** True on a `table-tap` step, the only place seats can be named by a right answer. */
  namesOnRight: boolean;
}

function checkTable(ctx: Ctx, parent: Obj, field: string, formats: readonly TableFormat[], use: TableUse): Obj | undefined {
  const table = readObject(ctx, parent, field);
  if (!table) return undefined;
  rejectUnknownKeys(ctx, table, TABLE_FIELDS, `${field}.`);
  const format = get(table, 'format');
  if (!isOneOf(LESSON_FORMATS, format)) {
    fail(ctx, `${field}.format`, `must be one of ${oneOf(LESSON_FORMATS)} (got ${quote(format)})`);
  }
  checkUniqueList(ctx, table, 'show', `${field}.show`, (v) => isOneOf(TABLE_SHOWS, v), oneOf(TABLE_SHOWS));
  checkInHand(ctx, table, field, formats);
  checkHero(ctx, table, field, formats);
  checkNaming(ctx, table, field, formats, use);
  checkBoard(ctx, table, field);
  return table;
}

function checkHero(ctx: Ctx, table: Obj, field: string, formats: readonly TableFormat[]): void {
  const hero = get(table, 'hero');
  if (hero === undefined) return;
  checkSeat(ctx, `${field}.hero`, hero, formats);
  const inHand = get(table, 'inHand');
  if (Array.isArray(inHand) && typeof hero === 'string' && !inHand.includes(hero)) {
    fail(ctx, `${field}.hero`, `"${hero}" has folded at this table (it is not in ${field}.inHand)`);
  }
}

/** `"all"`, or a list of seats that exist at every table size the content is shown at. May be empty. */
function checkSeatSelection(ctx: Ctx, table: Obj, key: string, field: string, formats: readonly TableFormat[]): void {
  const value = get(table, key);
  if (value === undefined || value === 'all') return;
  if (!Array.isArray(value)) {
    fail(ctx, `${field}.${key}`, `must be "all" or a list of seat names (got ${quote(value)})`);
    return;
  }
  value.forEach((seat) => checkSeat(ctx, `${field}.${key}`, seat, formats));
  if (new Set(value).size !== value.length) fail(ctx, `${field}.${key}`, 'lists the same seat twice');
}

/** The seats named before the answer: everyone unless `named` says otherwise. `invalid` is a value already reported. */
function namedBefore(table: Obj | undefined): readonly unknown[] | 'all' | 'invalid' {
  const named = table ? get(table, 'named') : undefined;
  if (Array.isArray(named)) return named;
  return named === undefined || named === 'all' ? 'all' : 'invalid';
}

function checkNaming(ctx: Ctx, table: Obj, field: string, formats: readonly TableFormat[], use: TableUse): void {
  checkSeatSelection(ctx, table, 'named', field, formats);
  checkSeatSelection(ctx, table, 'namedOnRight', field, formats);
  const shown = get(table, 'show');
  const badShow = shown !== undefined && !(Array.isArray(shown) && shown.length > 0); // reported already
  if (Array.isArray(get(table, 'named')) && !badShow && !(Array.isArray(shown) && shown.includes('dealer'))) {
    fail(ctx, `${field}.show`, 'must include "dealer" when some seats are unnamed: they are described by where they sit compared with the D marker');
  }
  if (!Object.hasOwn(table, 'namedOnRight')) return;
  if (!use.namesOnRight) {
    fail(ctx, `${field}.namedOnRight`, 'is only for a "table-tap" step: it names seats once the step is answered right');
    return;
  }
  const before = namedBefore(table);
  if (before === 'invalid') return;
  const after = get(table, 'namedOnRight');
  const already = before === 'all' ? after !== undefined : Array.isArray(after) && after.some((seat) => before.includes(seat));
  if (already) fail(ctx, `${field}.namedOnRight`, 'lists a seat that is already named in "named"');
}

function checkBoard(ctx: Ctx, table: Obj, field: string): void {
  const board = get(table, 'board');
  if (board === undefined) return;
  const path = `${field}.board`;
  const valid = Array.isArray(board) && board.length >= MIN_BOARD_CARDS && board.length <= MAX_BOARD_CARDS;
  if (!valid) return fail(ctx, path, `must be ${MIN_BOARD_CARDS} to ${MAX_BOARD_CARDS} cards such as "Qs" or "7d" (got ${quote(board)})`);
  for (const card of board) {
    if (typeof card !== 'string' || !CARD_PATTERN.test(card)) {
      fail(ctx, path, `"${String(card)}" is not a card. Write the rank (A K Q J T 9 to 2) then the suit (s h d c), such as "Qs"`);
    }
  }
  if (new Set(board).size !== board.length) fail(ctx, path, 'lists the same card twice');
}

function checkUniqueList(
  ctx: Ctx,
  parent: Obj,
  key: string,
  field: string,
  isValid: (value: unknown) => boolean,
  expected: string,
): void {
  const value = get(parent, key);
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length === 0) {
    fail(ctx, field, `must be a non-empty list (got ${quote(value)})`);
    return;
  }
  value.forEach((item) => {
    if (!isValid(item)) fail(ctx, field, `each entry must be ${expected} (got ${quote(item)})`);
  });
  if (new Set(value).size !== value.length) fail(ctx, field, 'lists the same entry twice');
}

function checkInHand(ctx: Ctx, table: Obj, field: string, formats: readonly TableFormat[]): void {
  const inHand = get(table, 'inHand');
  if (inHand === undefined) return;
  if (!Array.isArray(inHand) || inHand.length === 0) {
    fail(ctx, `${field}.inHand`, `must be a non-empty list of seat names (got ${quote(inHand)})`);
    return;
  }
  inHand.forEach((seat) => checkSeat(ctx, `${field}.inHand`, seat, formats));
  if (new Set(inHand).size !== inHand.length) fail(ctx, `${field}.inHand`, 'lists the same seat twice');
}

/** A seat the player must tap cannot be named on the table before the tap. */
function checkNotGivenAway(ctx: Ctx, seat: unknown, table: Obj | undefined): void {
  if (typeof seat !== 'string') return;
  if (table === undefined && ctx.loc.startsWith('step ')) return; // the missing table is reported on its own
  const named = namedBefore(table);
  if (named === 'invalid') return;
  if (named === 'all' || named.includes(seat)) {
    fail(ctx, 'table.named', `"${seat}" is named before the player taps it, which gives the answer away. List only the seats the player has already learned, for example "named": []`);
  }
}

/** Answer to a tap-a-seat step or question: a named seat, or a rule computed from the table. */
function checkSeatAnswer(ctx: Ctx, parent: Obj, formats: readonly TableFormat[], table: Obj | undefined): void {
  const answer = readObject(ctx, parent, 'answer');
  if (!answer) return;
  const inHand = table ? get(table, 'inHand') : undefined;
  if (Object.hasOwn(answer, 'seat')) {
    rejectUnknownKeys(ctx, answer, ['seat'], 'answer.');
    const seat = get(answer, 'seat');
    checkSeat(ctx, 'answer.seat', seat, formats);
    if (Array.isArray(inHand) && typeof seat === 'string' && !inHand.includes(seat)) {
      fail(ctx, 'answer.seat', `"${seat}" has folded at this table (it is not in table.inHand)`);
    }
    checkNotGivenAway(ctx, seat, table);
    return;
  }
  if (!Object.hasOwn(answer, 'rule')) return fail(ctx, 'answer', 'needs either "seat" or "rule"');
  const rule = readChoice(ctx, answer, 'rule', SEAT_RULES, 'answer.rule');
  if (rule === undefined) return;
  if (rule === 'nextButton') {
    rejectUnknownKeys(ctx, answer, ['rule'], 'answer.');
    const shown = table ? get(table, 'show') : undefined;
    if (!Array.isArray(shown) || !shown.includes('dealer')) {
      fail(ctx, 'table.show', 'must include "dealer" for the rule "nextButton", so the player can see the button');
    }
    return;
  }
  rejectUnknownKeys(ctx, answer, ['rule', 'street'], 'answer.');
  readChoice(ctx, answer, 'street', STREETS, 'answer.street');
  if (Array.isArray(inHand) && inHand.length < 2) {
    fail(ctx, 'table.inHand', 'needs at least two seats in table.inHand for a "who acts" question');
  }
}

function checkChoiceOptions(ctx: Ctx, parent: Obj): string[] {
  const options = readArray(ctx, parent, 'options');
  if (!options) return [];
  const [min, max] = OPTION_RANGE;
  if (options.length < min || options.length > max) {
    fail(ctx, 'options', `needs ${min} to ${max} options (has ${options.length})`);
  }
  options.forEach((option, i) => {
    if (typeof option !== 'string' || option.trim() === '' || option.length > MAX_OPTION) {
      fail(ctx, `options[${i + 1}]`, `must be text of 1 to ${MAX_OPTION} characters (got ${quote(option)})`);
    } else {
      checkCopy(ctx, `options[${i + 1}]`, option);
    }
  });
  if (new Set(options).size !== options.length) fail(ctx, 'options', 'has two options with the same text');
  return options.filter((option): option is string => typeof option === 'string');
}

/** Players still to act after `seat`, as `playersToAct` in app/src/lib/drill.ts counts them. */
function playersBehind(seat: string, format: TableFormat): number {
  const seats: readonly string[] = format === '9max' ? NINE_SEATS : SIX_SEATS;
  return seats.length - 1 - seats.indexOf(seat);
}

/** The right option of a `playersToAct` rule is the one whose text is the count, at every table size. */
function checkPlayersToActOptions(ctx: Ctx, seat: unknown, options: readonly string[], formats: readonly TableFormat[]): void {
  if (typeof seat !== 'string') return;
  for (const format of formats) {
    const seats: readonly string[] = format === '9max' ? NINE_SEATS : SIX_SEATS;
    if (!seats.includes(seat)) continue;
    const count = playersBehind(seat, format);
    if (!options.includes(String(count))) {
      const size = format === '6max' ? 'six' : 'nine';
      fail(ctx, 'options', `has no option "${count}", the number of players still to act after ${seat} at ${size} seats. Add it, or limit the question with "formats"`);
    }
  }
}

function checkChoiceAnswer(ctx: Ctx, parent: Obj, options: readonly string[], formats: readonly TableFormat[]): void {
  const answer = readObject(ctx, parent, 'answer');
  if (!answer) return;
  if (Object.hasOwn(answer, 'key')) {
    rejectUnknownKeys(ctx, answer, ['key'], 'answer.');
    readInteger(ctx, answer, 'key', 0, Math.max(options.length - 1, 0), 'answer.key');
    return;
  }
  if (get(answer, 'rule') === 'playersToAct') {
    rejectUnknownKeys(ctx, answer, ['rule', 'seat'], 'answer.');
    checkSeat(ctx, 'answer.seat', get(answer, 'seat'), formats);
    if (options.length > 0) checkPlayersToActOptions(ctx, get(answer, 'seat'), options, formats);
    return;
  }
  fail(ctx, 'answer', 'must be {"key": <number of the right option, counting from 0>} or {"rule": "playersToAct", "seat": ...}');
}

/** The chart a grid step draws: a seat (or the player's own), and whether the seat can be switched. */
function checkGrid(ctx: Ctx, parent: Obj, formats: readonly TableFormat[]): void {
  const value = get(parent, 'grid');
  if (value === undefined) return;
  const grid = readObject(ctx, parent, 'grid');
  if (!grid) return;
  rejectUnknownKeys(ctx, grid, ['seat', 'seatSwitch'], 'grid.');
  const seat = get(grid, 'seat');
  if (seat !== 'player') {
    checkSeat(ctx, 'grid.seat', seat, formats, true);
    if (typeof seat === 'string' && NINE_SEATS.includes(seat) && !CHART_SEATS.includes(seat)) {
      fail(ctx, 'grid.seat', 'the big blind has no opening chart; pick a seat that opens, or "player"');
    }
  }
  const seatSwitch = get(grid, 'seatSwitch');
  if (seatSwitch !== undefined && typeof seatSwitch !== 'boolean') {
    fail(ctx, 'grid.seatSwitch', `must be true or false (got ${quote(seatSwitch)})`);
  }
}

function checkGridFindAnswer(ctx: Ctx, parent: Obj): void {
  const answer = readObject(ctx, parent, 'answer');
  if (!answer) return;
  rejectUnknownKeys(ctx, answer, ['hands', 'pick'], 'answer.');
  const hasHands = Object.hasOwn(answer, 'hands');
  if (hasHands === Object.hasOwn(answer, 'pick')) {
    return fail(ctx, 'answer', 'needs exactly one of "hands" (named hands) or "pick" (a kind of hand chosen at run time)');
  }
  if (!hasHands) {
    const pick = readChoice(ctx, answer, 'pick', HAND_KINDS, 'answer.pick');
    if (pick !== undefined && CHART_HAND_KINDS.includes(pick as (typeof HAND_KINDS)[number]) && !isRecord(get(parent, 'grid'))) {
      fail(ctx, 'answer.pick', `"pick": "${pick}" reads the chart, so the step needs "grid": {"seat": ...}`);
    }
    return;
  }
  const hands = get(answer, 'hands');
  const valid = Array.isArray(hands) && hands.length >= 1 && hands.length <= MAX_FIND_HANDS;
  if (!valid) return fail(ctx, 'answer.hands', `must be a list of 1 to ${MAX_FIND_HANDS} hands such as "AKs" (got ${quote(hands)})`);
  for (const hand of hands) {
    if (typeof hand !== 'string' || !HAND_SET.has(hand)) {
      fail(ctx, 'answer.hands', `"${String(hand)}" is not a starting hand. Write pairs as "77", suited as "AKs", offsuit as "T9o", high card first`);
    }
  }
  if (new Set(hands).size !== hands.length) fail(ctx, 'answer.hands', 'lists the same hand twice');
}

function checkGridReadAnswer(ctx: Ctx, parent: Obj, formats: readonly TableFormat[]): void {
  const answer = readObject(ctx, parent, 'answer');
  if (!answer) return;
  rejectUnknownKeys(ctx, answer, ['chart', 'seat'], 'answer.');
  if (get(answer, 'chart') !== 'raiseOrFold') fail(ctx, 'answer.chart', `must be "raiseOrFold" (got ${quote(get(answer, 'chart'))})`);
  const seat = get(answer, 'seat');
  checkSeat(ctx, 'answer.seat', seat, formats);
  if (typeof seat === 'string' && NINE_SEATS.includes(seat) && !CHART_SEATS.includes(seat)) {
    fail(ctx, 'answer.seat', 'the big blind has no opening chart; pick a seat that opens');
  }
}

export const STEP_FIELDS: Record<string, readonly string[]> = {
  text: ['kind', 'heading', 'text', 'table', 'grid', 'link'],
  'table-tap': ['kind', 'heading', 'text', 'ask', 'table', 'answer', 'onRight'],
  'table-order': ['kind', 'heading', 'text', 'ask', 'table', 'order'],
  'grid-find': ['kind', 'heading', 'text', 'ask', 'grid', 'answer', 'onRight'],
  'grid-read': ['kind', 'heading', 'text', 'ask', 'answer', 'onRight'],
  choice: ['kind', 'heading', 'text', 'ask', 'table', 'options', 'answer', 'onRight'],
};

export const QUESTION_FIELDS: Record<string, readonly string[]> = {
  'table-tap': ['kind', 'ask', 'why', 'formats', 'table', 'answer'],
  'grid-find': ['kind', 'ask', 'why', 'formats', 'grid', 'answer'],
  'grid-read': ['kind', 'ask', 'why', 'formats', 'answer'],
  choice: ['kind', 'ask', 'why', 'formats', 'table', 'options', 'answer'],
};

/** Fields every interactive step carries: the instruction and the feedback for a right answer. */
function checkStepText(ctx: Ctx, step: Obj, kind: string): void {
  readText(ctx, step, 'heading', MAX_TITLE);
  readText(ctx, step, 'text', MAX_TEXT);
  if (kind === 'text') return;
  readText(ctx, step, 'ask', MAX_LINE);
  if (kind !== 'table-order') readText(ctx, step, 'onRight', MAX_LINE);
}

/** The kind-specific part of a step or question, shared by both. */
function checkAnswerPart(ctx: Ctx, item: Obj, kind: string, formats: readonly TableFormat[], table: Obj | undefined): void {
  if (kind === 'table-tap') checkSeatAnswer(ctx, item, formats, table);
  if (kind === 'grid-find') checkGridFindAnswer(ctx, item);
  if (kind === 'grid-read') checkGridReadAnswer(ctx, item, formats);
  if (kind === 'choice') checkChoiceAnswer(ctx, item, checkChoiceOptions(ctx, item), formats);
}

function stepLocation(index: number, step: Obj): string {
  const heading = get(step, 'heading');
  return typeof heading === 'string' ? `step ${index + 1} "${heading}"` : `step ${index + 1}`;
}

function validateStep(errors: ValidationIssue[], step: unknown, index: number): void {
  if (!isRecord(step)) {
    errors.push({ path: `step ${index + 1}`, message: `must be an object (got ${quote(step)})` });
    return;
  }
  const ctx: Ctx = { loc: stepLocation(index, step), errors };
  const kind = get(step, 'kind');
  if (typeof kind !== 'string' || !isOneOf(STEP_KINDS, kind)) {
    return fail(ctx, 'kind', `must be one of ${oneOf(STEP_KINDS)} (got ${quote(kind)}). Other kinds arrive in release 2`);
  }
  rejectUnknownKeys(ctx, step, STEP_FIELDS[kind] ?? []);
  checkStepText(ctx, step, kind);
  const formats = formatsFor(undefined, tableFormatOf(step));
  const hasTable = kind === 'table-tap' || kind === 'table-order' || (STEP_FIELDS[kind].includes('table') && Object.hasOwn(step, 'table'));
  const table = hasTable ? checkTable(ctx, step, 'table', formats, { namesOnRight: kind === 'table-tap' }) : undefined;
  if (kind === 'table-order') readChoice(ctx, step, 'order', STREETS);
  if (kind === 'text' && Object.hasOwn(step, 'table') && Object.hasOwn(step, 'grid')) {
    fail(ctx, 'grid', 'a text step shows a table or a grid, not both');
  }
  if (kind === 'text' && Object.hasOwn(step, 'link')) readChoice(ctx, step, 'link', LESSON_LINKS);
  if (STEP_FIELDS[kind].includes('grid')) checkGrid(ctx, step, ALL_FORMATS);
  checkAnswerPart(ctx, step, kind, formats, table);
}

function tableFormatOf(item: Obj): unknown {
  const table = get(item, 'table');
  return isRecord(table) ? get(table, 'format') : undefined;
}

function checkQuestionFormats(ctx: Ctx, question: Obj): TableFormat[] | undefined {
  const value = get(question, 'formats');
  if (value === undefined) return undefined;
  const valid = Array.isArray(value) && value.length > 0 && value.every((f) => f === '6max' || f === '9max');
  if (!valid || new Set(value).size !== value.length) {
    fail(ctx, 'formats', `must list "6max", "9max" or both, once each (got ${quote(value)})`);
    return undefined;
  }
  return value as TableFormat[];
}

function questionLocation(index: number, question: Obj): string {
  const ask = get(question, 'ask');
  const label = typeof ask === 'string' ? ` "${ask.length > 40 ? `${ask.slice(0, 37)}...` : ask}"` : '';
  return `question ${index + 1} of the pool${label}`;
}

/** Checks one pool question. Returns the table sizes it can be asked at, or undefined when it is too broken to tell. */
function validateQuestion(errors: ValidationIssue[], question: unknown, index: number): TableFormat[] | undefined {
  if (!isRecord(question)) {
    errors.push({ path: `question ${index + 1} of the pool`, message: `must be an object (got ${quote(question)})` });
    return undefined;
  }
  const ctx: Ctx = { loc: questionLocation(index, question), errors };
  const kind = get(question, 'kind');
  if (typeof kind !== 'string' || !isOneOf(QUESTION_KINDS, kind)) {
    fail(ctx, 'kind', `must be one of ${oneOf(QUESTION_KINDS)} (got ${quote(kind)})`);
    return undefined;
  }
  rejectUnknownKeys(ctx, question, QUESTION_FIELDS[kind] ?? []);
  readText(ctx, question, 'ask', MAX_LINE);
  readText(ctx, question, 'why', MAX_LINE);
  const listed = checkQuestionFormats(ctx, question);
  const tableFormat = tableFormatOf(question);
  if (listed && (tableFormat === '6max' || tableFormat === '9max') && !(listed.length === 1 && listed[0] === tableFormat)) {
    fail(ctx, 'formats', `lists ${listed.join(' and ')} but table.format is "${tableFormat}"; remove one`);
  }
  const formats = formatsFor(listed, tableFormat);
  const hasTable = QUESTION_FIELDS[kind].includes('table') && Object.hasOwn(question, 'table');
  const table = hasTable ? checkTable(ctx, question, 'table', formats, { namesOnRight: false }) : undefined;
  if (QUESTION_FIELDS[kind].includes('grid')) checkGrid(ctx, question, formats);
  checkAnswerPart(ctx, question, kind, formats, table);
  return formats;
}

function checkNeeds(ctx: Ctx, lesson: Obj, id: string | undefined): void {
  const needs = readArray(ctx, lesson, 'needs');
  if (!needs) return;
  needs.forEach((need, i) => {
    const field = `needs[${i + 1}]`;
    if (readId(ctx, need, field) !== undefined && need === id) fail(ctx, field, 'a lesson cannot need itself');
  });
  if (new Set(needs).size !== needs.length) fail(ctx, 'needs', 'lists the same lesson twice');
}

function checkSteps(ctx: Ctx, lesson: Obj): void {
  const steps = readArray(ctx, lesson, 'steps');
  if (!steps) return;
  if (steps.length < MIN_STEPS || steps.length > MAX_STEPS) {
    fail(ctx, 'steps', `needs ${MIN_STEPS} to ${MAX_STEPS} steps (has ${steps.length})`);
  }
  steps.forEach((step, i) => validateStep(ctx.errors, step, i));
}

/** A player at either table size must be able to get `ask` questions. */
function checkPoolPerSize(ctx: Ctx, askable: readonly (TableFormat[] | undefined)[], ask: number): void {
  for (const format of ['6max', '9max'] as const) {
    const count = askable.filter((formats) => formats?.includes(format)).length;
    if (count < ask) {
      const size = format === '6max' ? 'six' : 'nine';
      fail(ctx, 'questions.pool', `has only ${count} questions that can be asked at ${size} seats, but "ask" is ${ask}`);
    }
  }
}

function checkQuestions(ctx: Ctx, lesson: Obj): void {
  const questions = readObject(ctx, lesson, 'questions');
  if (!questions) return;
  rejectUnknownKeys(ctx, questions, ['ask', 'pool'], 'questions.');
  const ask = readInteger(ctx, questions, 'ask', 1, MAX_ASK_COUNT, 'questions.ask');
  const pool = readArray(ctx, questions, 'pool', 'questions.pool');
  if (!pool) return;
  if (ask !== undefined && pool.length < ask) {
    fail(ctx, 'questions.pool', `has ${pool.length} questions but "ask" is ${ask}; the pool must hold at least as many as are asked`);
  }
  const askable = pool.map((question, i) => validateQuestion(ctx.errors, question, i));
  if (ask !== undefined) checkPoolPerSize(ctx, askable, ask);
}

/** Checks one parsed lesson file. */
export function validateLesson(data: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  if (!isRecord(data)) {
    errors.push({ path: 'lesson', message: `must be an object (got ${quote(data)})` });
    return { valid: false, errors };
  }
  const ctx: Ctx = { loc: '', errors };
  rejectUnknownKeys(ctx, data, ['id', 'title', 'idea', 'minutes', 'truth', 'needs', 'steps', 'questions']);
  const id = readId(ctx, get(data, 'id'), 'id');
  readText(ctx, data, 'title', MAX_TITLE);
  readText(ctx, data, 'idea', MAX_LINE);
  readInteger(ctx, data, 'minutes', 1, MAX_MINUTES);
  readChoice(ctx, data, 'truth', TRUTH_CLASSES);
  checkNeeds(ctx, data, id);
  checkSteps(ctx, data);
  checkQuestions(ctx, data);
  return { valid: errors.length === 0, errors };
}

function checkIdList(ctx: Ctx, list: unknown, field: string): string[] {
  if (!Array.isArray(list)) {
    fail(ctx, field, `must be a list of lesson ids (got ${quote(list)})`);
    return [];
  }
  const ids = list.flatMap((id, i) => readId(ctx, id, `${field}[${i + 1}]`) ?? []);
  if (new Set(ids).size !== ids.length) fail(ctx, field, 'lists the same lesson twice');
  return ids;
}

/** Checks the shape of `content/basics/index.json`. Whether the ids exist is checked with the files. */
export function validateBasicsIndex(data: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  if (!isRecord(data)) {
    errors.push({ path: 'index', message: `must be an object (got ${quote(data)})` });
    return { valid: false, errors };
  }
  const ctx: Ctx = { loc: '', errors };
  rejectUnknownKeys(ctx, data, ['lessons', 'screens']);
  checkIdList(ctx, get(data, 'lessons'), 'lessons');
  const screens = readObject(ctx, data, 'screens');
  for (const key of screens ? Object.keys(screens) : []) {
    readId(ctx, key, `screens "${key}" (the screen name)`);
    if (!SCREEN_KEYS.includes(key)) fail(ctx, `screens "${key}"`, `is not a screen the app knows: ${oneOf(SCREEN_KEYS)}`);
    checkIdList(ctx, get(screens ?? {}, key), `screens.${key}`);
  }
  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// The whole folder
// ---------------------------------------------------------------------------

const INDEX_FILE = 'index.json';

function parseJson(file: string, text: string, issues: ContentIssue[]): unknown {
  try {
    return JSON.parse(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    issues.push({ file, path: 'file', message: `is not valid JSON: ${reason}` });
    return undefined;
  }
}

function addAll(issues: ContentIssue[], file: string, found: ValidationIssue[]): void {
  for (const issue of found) issues.push({ file, ...issue });
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Options for `checkBasicsFiles`. */
export interface CheckOptions {
  /**
   * The opening chart the lesson widgets draw for a table size and seat, or undefined when
   * there is none to count (a placeholder chart, which says nothing true). With it, the check
   * also counts the hands each chart question can draw from: see `chartIssues`.
   */
  charts?: ChartLookup;
  /**
   * Refuse step and question kinds that have no widget in the app yet (`READY_STEP_KINDS`,
   * `READY_QUESTION_KINDS`). The production build turns this on; development leaves it off so
   * an author can write a lesson before its widgets exist.
   */
  readyOnly?: boolean;
  /** The kinds counted as ready. Only the tests set it, to check the gate once every real kind is ready. */
  readyKinds?: { steps: readonly string[]; questions: readonly string[] };
}

function readyKindIssues(lesson: unknown, ready: NonNullable<CheckOptions['readyKinds']>): ValidationIssue[] {
  if (!isRecord(lesson)) return [];
  const found: ValidationIssue[] = [];
  const check = (items: unknown, ready: readonly string[], where: (i: number) => string): void => {
    (Array.isArray(items) ? items : []).forEach((item, i) => {
      const kind = isRecord(item) ? get(item, 'kind') : undefined;
      if (typeof kind === 'string' && !ready.includes(kind)) {
        found.push({
          path: where(i),
          message: `uses the kind "${kind}", which the app cannot show yet. Ready kinds: ${oneOf(ready)}. Keep this lesson out of a production build until the widget exists`,
        });
      }
    });
  };
  check(get(lesson, 'steps'), ready.steps, (i) => `step ${i + 1} > kind`);
  const questions = get(lesson, 'questions');
  check(isRecord(questions) ? get(questions, 'pool') : [], ready.questions, (i) => `question ${i + 1} of the pool > kind`);
  return found;
}

/** The hands of the opening chart a lesson widget uses for one seat at one table size. */
export type ChartLookup = (format: TableFormat, seat: string) => Readonly<Record<string, HandFrequencies>> | undefined;

interface ChartNeed {
  where: string;
  seats: readonly string[];
  formats: readonly TableFormat[];
  /** What the question draws from, in words, and the fewest hands of each list it needs. */
  what: string;
  min: number;
  hands: (chart: Readonly<Record<string, HandFrequencies>>) => string[][];
}

function chartNeedOf(item: Obj, where: string, formats: readonly TableFormat[]): ChartNeed | undefined {
  const kind = get(item, 'kind');
  const answer = get(item, 'answer');
  if (!isRecord(answer)) return undefined;
  if (kind === 'grid-read') {
    const seat = get(answer, 'seat');
    if (typeof seat !== 'string') return undefined;
    return {
      where,
      seats: [seat],
      formats,
      what: 'clear raises and clear folds (raised 99.5% or more, or 0.5% or less, and not close)',
      min: MIN_HANDS_PER_KIND,
      hands: (chart) => [clearRaiseHands(chart), clearFoldHands(chart)],
    };
  }
  const pick = kind === 'grid-find' ? get(answer, 'pick') : undefined;
  const grid = get(item, 'grid');
  if ((pick !== 'mixed' && pick !== 'close') || !isRecord(grid)) return undefined;
  const seat = get(grid, 'seat');
  const label = pick === 'mixed' ? 'mixed hands (raised more than 5% and less than 95%, drawn part red)' : 'close hands';
  return {
    where,
    seats: seat === 'player' ? CHART_SEATS : typeof seat === 'string' ? [seat] : [],
    formats,
    what: label,
    min: MIN_PICK_HANDS,
    hands: (chart) => [pick === 'mixed' ? mixedHands(chart) : closeHands(chart)],
  };
}

function chartNeeds(lesson: Obj): ChartNeed[] {
  const needs: ChartNeed[] = [];
  const add = (need: ChartNeed | undefined) => need && needs.push(need);
  const steps = get(lesson, 'steps');
  (Array.isArray(steps) ? steps : []).forEach((step, i) => {
    if (isRecord(step)) add(chartNeedOf(step, stepLocation(i, step), ALL_FORMATS));
  });
  const questions = get(lesson, 'questions');
  const pool = isRecord(questions) ? get(questions, 'pool') : undefined;
  (Array.isArray(pool) ? pool : []).forEach((question, i) => {
    if (!isRecord(question)) return;
    const listed = get(question, 'formats');
    const formats = Array.isArray(listed) ? ALL_FORMATS.filter((f) => listed.includes(f)) : ALL_FORMATS;
    add(chartNeedOf(question, questionLocation(i, question), formats));
  });
  return needs;
}

/**
 * Counts the hands each chart question can draw from, on the real chart of every seat and table
 * size it can be asked at. A raise-or-fold question draws only clear hands; a "find a mixed or
 * close hand" step needs hands of that kind. Fewer than `MIN_HANDS_PER_KIND` of any kind on any
 * chart is a problem, so the app can never run out of hands or fall back on an unclear one.
 */
export function chartIssues(lesson: unknown, charts: ChartLookup): ValidationIssue[] {
  if (!isRecord(lesson)) return [];
  const found: ValidationIssue[] = [];
  for (const need of chartNeeds(lesson)) {
    for (const format of need.formats) {
      const own: readonly string[] = format === '9max' ? NINE_SEATS : SIX_SEATS;
      for (const seat of need.seats.filter((candidate) => own.includes(candidate))) {
        const chart = charts(format, seat);
        if (!chart) continue;
        const lowest = Math.min(...need.hands(chart).map((hands) => hands.length));
        if (lowest < need.min) {
          const size = format === '6max' ? 'six' : 'nine';
          found.push({
            path: need.where,
            message: `the ${size}-seat chart for ${seat} has only ${lowest} of the ${need.what} this question draws from; it needs at least ${need.min}`,
          });
        }
      }
    }
  }
  return found;
}

function checkLessonFile(
  file: string,
  data: unknown,
  ladder: readonly string[],
  issues: ContentIssue[],
  options: CheckOptions,
): void {
  addAll(issues, file, validateLesson(data).errors);
  if (options.readyOnly) {
    addAll(issues, file, readyKindIssues(data, options.readyKinds ?? { steps: READY_STEP_KINDS, questions: READY_QUESTION_KINDS }));
  }
  if (options.charts) addAll(issues, file, chartIssues(data, options.charts));
  const id = isRecord(data) ? get(data, 'id') : undefined;
  const expected = file.replace(/\.json$/, '');
  if (typeof id === 'string' && id !== expected) {
    issues.push({ file, path: 'id', message: `is "${id}" but the file is named ${file}; rename one so they match` });
  }
  if (!ladder.includes(expected)) {
    issues.push({ file, path: 'file', message: `is not listed in ${INDEX_FILE}; add "${expected}" to "lessons" or delete the file` });
    return;
  }
  checkNeedsOrder(file, data, ladder, issues);
}

/** Every lesson a lesson needs must exist and sit earlier in the ladder. */
function checkNeedsOrder(file: string, data: unknown, ladder: readonly string[], issues: ContentIssue[]): void {
  const own = ladder.indexOf(file.replace(/\.json$/, ''));
  for (const need of isRecord(data) ? stringList(get(data, 'needs')) : []) {
    const at = ladder.indexOf(need);
    if (at === -1) issues.push({ file, path: 'needs', message: `"${need}" is not in the ladder (${INDEX_FILE})` });
    else if (at >= own) issues.push({ file, path: 'needs', message: `"${need}" comes after this lesson in the ladder; move it earlier or drop the need` });
  }
}

function checkIndexReferences(index: unknown, files: Readonly<Record<string, string>>, issues: ContentIssue[]): void {
  if (!isRecord(index)) return;
  const ladder = stringList(get(index, 'lessons'));
  for (const id of ladder) {
    if (!Object.hasOwn(files, `${id}.json`)) {
      issues.push({ file: INDEX_FILE, path: `lessons "${id}"`, message: `is listed but ${id}.json does not exist` });
    }
  }
  const screens = get(index, 'screens');
  for (const key of isRecord(screens) ? Object.keys(screens) : []) {
    for (const id of stringList(get(screens as Obj, key))) {
      if (!ladder.includes(id)) issues.push({ file: INDEX_FILE, path: `screens.${key}`, message: `"${id}" is not in "lessons"` });
    }
  }
}

/**
 * Checks a whole content folder given as file name to file text (so it needs no disk).
 * Returns every problem found; an empty list means the folder is good.
 */
export function checkBasicsFiles(files: Readonly<Record<string, string>>, options: CheckOptions = {}): ContentIssue[] {
  const issues: ContentIssue[] = [];
  if (!Object.hasOwn(files, INDEX_FILE)) {
    return [{ file: INDEX_FILE, path: 'file', message: 'is missing. It lists the lessons in ladder order' }];
  }
  const index = parseJson(INDEX_FILE, files[INDEX_FILE], issues);
  if (index !== undefined) addAll(issues, INDEX_FILE, validateBasicsIndex(index).errors);
  const ladder = isRecord(index) ? stringList(get(index, 'lessons')) : [];
  for (const file of Object.keys(files).filter((name) => name.endsWith('.json') && name !== INDEX_FILE).sort()) {
    const data = parseJson(file, files[file], issues);
    if (data !== undefined) checkLessonFile(file, data, ladder, issues, options);
  }
  checkIndexReferences(index, files, issues);
  return issues;
}

// ---------------------------------------------------------------------------
// Hand-typed answers, for the content review
// ---------------------------------------------------------------------------

/** A `choice` whose right option is typed by hand. Everything else is computed. */
export interface KeyAnswer {
  file: string;
  /** Where it is: the step or question, by number and words. */
  path: string;
  ask: string;
  /** The option the file calls right. */
  option: string;
  /** The option's number, counting from 1, out of `of` options. */
  number: number;
  of: number;
  options: string[];
}

function keyAnswerOf(file: string, path: string, item: unknown): KeyAnswer | undefined {
  if (!isRecord(item) || get(item, 'kind') !== 'choice') return undefined;
  const answer = get(item, 'answer');
  const options = get(item, 'options');
  const key = isRecord(answer) ? get(answer, 'key') : undefined;
  if (typeof key !== 'number' || !Array.isArray(options) || !Number.isInteger(key) || typeof options[key] !== 'string') return undefined;
  const ask = get(item, 'ask');
  return { file, path, ask: typeof ask === 'string' ? ask : '', option: options[key], number: key + 1, of: options.length, options: options.filter((o): o is string => typeof o === 'string') };
}

/**
 * Every answer in the folder that a person typed (a `key`), in file and reading order. Plan 7.2
 * keeps these as the one stated exception to "answers are computed", and lists them so a
 * reviewer can check each against the rules of the game.
 */
export function listKeyAnswers(files: Readonly<Record<string, string>>): KeyAnswer[] {
  const found: KeyAnswer[] = [];
  for (const file of Object.keys(files).filter((name) => name.endsWith('.json') && name !== INDEX_FILE).sort()) {
    let lesson: unknown;
    try {
      lesson = JSON.parse(files[file]);
    } catch {
      continue;
    }
    if (!isRecord(lesson)) continue;
    const steps = get(lesson, 'steps');
    (Array.isArray(steps) ? steps : []).forEach((step, i) => {
      const entry = keyAnswerOf(file, isRecord(step) ? stepLocation(i, step) : `step ${i + 1}`, step);
      if (entry) found.push(entry);
    });
    const questions = get(lesson, 'questions');
    const pool = isRecord(questions) ? get(questions, 'pool') : undefined;
    (Array.isArray(pool) ? pool : []).forEach((question, i) => {
      const entry = keyAnswerOf(file, isRecord(question) ? questionLocation(i, question) : `question ${i + 1} of the pool`, question);
      if (entry) found.push(entry);
    });
  }
  return found;
}
