import {
  OPENING_SEATS_9MAX,
  ALL_CANONICAL_HANDS,
  SEATS_6MAX,
  SEATS_9MAX,
  type TableFormat,
} from './preflop.types.ts';
import {
  HAND_KINDS,
  isLessonIdSyntax,
  LESSON_FORMATS,
  MAX_LESSON_ID_LENGTH,
  MAX_STEPS,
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

/** A seat name that exists at every table size the content is shown at. */
function checkSeat(ctx: Ctx, field: string, value: unknown, formats: readonly TableFormat[]): void {
  if (typeof value !== 'string' || !NINE_SEATS.includes(value)) {
    fail(ctx, field, `must be a seat name: ${oneOf(NINE_SEATS)} (got ${quote(value)})`);
    return;
  }
  if (formats.includes('6max') && !SIX_SEATS.includes(value)) {
    const advice = ctx.loc.startsWith('step ')
      ? 'Set table.format to "9max", or use a seat every table has'
      : 'Set "formats" to ["9max"] so it is never asked at a six-seat table';
    fail(ctx, field, `"${value}" exists only at nine seats. ${advice}`);
  }
}

function checkTable(ctx: Ctx, parent: Obj, field: string, formats: readonly TableFormat[]): Obj | undefined {
  const table = readObject(ctx, parent, field);
  if (!table) return undefined;
  rejectUnknownKeys(ctx, table, ['format', 'show', 'inHand'], `${field}.`);
  const format = get(table, 'format');
  if (!isOneOf(LESSON_FORMATS, format)) {
    fail(ctx, `${field}.format`, `must be one of ${oneOf(LESSON_FORMATS)} (got ${quote(format)})`);
  }
  checkUniqueList(ctx, table, 'show', `${field}.show`, (v) => isOneOf(TABLE_SHOWS, v), oneOf(TABLE_SHOWS));
  checkInHand(ctx, table, field, formats);
  return table;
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

function checkGridFindAnswer(ctx: Ctx, parent: Obj): void {
  const answer = readObject(ctx, parent, 'answer');
  if (!answer) return;
  rejectUnknownKeys(ctx, answer, ['hands', 'pick'], 'answer.');
  const hasHands = Object.hasOwn(answer, 'hands');
  if (hasHands === Object.hasOwn(answer, 'pick')) {
    return fail(ctx, 'answer', 'needs exactly one of "hands" (named hands) or "pick" (a kind of hand chosen at run time)');
  }
  if (!hasHands) {
    readChoice(ctx, answer, 'pick', HAND_KINDS, 'answer.pick');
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

const STEP_FIELDS: Record<string, readonly string[]> = {
  text: ['kind', 'heading', 'text', 'table'],
  'table-tap': ['kind', 'heading', 'text', 'ask', 'table', 'answer', 'onRight'],
  'table-order': ['kind', 'heading', 'text', 'ask', 'table', 'order'],
  'grid-find': ['kind', 'heading', 'text', 'ask', 'answer', 'onRight'],
  'grid-read': ['kind', 'heading', 'text', 'ask', 'answer', 'onRight'],
  choice: ['kind', 'heading', 'text', 'ask', 'options', 'answer', 'onRight'],
};

const QUESTION_FIELDS: Record<string, readonly string[]> = {
  'table-tap': ['kind', 'ask', 'why', 'formats', 'table', 'answer'],
  'grid-find': ['kind', 'ask', 'why', 'formats', 'answer'],
  'grid-read': ['kind', 'ask', 'why', 'formats', 'answer'],
  choice: ['kind', 'ask', 'why', 'formats', 'options', 'answer'],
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
  const hasTable = kind === 'table-tap' || kind === 'table-order' || (kind === 'text' && Object.hasOwn(step, 'table'));
  const table = hasTable ? checkTable(ctx, step, 'table', formats) : undefined;
  if (kind === 'table-order') readChoice(ctx, step, 'order', STREETS);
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
  const table = kind === 'table-tap' && Object.hasOwn(question, 'table') ? checkTable(ctx, question, 'table', formats) : undefined;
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
   * Refuse step and question kinds that have no widget in the app yet (`READY_STEP_KINDS`,
   * `READY_QUESTION_KINDS`). The production build turns this on; development leaves it off so
   * an author can write a lesson before its widgets exist.
   */
  readyOnly?: boolean;
}

function readyKindIssues(lesson: unknown): ValidationIssue[] {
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
  check(get(lesson, 'steps'), READY_STEP_KINDS, (i) => `step ${i + 1} > kind`);
  const questions = get(lesson, 'questions');
  check(isRecord(questions) ? get(questions, 'pool') : [], READY_QUESTION_KINDS, (i) => `question ${i + 1} of the pool > kind`);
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
  if (options.readyOnly) addAll(issues, file, readyKindIssues(data));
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
