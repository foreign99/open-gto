import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Scans the app's source for text that reaches the user and breaks the copy rules: dashes
 * used as punctuation, and stock phrases. Comments, class lists, identifiers, URLs and
 * `data-*` values are skipped, and so are hyphens inside words ("six-player").
 * The generated sentences (explain.test.ts) and the rendered pages (e2e/copy-rule.spec.ts)
 * have their own checks; this one covers the strings those do not reach.
 */

const SRC = resolve(__dirname, '../src');
const SKIPPED_DIRS = [join(SRC, 'wasm', 'pkg'), join(SRC, 'data')];
const SOURCE_FILE = /\.(ts|tsx)$/;

/** JSX attributes whose values are never shown to the user. */
const HIDDEN_ATTRIBUTES = new Set([
  'className',
  'id',
  'key',
  'type',
  'role',
  'name',
  'htmlFor',
  'href',
  'rel',
  'target',
  'd',
  'viewBox',
  'fill',
  'stroke',
  'value',
  'autoComplete',
  'inputMode',
  'loading',
  'decoding',
  'src',
  'srcSet',
  'sizes',
  'xmlns',
]);

const BANNED_PHRASES = [
  'unlock',
  'seamless',
  'dive in',
  'elevate',
  'empower',
  'game-changer',
  "it's not just",
  "it’s not just",
  'simply',
  'robust',
  'leverage',
  'delve',
  "it's worth noting",
  "it’s worth noting",
  'in order to',
];

function listSourceFiles(dir: string): string[] {
  if (SKIPPED_DIRS.includes(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return listSourceFiles(path);
    return SOURCE_FILE.test(entry) ? [path] : [];
  });
}

function isHiddenAttribute(node: ts.Node): boolean {
  const attribute = node.parent && ts.isJsxExpression(node.parent) ? node.parent.parent : node.parent;
  if (!attribute || !ts.isJsxAttribute(attribute)) return false;
  const name = attribute.name.getText();
  return HIDDEN_ATTRIBUTES.has(name) || name.startsWith('data-') || name === 'aria-labelledby';
}

function isTypeOrImportPosition(node: ts.Node): boolean {
  for (let current = node.parent; current; current = current.parent) {
    if (
      ts.isImportDeclaration(current) ||
      ts.isExportDeclaration(current) ||
      ts.isLiteralTypeNode(current) ||
      ts.isTypeReferenceNode(current) ||
      ts.isImportTypeNode(current)
    ) {
      return true;
    }
    if (ts.isStatement(current)) return false;
  }
  return false;
}

