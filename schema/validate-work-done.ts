/**
 * Checks the "The work behind a chart" page content (app/src/content/work-done.json). Every
 * problem names where it is, for example `blocks[0].figures[2].value: 1,508,000 is not 8,927 x 169`.
 * Nothing here throws: any value, however wrong, gives a list of problems.
 */

export interface WorkDoneIssue {
  path: string;
  message: string;
}

export type WorkDoneKind = 'measured' | 'calculated';
export type WorkDoneOperator = 'times' | 'equals';

export interface WorkDoneFigure {
  operator?: WorkDoneOperator;
  value: string;
  /** Full text for screen readers, needed when the value is abbreviated. */
  spoken?: string;
  label: string;
  text: string;
  kind: WorkDoneKind;
}

export interface WorkDoneBlock {
  id: string;
  heading: string;
  summary: string;
  figures: WorkDoneFigure[];
}

export interface WorkDoneContent {
  asOf: string;
  intro: string[];
  legend: string;
  blocks: WorkDoneBlock[];
  includes: { heading: string; paragraphs: string[] };
}

/** The block ids and headings, in the order the page shows them. */
export const WORK_DONE_BLOCKS = [
  ['six-player-tree', 'One six-player tree'],
  ['nine-player-tree', 'The nine-player tree'],
  ['four-final-solves', 'All four final solves together'],
  ['after-the-flop', 'After the first three cards'],
  ['what-you-see', 'What you see'],
] as const;

export const WORK_DONE_INCLUDES_HEADING = 'What these numbers include';

