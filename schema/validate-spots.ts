import { isSpotIdSyntax, OPTION_TYPES, SPOT_STREETS, SPOT_VERDICTS, SPOTS_SCHEMA } from './spots.types.ts';

/**
 * Checks "Common spots" content. Every problem names where it is, for example
 * `spot "ak-top-pair" > answer.freq.main: add up to 1.2, not 1`. Nothing here throws: any value,
 * however wrong, gives a list of problems.
 *
 * Two layers. The shape layer (fields, ids, frequencies, copy rules) always runs. The prose
 * layer ports the numbers check of the content builder: every number quoted in a sentence must
 * exist in the data next to it. The release gate (`readyOnly`) adds what a shipped build needs.
 */

export interface SpotsIssue {
  path: string;
  message: string;
}

export interface SpotsCheckOptions {
  /** The release gate: also refuses content that is not ready to ship. */
  readyOnly?: boolean;
}

/** Frequencies are written to four decimals, so a table may miss 1 by a little. */
const SUM_TOLERANCE = 0.0025;
/** Value gaps are written to three decimals. */
const GAP_TOLERANCE = 0.0015;
const CARD = /^[2-9TJQKA][shdc]$/;
const BOARD_CARDS: Readonly<Record<string, number>> = { flop: 3, turn: 4 };
/** The raise size before the flop, the same in every spot, so prose may quote it. */
const CONSTANT_NUMBERS = [2.5];
/** Fields that name files or hold notes: numbers in them are not data the prose may quote. */
const SKIP_KEYS = new Set(['sources', 'caveatSources', 'source', 'provenance', 'note', 'file']);

const DASHES: ReadonlyArray<readonly [string, RegExp]> = [
  ['an em dash', /—/],
  ['an en dash', /–/],
  ['a dash', /[‒―]/],
  ['a spaced hyphen used as a dash', /\s-\s/],
  ['a double hyphen', /--/],
];