/** Strings that name something rather than say something: keys, selectors, CSS, URLs. */
function looksLikeCode(text: string): boolean {
  if (/^[\w:.#/@%-]+$/.test(text)) return true; // one token such as "ace-high-dry" or "/learn"
  if (/^https?:\/\//.test(text)) return true;
  if (/var\(--|^--|\b(?:calc|rgb|hsl|color-mix|linear-gradient)\(/.test(text)) return true;
  return false;
}

interface Piece {
  text: string;
  line: number;
}

function collectText(file: string, source: string): Piece[] {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true, kind);
  const pieces: Piece[] = [];
  const add = (node: ts.Node, text: string) => {
    const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
    pieces.push({ text, line });
  };
  const visit = (node: ts.Node) => {
    const isText =
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node);
    if (isText && !isTypeOrImportPosition(node) && !isHiddenAttribute(node)) {
      const text = ts.isJsxText(node) ? node.text : (node as ts.StringLiteral).text;
      if (text.trim() !== '') add(node, text);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return pieces;
}

const DASH_PROBLEMS: readonly [string, RegExp][] = [
  ['em dash', /—|&mdash;|&#8212;|&#x2014;/],
  ['en dash', /–|&ndash;|&#8211;|&#x2013;/],
  ['spaced hyphen used as a dash', /\s-\s/],
  ['double hyphen', /\s--\s|\w--\w/],
];

/** Every problem in `pieces`, as "label:line: description". */
function findProblems(label: string, pieces: readonly Piece[]): string[] {
  const problems: string[] = [];
  for (const { text, line } of pieces) {
    if (looksLikeCode(text)) continue;
    for (const [name, pattern] of DASH_PROBLEMS) {
      if (pattern.test(text)) problems.push(`${label}:${line}: ${name} in ${JSON.stringify(text.trim())}`);
    }
    const lower = text.toLowerCase();
    for (const phrase of BANNED_PHRASES) {
      if (new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(lower)) {
        problems.push(`${label}:${line}: banned phrase "${phrase}" in ${JSON.stringify(text.trim())}`);
      }
    }
  }
  return problems;
}

/** Lesson and other content files: JSON whose strings are shown to the player. */
const CONTENT = join(SRC, 'content');
const CONTENT_PRAISE = ['great job', 'well done', 'awesome', 'amazing', 'nice work', 'good job', 'excellent', 'perfect'];
/** The app writes American English ("Practice", "color"), so the British forms are the ones banned. */
const BRITISH_SPELLING = [
  'colour',
  'colours',
  'coloured',
  'favourite',
  'centre',
  'centred',
  'grey',
  'analyse',
  'realise',
  'practising',
  'practise',
  'practised',
  'practises',
  'behaviour',
  'neighbour',
  'neighbours',
  'licence',
  'maths',
];

function listContentFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return listContentFiles(path);
    return entry.endsWith('.json') ? [path] : [];
  });
}

/** Every string value in a parsed JSON file. Keys are names, not copy, so they are left out. */
function jsonStrings(value: unknown): Piece[] {
  if (typeof value === 'string') return [{ text: value, line: 0 }];
  if (Array.isArray(value)) return value.flatMap(jsonStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(jsonStrings);
  return [];
}

function pieces(code: string): Piece[] {
  return collectText('sample.tsx', code);
}

describe('copy rules for text in the source', () => {
  const files = listSourceFiles(SRC);

  it('finds the app source', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('has no dashes used as punctuation and no stock phrases in user-facing text', () => {
    const problems = files.flatMap((file) =>
      findProblems(relative(SRC, file).split(sep).join('/'), collectText(file, readFileSync(file, 'utf8'))),
    );
    expect(problems).toEqual([]);
  });

  it('holds for every string in the lesson content files', () => {
    const files = listContentFiles(CONTENT);
    expect(files.length).toBeGreaterThan(0);
    const problems = files.flatMap((file) => {
      const label = relative(SRC, file).split(sep).join('/');
      const strings = jsonStrings(JSON.parse(readFileSync(file, 'utf8')));
      const found = findProblems(label, strings);
      for (const { text } of strings) {
        if (text.includes('!')) found.push(`${label}: exclamation mark in ${JSON.stringify(text)}`);
        const praise = CONTENT_PRAISE.find((word) => new RegExp(`\\b${word}\\b`, 'i').test(text));
        if (praise) found.push(`${label}: praise word "${praise}" in ${JSON.stringify(text)}`);
        const british = BRITISH_SPELLING.find((word) => new RegExp(`\\b${word}\\b`, 'i').test(text));
        if (british) found.push(`${label}: British spelling "${british}" in ${JSON.stringify(text)}`);
      }
      return found;
    });
    expect(problems).toEqual([]);
  });

  it('catches an exclamation mark, praise and British spelling in content', () => {
    const strings = jsonStrings({ a: 'Great job!', b: ['Practise the colour'] });
    expect(strings.map((piece) => piece.text)).toEqual(['Great job!', 'Practise the colour']);
    expect(CONTENT_PRAISE.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(strings[0].text))).toBe(true);
    expect(BRITISH_SPELLING.filter((word) => new RegExp(`\\b${word}\\b`, 'i').test(strings[1].text))).toEqual(['colour', 'practise']);
  });

  it('catches an em dash, an en dash, a spaced hyphen and a banned phrase', () => {
    const found = findProblems(
      'sample',
      pieces(`const a = 'Fold — always'; const b = <p>5–25% of hands</p>; const c = 'one - two'; const d = 'simply raise';`),
    );
    expect(found).toHaveLength(4);
  });

  it('leaves hyphens inside words, minus signs, ids and CSS alone', () => {
    const found = findProblems(
      'sample',
      pieces(`const a = 'a six-player re-raise'; const b = 'var(--ink-muted)'; const c = 'ace-high-dry'; const d = 'You lose 1 big blind (-1)';`),
    );
    expect(found).toEqual([]);
  });
});