const KINDS: readonly string[] = ['measured', 'calculated'];
const OPERATORS: readonly string[] = ['times', 'equals'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const DASHES: ReadonlyArray<readonly [string, RegExp]> = [
  ['an em dash', /—/],
  ['an en dash', /–/],
  ['a spaced hyphen used as a dash', /\s-\s/],
  ['a double hyphen', /--/],
];

const BANNED_PHRASES: readonly string[] = [
  'exciting',
  'stay tuned',
  'unlock',
  'seamless',
  'dive in',
  'elevate',
  'empower',
  'game-changer',
  'simply',
  'robust',
  'leverage',
  'delve',
  'in order to',
  'massive',
  'huge',
  'incredible',
  'staggering',
  'impressive',
];

const CONTRASTS: ReadonlyArray<readonly [string, RegExp]> = [
  ['a "not just" or "not only" contrast', /\bnot (?:just|only|merely)\b/i],
  ['a "not X, but Y" contrast', /\bnot [^.]{1,60}, but\b/i],
  ['an "it\'s not X" contrast', /\bit(?:'|’)?s not\b/i],
];

/** A named poker hand such as A7o or KQs: this page shows no example hands. */
const NAMED_HAND = /\b[AKQJT2-9]{2}[so]\b/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** "2026-12-10" as "10 December 2026", or null when it is not a real date. */
export function formatAsOf(iso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? `${day} ${MONTHS[month - 1]} ${year}` : null;
}

function wordProblems(text: string): string[] {
  const plain = text.toLowerCase();
  const found: string[] = [];
  for (const [name, pattern] of DASHES) if (pattern.test(text)) found.push(`has ${name}`);
  for (const [name, pattern] of CONTRASTS) if (pattern.test(text)) found.push(`has ${name}`);
  if (NAMED_HAND.test(text)) found.push('names a specific hand; this page gives no example hands');
  for (const phrase of BANNED_PHRASES) {
    if (new RegExp(`(?<![a-z])${phrase}(?![a-z])`).test(plain)) found.push(`uses "${phrase}"`);
  }
  return found;
}

function checkText(issues: WorkDoneIssue[], path: string, value: unknown): void {
  if (!isNonEmptyText(value)) {
    issues.push({ path, message: 'write some text here' });
    return;
  }
  if (value !== value.trim()) issues.push({ path, message: 'remove the spaces at the start or end' });
  for (const message of wordProblems(value)) issues.push({ path, message });
}

function checkTextList(issues: WorkDoneIssue[], path: string, value: unknown): void {
  if (!Array.isArray(value) || value.length === 0) {
    issues.push({ path, message: 'list at least one paragraph' });
    return;
  }
  value.forEach((text, index) => checkText(issues, `${path}[${index}]`, text));
}

/** The number in a value such as "1,508,663", or null for words and ranges. */
export function plainNumber(value: string): number | null {
  return /^\d{1,3}(?:,\d{3})*$|^\d+$/.test(value) ? Number(value.replaceAll(',', '')) : null;
}

function checkFigure(issues: WorkDoneIssue[], path: string, figure: unknown): void {
  if (!isRecord(figure)) {
    issues.push({ path, message: 'must be an object with a value, label, text and kind' });
    return;
  }
  checkText(issues, `${path}.value`, figure.value);
  if (isNonEmptyText(figure.value) && !/\d/.test(figure.value)) issues.push({ path: `${path}.value`, message: 'a value needs a digit' });
  if (isNonEmptyText(figure.value) && /\+/.test(figure.value) && !isNonEmptyText(figure.spoken)) {
    issues.push({ path: `${path}.spoken`, message: 'an abbreviated value needs a full text for screen readers' });
  }
  if (figure.spoken !== undefined) checkText(issues, `${path}.spoken`, figure.spoken);
  checkText(issues, `${path}.label`, figure.label);
  checkText(issues, `${path}.text`, figure.text);
  if (figure.operator !== undefined && !OPERATORS.includes(figure.operator as string)) {
    issues.push({ path: `${path}.operator`, message: 'must be "times" or "equals" when given' });
  }
  if (!KINDS.includes(figure.kind as string)) issues.push({ path: `${path}.kind`, message: 'must be "measured" or "calculated"' });
}

/** Where a "times" or "equals" step is given, the sum has to come out right. */
function checkArithmetic(issues: WorkDoneIssue[], path: string, figures: unknown[]): void {
  let running: number | null = null;
  figures.forEach((figure, index) => {
    if (!isRecord(figure) || typeof figure.value !== 'string') return;
    const number = plainNumber(figure.value);
    if (figure.operator === 'times') running = running !== null && number !== null ? running * number : null;
    else if (figure.operator === 'equals') {
      if (running !== null && number !== null && running !== number) {
        issues.push({ path: `${path}[${index}].value`, message: `${figure.value} is not ${running.toLocaleString('en-US')}` });
      }
      running = number;
    } else running = number;
  });
}

function checkBlock(issues: WorkDoneIssue[], index: number, block: unknown): void {
  const path = `blocks[${index}]`;
  if (!isRecord(block)) {
    issues.push({ path, message: 'must be an object with an id, heading, summary and figures' });
    return;
  }
  const expected = WORK_DONE_BLOCKS[index];
  if (expected !== undefined && block.id !== expected[0]) issues.push({ path: `${path}.id`, message: `must be "${expected[0]}"` });
  if (expected !== undefined && block.heading !== expected[1]) issues.push({ path: `${path}.heading`, message: `must be "${expected[1]}"` });
  checkText(issues, `${path}.heading`, block.heading);
  checkText(issues, `${path}.summary`, block.summary);
  if (!Array.isArray(block.figures) || block.figures.length === 0) {
    issues.push({ path: `${path}.figures`, message: 'list at least one figure' });
    return;
  }
  block.figures.forEach((figure, at) => checkFigure(issues, `${path}.figures[${at}]`, figure));
  checkArithmetic(issues, `${path}.figures`, block.figures);
}

function checkIncludes(issues: WorkDoneIssue[], includes: unknown, asOf: unknown): void {
  if (!isRecord(includes)) {
    issues.push({ path: 'includes', message: 'must be an object with a heading and paragraphs' });
    return;
  }
  if (includes.heading !== WORK_DONE_INCLUDES_HEADING) {
    issues.push({ path: 'includes.heading', message: `must be "${WORK_DONE_INCLUDES_HEADING}"` });
  }
  checkTextList(issues, 'includes.paragraphs', includes.paragraphs);
  const formatted = typeof asOf === 'string' ? formatAsOf(asOf) : null;
  const last = Array.isArray(includes.paragraphs) ? includes.paragraphs[includes.paragraphs.length - 1] : undefined;
  if (formatted !== null && last !== `Figures as of ${formatted}.`) {
    issues.push({ path: 'includes.paragraphs', message: `the last paragraph must be "Figures as of ${formatted}."` });
  }
}

/** Every problem in the file, as a list. Empty means the page can show it. */
export function validateWorkDone(data: unknown): WorkDoneIssue[] {
  const issues: WorkDoneIssue[] = [];
  if (!isRecord(data)) return [{ path: '(file)', message: 'must be a JSON object' }];
  if (typeof data.asOf !== 'string' || formatAsOf(data.asOf) === null) {
    issues.push({ path: 'asOf', message: 'must be a real date written as YYYY-MM-DD' });
  }
  checkTextList(issues, 'intro', data.intro);
  checkText(issues, 'legend', data.legend);
  if (!Array.isArray(data.blocks)) {
    issues.push({ path: 'blocks', message: `must be a list of ${WORK_DONE_BLOCKS.length} blocks` });
  } else {
    if (data.blocks.length !== WORK_DONE_BLOCKS.length) {
      issues.push({ path: 'blocks', message: `needs ${WORK_DONE_BLOCKS.length} blocks, found ${data.blocks.length}` });
    }
    data.blocks.forEach((block, index) => checkBlock(issues, index, block));
  }
  checkIncludes(issues, data.includes, data.asOf);
  return issues;
}