/** The app's banned phrases (copy-rules.test.ts) plus the words content may not use. */
const BANNED_PHRASES: readonly string[] = [
  'unlock',
  'seamless',
  'dive in',
  'elevate',
  'empower',
  'game-changer',
  "it's not just",
  'it’s not just',
  'simply',
  'robust',
  'leverage',
  'delve',
  "it's worth noting",
  'it’s worth noting',
  'in order to',
  'gto',
  'the solver',
  'you should',
  'you must',
  'always',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function get(source: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(source, key) ? source[key] : undefined;
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

class Report {
  readonly issues: SpotsIssue[] = [];
  add(path: string, message: string): void {
    this.issues.push({ path, message });
  }
}

// ---------------------------------------------------------------------------
// Copy rules and numbers in prose
// ---------------------------------------------------------------------------

function checkCopy(report: Report, path: string, text: string, isQuestion = false): void {
  for (const [name, pattern] of DASHES) {
    if (pattern.test(text)) report.add(path, `uses ${name}: "${text}"`);
  }
  const lower = text.toLowerCase();
  for (const phrase of BANNED_PHRASES) {
    if (new RegExp(`(^|[^a-z])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(lower)) {
      report.add(path, `uses the banned word or phrase "${phrase}": "${text}"`);
    }
  }
  if (text.includes('!')) report.add(path, `has an exclamation mark: "${text}"`);
  if (text.includes('?') && !isQuestion) report.add(path, `has a question mark outside the question: "${text}"`);
  if (/\d+\.\d+\s*%/.test(text)) report.add(path, `has a percentage with decimals: "${text}"`);
}

interface NumberPool {
  bb: Set<string>;
  pct: Set<string>;
}

/** Every number in the data of one entry, with the roundings a sentence may use. */
function numberPool(entry: unknown): NumberPool {
  const pool: NumberPool = { bb: new Set(CONSTANT_NUMBERS.map(String)), pct: new Set() };
  const add = (value: number) => {
    const size = Math.abs(value);
    for (const places of [0, 1, 2, 3]) pool.bb.add(String(Number(size.toFixed(places))));
    if (size <= 1.0001) pool.pct.add(String(Math.round(size * 100)));
    pool.pct.add(String(Math.round(size)));
  };
  const walk = (value: unknown, key?: string) => {
    if (key !== undefined && SKIP_KEYS.has(key)) return;
    if (typeof value === 'number') add(value);
    else if (typeof value === 'string' && /^[\d.,]+$/.test(value)) value.split(',').map(Number).filter(Number.isFinite).forEach(add);
    else if (Array.isArray(value)) value.forEach((item) => walk(item));
    else if (isRecord(value)) for (const [name, item] of Object.entries(value)) walk(item, name);
  };
  walk(entry);
  return pool;
}

/** Card names (A♥) and hand classes with a letter (K3, A9o) are names, not numbers. */
function withoutNames(text: string): string {
  return text
    .replace(/[2-9TJQKA][♠♥♦♣]/g, ' ')
    .replace(/(?<![\w.])[2-9TJQKA]{2}[so]?(?![\w.%])/g, (match) => (/[TJQKA]/.test(match) ? ' ' : match));
}

function checkNumbers(report: Report, path: string, text: string, pool: NumberPool): void {
  for (const match of withoutNames(text).matchAll(/(\d+(?:\.\d+)?)(\s*%)?/g)) {
    const value = String(Number(match[1]));
    if (match[2]) {
      if (!pool.pct.has(value)) report.add(path, `quotes ${match[1]}%, which is not in the data next to it`);
    } else if (!pool.bb.has(value)) {
      report.add(path, `quotes ${match[1]}, which is not in the data next to it`);
    }
  }
}

function checkProse(report: Report, path: string, text: unknown, pool: NumberPool, isQuestion = false): void {
  if (typeof text !== 'string') return;
  checkCopy(report, path, text, isQuestion);
  checkNumbers(report, path, text, pool);
}

// ---------------------------------------------------------------------------
// Frequencies and answers
// ---------------------------------------------------------------------------

function checkFrequencies(report: Report, path: string, value: unknown, actions: readonly string[]): value is Record<string, number> {
  if (!isRecord(value)) {
    report.add(path, 'is missing. It maps each action to how often the solve plays it');
    return false;
  }
  const keys = Object.keys(value);
  let sum = 0;
  let sound = true;
  for (const key of keys) {
    const share = value[key];
    if (!isNumber(share) || share < 0 || share > 1) {
      report.add(path, `${key} is ${String(share)}. A frequency is a number from 0 to 1`);
      sound = false;
    } else {
      sum += share;
    }
  }
  if (sound && Math.abs(sum - 1) > SUM_TOLERANCE) {
    report.add(path, `frequencies add up to ${Math.round(sum * 10000) / 100}%, not 100%`);
    sound = false;
  }
  const missing = actions.filter((action) => !keys.includes(action));
  const extra = keys.filter((key) => !actions.includes(key));
  if (missing.length > 0) report.add(path, `has no frequency for ${missing.join(', ')}`);
  if (extra.length > 0) report.add(path, `has frequencies for ${extra.join(', ')}, which no answer button offers`);
  return sound && missing.length === 0 && extra.length === 0;
}

function checkQuestion(report: Report, path: string, value: unknown): string[] {
  if (!isRecord(value)) {
    report.add(path, 'is missing');
    return [];
  }
  const ask = get(value, 'ask');
  if (!isNonEmptyText(ask)) report.add(`${path}.ask`, 'is empty');
  else checkCopy(report, `${path}.ask`, ask, true);
  const options = get(value, 'options');
  if (!Array.isArray(options) || options.length < 2) {
    report.add(`${path}.options`, 'needs at least two answers');
    return [];
  }
  const actions: string[] = [];
  options.forEach((option, index) => {
    const where = `${path}.options[${index}]`;
    if (!isRecord(option)) {
      report.add(where, 'is not an object');
      return;
    }
    const label = get(option, 'label');
    const action = get(option, 'action');
    const type = get(option, 'type');
    if (!isNonEmptyText(label)) report.add(`${where}.label`, 'is empty');
    else checkCopy(report, `${where}.label`, label);
    if (!isNonEmptyText(action)) report.add(`${where}.action`, 'is empty');
    else if (actions.includes(action)) report.add(`${where}.action`, `"${action}" is offered twice`);
    else actions.push(action);
    if (typeof type !== 'string' || !(OPTION_TYPES as readonly string[]).includes(type)) {
      report.add(`${where}.type`, `must be one of ${OPTION_TYPES.join(', ')}`);
    }
  });
  return actions;
}

function checkAnswer(report: Report, path: string, answer: unknown, actions: readonly string[]): void {
  if (!isRecord(answer)) {
    report.add(path, 'is missing');
    return;
  }
  const freq = get(answer, 'freq');
  const main = isRecord(freq) ? get(freq, 'main') : undefined;
  const sensA = isRecord(freq) ? get(freq, 'sensA') : undefined;
  const mainOk = checkFrequencies(report, `${path}.freq.main`, main, actions);
  checkFrequencies(report, `${path}.freq.sensA`, sensA, actions);
  const evBb = get(answer, 'evBb');
  const evMain = isRecord(evBb) ? get(evBb, 'main') : undefined;

  const mostFrequent = get(answer, 'mostFrequent');
  const second = get(answer, 'secondByFrequency');
  for (const [field, value] of [['mostFrequent', mostFrequent], ['secondByFrequency', second]] as const) {
    if (typeof value !== 'string' || !actions.includes(value)) report.add(`${path}.${field}`, `"${String(value)}" is not one of the answers`);
  }
  if (mainOk && typeof mostFrequent === 'string') {
    const top = Math.max(...Object.values(main as Record<string, number>));
    if ((main as Record<string, number>)[mostFrequent] !== top) {
      report.add(`${path}.mostFrequent`, `"${mostFrequent}" is not the most frequent action in the main run`);
    }
  }
  const gap = get(answer, 'valueGapBb');
  if (!isNumber(gap)) {
    report.add(`${path}.valueGapBb`, 'is missing');
  } else if (isRecord(evMain) && typeof mostFrequent === 'string' && typeof second === 'string') {
    const a = evMain[mostFrequent];
    const b = evMain[second];
    if (isNumber(a) && isNumber(b) && Math.abs(a - b - gap) > GAP_TOLERANCE) {
      report.add(`${path}.valueGapBb`, `is ${gap}, but the values of ${mostFrequent} and ${second} differ by ${Math.round((a - b) * 1000) / 1000}`);
    }
  }
  if (typeof get(answer, 'smallValueGap') !== 'boolean') report.add(`${path}.smallValueGap`, 'must be true or false');
  const closeness = get(answer, 'closeness');
  if (closeness !== 'clear' && closeness !== 'close') report.add(`${path}.closeness`, 'must be "clear" or "close"');
}

function checkOtherHands(report: Report, path: string, value: unknown, actions: readonly string[], pool: NumberPool): void {
  if (!Array.isArray(value) || value.length === 0) {
    report.add(path, 'needs at least one hand that plays this spot differently');
    return;
  }
  value.forEach((hand, index) => {
    const where = `${path}[${index}]`;
    if (!isRecord(hand)) {
      report.add(where, 'is not an object');
      return;
    }
    if (!isNonEmptyText(get(hand, 'hand'))) report.add(`${where}.hand`, 'is empty');
    checkFrequencies(report, `${where}.freq`, get(hand, 'freq'), actions);
    const clause = get(hand, 'clause');
    if (!isNonEmptyText(clause)) report.add(`${where}.clause`, 'is empty');
    else checkProse(report, `${where}.clause`, clause, pool);
  });
}

// ---------------------------------------------------------------------------
// Cards and nodes
// ---------------------------------------------------------------------------

function checkCards(report: Report, path: string, value: unknown, count: number): string[] {
  if (!Array.isArray(value) || value.length !== count || !value.every((card) => typeof card === 'string' && CARD.test(card))) {
    report.add(path, `must be ${count} cards such as "Ah" or "Td"`);
    return [];
  }
  return value as string[];
}

/** The fields a spot and a variation share. Returns the answer buttons' action labels. */
function checkNode(report: Report, path: string, node: Record<string, unknown>, pool: NumberPool, otherHandsRequired = true): string[] {
  const street = get(node, 'street');
  if (typeof street !== 'string' || !(SPOT_STREETS as readonly string[]).includes(street)) {
    report.add(`${path}.street`, `must be one of ${SPOT_STREETS.join(', ')}`);
  }
  const hero = checkCards(report, `${path}.hero`, get(node, 'hero'), 2);
  const board = checkCards(report, `${path}.board`, get(node, 'board'), typeof street === 'string' ? (BOARD_CARDS[street] ?? 3) : 3);
  const seen = new Set<string>();
  for (const card of [...hero, ...board]) {
    if (seen.has(card)) report.add(path, `deals ${card} twice`);
    seen.add(card);
  }
  for (const field of ['potBb', 'toCallBb']) {
    const amount = get(node, field);
    if (!isNumber(amount) || amount < 0) report.add(`${path}.${field}`, 'must be a number of big blinds, 0 or more');
  }
  const stacks = get(node, 'stacksBb');
  if (!isRecord(stacks) || Object.keys(stacks).length < 2 || !Object.values(stacks).every((stack) => isNumber(stack) && stack > 0)) {
    report.add(`${path}.stacksBb`, 'must give each player a stack above 0');
  }
  const matchup = get(node, 'matchup');
  if (!isRecord(matchup) || !isNonEmptyText(get(matchup, 'text')) || !isNonEmptyText(get(matchup, 'heroSeat'))) {
    report.add(`${path}.matchup`, 'needs heroSeat and text');
  } else {
    checkCopy(report, `${path}.matchup.text`, String(get(matchup, 'text')));
  }
  const actions = checkQuestion(report, `${path}.question`, get(node, 'question'));
  checkAnswer(report, `${path}.answer`, get(node, 'answer'), actions);
  if (otherHandsRequired || get(node, 'otherHands') !== undefined) checkOtherHands(report, `${path}.otherHands`, get(node, 'otherHands'), actions, pool);
  const caveat = get(node, 'caveat');
  if (caveat !== null && caveat !== undefined) {
    if (!isNonEmptyText(caveat)) report.add(`${path}.caveat`, 'must be text or null');
    else checkProse(report, `${path}.caveat`, caveat, pool);
  }
  return actions;
}

function checkLine(report: Report, path: string, value: unknown, pool: NumberPool): void {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isNonEmptyText)) {
    report.add(path, 'must list the steps so far as text');
    return;
  }
  value.forEach((step, index) => checkProse(report, `${path}[${index}]`, step, pool));
}

// ---------------------------------------------------------------------------
// Spots
// ---------------------------------------------------------------------------

function checkChange(report: Report, path: string, change: unknown, spotIds: ReadonlySet<string>, variationIds: ReadonlyMap<string, readonly string[]>, seenHere: Set<string>, pool: NumberPool): void {
  if (!isRecord(change)) {
    report.add(path, 'is not an object');
    return;
  }
  const kind = get(change, 'kind');
  const label = get(change, 'label');
  const text = get(change, 'text');
  if (!isNonEmptyText(label)) report.add(`${path}.label`, 'is empty');
  else checkCopy(report, `${path}.label`, label);
  if (!isNonEmptyText(text)) report.add(`${path}.text`, 'is empty. Every contrast needs its sentence');
  if (kind === 'variation') {
    const id = get(change, 'variation');
    if (!isSpotIdSyntax(id)) report.add(`${path}.variation`, 'needs an id of lower case words joined by hyphens');
    else if (seenHere.has(id)) report.add(`${path}.variation`, `"${id}" is used twice in this spot`);
    else seenHere.add(id);
    if (get(change, 'published') !== true) report.add(`${path}.published`, 'a variation is a question of its own and must be published');
    // A contrast may quote the spot's own numbers ("52% instead of 50%"), so prose is checked
    // against the whole spot, as the content builder's checker does.
    checkNode(report, path, change, pool, false);
    checkProse(report, `${path}.text`, text, pool);
    if (get(change, 'line') !== undefined) checkLine(report, `${path}.line`, get(change, 'line'), pool);
    return;
  }
  if (kind === 'related-row') {
    const target = get(change, 'spotId');
    const variation = get(change, 'variation');
    if (typeof target !== 'string' || !spotIds.has(target)) {
      report.add(`${path}.spotId`, `"${String(target)}" is not a spot in this file`);
    } else if (typeof variation !== 'string' || (variation !== 'base' && !(variationIds.get(target) ?? []).includes(variation))) {
      report.add(`${path}.variation`, `"${String(variation)}" is not "base" or a variation of ${target}`);
    }
    if (typeof get(change, 'published') !== 'boolean') report.add(`${path}.published`, 'must be true or false');
    const board = get(change, 'board');
    if (board !== undefined) checkCards(report, `${path}.board`, board, Array.isArray(board) ? board.length : 3);
    if (isNonEmptyText(text)) checkProse(report, `${path}.text`, text, pool);
    return;
  }
  report.add(`${path}.kind`, 'must be "variation" or "related-row"');
}

function checkSpot(
  report: Report,
  spot: Record<string, unknown>,
  index: number,
  spotIds: ReadonlySet<string>,
  variationIds: ReadonlyMap<string, readonly string[]>,
  options: SpotsCheckOptions,
): void {
  const id = get(spot, 'id');
  const path = `spot ${typeof id === 'string' ? `"${id}"` : `#${index + 1}`}`;
  const pool = numberPool(spot);
  const verdict = get(spot, 'verdict');
  if (typeof verdict !== 'string' || !(SPOT_VERDICTS as readonly string[]).includes(verdict)) {
    report.add(`${path} > verdict`, `must be one of ${SPOT_VERDICTS.join(', ')}. A held row is not a spot`);
  }
  if (get(spot, 'truth') !== 'solver') report.add(`${path} > truth`, 'must be "solver"');
  for (const field of ['title', 'setup']) {
    const text = get(spot, field);
    if (!isNonEmptyText(text)) report.add(`${path} > ${field}`, 'is empty');
    else checkProse(report, `${path} > ${field}`, text, pool);
  }
  checkLine(report, `${path} > line`, get(spot, 'line'), pool);
  checkNode(report, `${path}`, spot, pool);

  const explanation = get(spot, 'explanation');
  const explanationText = isRecord(explanation) ? get(explanation, 'text') : undefined;
  if (!isNonEmptyText(explanationText)) report.add(`${path} > explanation.text`, 'is missing. Every spot needs its explanation');
  else checkProse(report, `${path} > explanation.text`, explanationText, pool);

  const caveat = get(spot, 'caveat');
  if (verdict === 'publish-with-caveat' && !isNonEmptyText(caveat)) {
    report.add(`${path} > caveat`, 'is missing. A spot published with a caveat must carry it');
  }
  if (verdict === 'publish' && isNonEmptyText(caveat)) {
    report.add(`${path} > verdict`, 'is "publish" but the spot has a caveat. Use "publish-with-caveat"');
  }

  const changes = get(spot, 'whatChangesIt');
  if (!Array.isArray(changes) || changes.length === 0) {
    report.add(`${path} > whatChangesIt`, 'needs at least one contrast');
  } else {
    const seenHere = new Set<string>();
    changes.forEach((change, at) => checkChange(report, `${path} > whatChangesIt[${at}]`, change, spotIds, variationIds, seenHere, pool));
  }

  if (options.readyOnly) {
    const words = isNonEmptyText(explanationText) ? explanationText.split(/\s+/).length : 0;
    if (words > 0 && (words < 40 || words > 150)) report.add(`${path} > explanation.text`, `has ${words} words. A shipped explanation is 40 to 150`);
  }
}

/** Variation ids by spot, read without trusting the file. */
function variationIdsOf(spots: readonly unknown[]): Map<string, string[]> {
  const byId = new Map<string, string[]>();
  for (const spot of spots) {
    if (!isRecord(spot) || typeof get(spot, 'id') !== 'string') continue;
    const changes = get(spot, 'whatChangesIt');
    byId.set(
      get(spot, 'id') as string,
      Array.isArray(changes)
        ? changes.flatMap((change) => (isRecord(change) && typeof get(change, 'variation') === 'string' ? [get(change, 'variation') as string] : []))
        : [],
    );
  }
  return byId;
}

function checkGroups(report: Report, groups: unknown, spotIds: readonly string[], spots: readonly unknown[]): void {
  if (!Array.isArray(groups) || groups.length === 0) {
    report.add('groups', 'is missing. It sets the learner order');
    return;
  }
  const seenGroups = new Set<string>();
  const placed = new Map<string, string>();
  groups.forEach((group, index) => {
    const path = `group #${index + 1}`;
    if (!isRecord(group)) {
      report.add(path, 'is not an object');
      return;
    }
    const id = get(group, 'id');
    if (!isSpotIdSyntax(id)) report.add(`${path} > id`, 'needs an id of lower case words joined by hyphens');
    else if (seenGroups.has(id)) report.add(`${path} > id`, `"${id}" is used twice`);
    else seenGroups.add(id);
    const title = get(group, 'title');
    if (!isNonEmptyText(title)) report.add(`${path} > title`, 'is empty');
    else checkCopy(report, `${path} > title`, title);
    const members = stringList(get(group, 'spots'));
    if (members.length === 0) report.add(`${path} > spots`, 'lists no spots');
    for (const member of members) {
      if (!spotIds.includes(member)) report.add(`${path} > spots`, `"${member}" is not a spot in this file`);
      else if (placed.has(member)) report.add(`${path} > spots`, `"${member}" is already in group "${placed.get(member)}"`);
      else placed.set(member, typeof id === 'string' ? id : path);
    }
  });
  for (const id of spotIds) if (!placed.has(id)) report.add('groups', `spot "${id}" is in no group`);
  for (const spot of spots) {
    if (!isRecord(spot)) continue;
    const id = get(spot, 'id');
    if (typeof id === 'string' && placed.has(id) && get(spot, 'group') !== placed.get(id)) {
      report.add(`spot "${id}" > group`, `says "${String(get(spot, 'group'))}" but the groups list puts it in "${placed.get(id)}"`);
    }
  }
}

/** The whole file. Returns every problem found; an empty list means the content is sound. */
export function validateSpots(data: unknown, options: SpotsCheckOptions = {}): SpotsIssue[] {
  const report = new Report();
  if (!isRecord(data)) return [{ path: 'file', message: 'is not a JSON object' }];
  if (get(data, 'schema') !== SPOTS_SCHEMA) report.add('schema', `must be "${SPOTS_SCHEMA}"`);
  const note = get(data, 'generalNote');
  if (!isNonEmptyText(note)) report.add('generalNote', 'is missing. It is the note every spot shows');
  else checkCopy(report, 'generalNote', note);

  const spots = get(data, 'spots');
  if (!Array.isArray(spots) || spots.length === 0) {
    report.add('spots', 'is missing or empty');
    return report.issues;
  }
  const ids: string[] = [];
  const orders = new Set<number>();
  spots.forEach((spot, index) => {
    if (!isRecord(spot)) return;
    const id = get(spot, 'id');
    if (!isSpotIdSyntax(id)) report.add(`spot #${index + 1} > id`, 'needs an id of lower case words joined by hyphens');
    else if (ids.includes(id)) report.add(`spot "${id}" > id`, 'is used by another spot');
    else ids.push(id);
    const order = get(spot, 'order');
    if (!Number.isInteger(order)) report.add(`spot #${index + 1} > order`, 'must be a whole number');
    else if (orders.has(order as number)) report.add(`spot #${index + 1} > order`, `${String(order)} is used by another spot`);
    else orders.add(order as number);
  });
  const idSet = new Set(ids);
  const variationIds = variationIdsOf(spots);
  spots.forEach((spot, index) => {
    if (!isRecord(spot)) report.add(`spot #${index + 1}`, 'is not an object');
    else checkSpot(report, spot, index, idSet, variationIds, options);
  });
  checkGroups(report, get(data, 'groups'), ids, spots);

  if (options.readyOnly) {
    for (const spot of spots) {
      if (!isRecord(spot)) continue;
      const changes = get(spot, 'whatChangesIt');
      for (const change of Array.isArray(changes) ? changes : []) {
        if (isRecord(change) && get(change, 'kind') === 'variation' && get(change, 'published') !== true) {
          report.add(`spot "${String(get(spot, 'id'))}"`, 'has a variation that is not published');
        }
      }
    }
  }
  return report.issues;
}
