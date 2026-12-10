/**
 * Checks the "What's next" page content (app/src/content/whats-next.json). Every problem names
 * where it is, for example `groups[1].items[0].text: write one or two sentences, not 3`.
 * Nothing here throws: any value, however wrong, gives a list of problems.
 */

export interface WhatsNextIssue {
  path: string;
  message: string;
}

export interface WhatsNextItem {
  title: string;
  text: string;
}

export interface WhatsNextGroup {
  heading: string;
  items: WhatsNextItem[];
}

export interface WhatsNextContent {
  intro: string;
  groups: WhatsNextGroup[];
  closing: { text: string; linkText: string };
}

/** The group headings, in the order the page shows them. */
export const WHATS_NEXT_HEADINGS = ['Being worked on now', 'Planned next', 'Ideas for later'] as const;

const PRODUCT_NAME = 'GTO Libre';
const MAX_SENTENCES = 2;

const DASHES: ReadonlyArray<readonly [string, RegExp]> = [
  ['an em dash', /—/],
  ['an en dash', /–/],
  ['a spaced hyphen used as a dash', /\s-\s/],
  ['a double hyphen', /--/],
];

/** No promises about timing, and none of the app's banned phrases. */
const BANNED_PHRASES: readonly string[] = [
  'soon',
  'coming',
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
  'gto',
];

const DATE_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ['a year', /\b20\d\d\b/],
  ['a month', /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b/i],
  ['a quarter', /\bQ[1-4]\b/i],
  ['a release number', /\bv\d+(?:\.\d+)*\b/i],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function sentenceCount(text: string): number {
  return (text.match(/[.!?](?=\s|$)/g) ?? []).length;
}

function wordProblems(text: string): string[] {
  const plain = text.replaceAll(PRODUCT_NAME, '').toLowerCase();
  const found: string[] = [];
  for (const [name, pattern] of DASHES) if (pattern.test(text)) found.push(`has ${name}`);
  for (const [name, pattern] of DATE_PATTERNS) if (pattern.test(text)) found.push(`names ${name}; this page gives no dates`);
  for (const phrase of BANNED_PHRASES) {
    if (new RegExp(`(?<![a-z])${phrase}(?![a-z])`).test(plain)) found.push(`uses "${phrase}"`);
  }
  return found;
}

function checkText(issues: WhatsNextIssue[], path: string, value: unknown, options: { sentences?: boolean } = {}): void {
  if (!isNonEmptyText(value)) {
    issues.push({ path, message: 'write some text here' });
    return;
  }
  if (value !== value.trim()) issues.push({ path, message: 'remove the spaces at the start or end' });
  for (const message of wordProblems(value)) issues.push({ path, message });
  if (!options.sentences) return;
  const count = sentenceCount(value);
  if (count < 1 || count > MAX_SENTENCES) issues.push({ path, message: `write one or two sentences, not ${count}` });
}

function checkItem(issues: WhatsNextIssue[], path: string, item: unknown): void {
  if (!isRecord(item)) {
    issues.push({ path, message: 'must be an object with a title and a text' });
    return;
  }
  checkText(issues, `${path}.title`, item.title);
  if (isNonEmptyText(item.title) && /[.!?]$/.test(item.title)) {
    issues.push({ path: `${path}.title`, message: 'a title does not end with a full stop' });
  }
  checkText(issues, `${path}.text`, item.text, { sentences: true });
}

function checkGroup(issues: WhatsNextIssue[], index: number, group: unknown): void {
  const path = `groups[${index}]`;
  if (!isRecord(group)) {
    issues.push({ path, message: 'must be an object with a heading and items' });
    return;
  }
  const expected = WHATS_NEXT_HEADINGS[index];
  if (expected !== undefined && group.heading !== expected) {
    issues.push({ path: `${path}.heading`, message: `must be "${expected}"` });
  }
  checkText(issues, `${path}.heading`, group.heading);
  if (!Array.isArray(group.items) || group.items.length === 0) {
    issues.push({ path: `${path}.items`, message: 'list at least one item' });
    return;
  }
  group.items.forEach((item, at) => checkItem(issues, `${path}.items[${at}]`, item));
}

function checkClosing(issues: WhatsNextIssue[], closing: unknown): void {
  if (!isRecord(closing)) {
    issues.push({ path: 'closing', message: 'must be an object with text and linkText' });
    return;
  }
  checkText(issues, 'closing.text', closing.text);
  checkText(issues, 'closing.linkText', closing.linkText);
  if (isNonEmptyText(closing.text) && isNonEmptyText(closing.linkText)) {
    const parts = closing.text.split(closing.linkText).length - 1;
    if (parts !== 1) issues.push({ path: 'closing.linkText', message: `must appear once in the closing text, found ${parts}` });
  }
}

/** Every problem in the file, as a list. Empty means the page can show it. */
export function validateWhatsNext(data: unknown): WhatsNextIssue[] {
  const issues: WhatsNextIssue[] = [];
  if (!isRecord(data)) return [{ path: '(file)', message: 'must be a JSON object' }];
  checkText(issues, 'intro', data.intro);
  if (!Array.isArray(data.groups)) {
    issues.push({ path: 'groups', message: 'must be a list of three groups' });
  } else {
    if (data.groups.length !== WHATS_NEXT_HEADINGS.length) {
      issues.push({ path: 'groups', message: `needs ${WHATS_NEXT_HEADINGS.length} groups, found ${data.groups.length}` });
    }
    data.groups.forEach((group, index) => checkGroup(issues, index, group));
  }
  checkClosing(issues, data.closing);
  return issues;
}
