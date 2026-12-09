import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HAND_LIMITS } from '@schema/hand.types';
import { handToJson, parseHand, parseHandText, type ParseResult } from '../../src/lib/hands/parse';
import { validateHand } from '../../src/lib/hands/replay';
import { handA as builtHandA, handB as builtHandB, makeHand } from './helpers';
import { isPlainObject, type JsonObject } from '../../src/lib/hands/raw';

const fixture = (name: string): JsonObject => JSON.parse(readFileSync(resolve(__dirname, `../fixtures/hands/${name}.json`), 'utf8')) as JsonObject;
const handA = (): JsonObject => fixture('v1-hand-a');
const handB = (): JsonObject => fixture('v1-hand-b');

type Path = (string | number)[];

/** A copy of `root` with the value at `path` replaced. Use `undefined` to remove the key. */
function setAt(root: JsonObject, path: Path, value: unknown): JsonObject {
  const copy = structuredClone(root) as Record<string | number, unknown>;
  let cursor: Record<string | number, unknown> = copy;
  for (const key of path.slice(0, -1)) cursor = cursor[key] as Record<string | number, unknown>;
  const last = path[path.length - 1];
  if (value === undefined) delete cursor[last];
  else cursor[last] = value;
  return copy as JsonObject;
}

function failedWith(result: ParseResult, code: string, reason?: string | RegExp): void {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.code).toBe(code);
  if (typeof reason === 'string') expect(result.reason).toBe(reason);
  else if (reason) expect(result.reason).toMatch(reason);
}

const streetsOf = (input: JsonObject): JsonObject[] => input.streets as JsonObject[];
const actionsOf = (street: JsonObject): JsonObject[] => street.actions as JsonObject[];

describe('good hands', () => {
  it('reads Hand A and Hand B from their files', () => {
    for (const hand of [handA(), handB()]) {
      const result = parseHand(hand);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.readOnly).toBe(false);
      expect(result.migratedFrom).toBeNull();
      expect(result.hand.seats).toHaveLength(6);
    }
  });

  it('rebuilds a fresh object rather than handing back the input', () => {
    const input = handA();
    const result = parseHand(input);
    expect(result.ok && result.hand).not.toBe(input);
    expect(result.ok && result.raw).not.toBe(input);
    expect(result.ok && result.hand.streets).not.toBe(input.streets);
  });

  it('is not changed by parsing', () => {
    const input = handA();
    const before = JSON.stringify(input);
    parseHand(input);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('fills in defaults for the optional fields', () => {
    const input = handB();
    for (const key of ['title', 'notes', 'actionNotes', 'tags', 'links', 'showdown']) delete input[key];
    const result = parseHand(input);
    expect(result.ok && result.hand).toMatchObject({
      title: '',
      notes: '',
      actionNotes: [],
      tags: [],
      links: { lessons: [], spots: [] },
      showdown: { shown: [], winners: [] },
    });
  });

  it('reads JSON text, with or without a byte order mark', () => {
    expect(parseHandText(JSON.stringify(handA())).ok).toBe(true);
    expect(parseHandText(`\uFEFF${JSON.stringify(handA())}`).ok).toBe(true);
  });

  it('accepts a draft that stops anywhere, and an unfinished hand marked as ends early', () => {
    const started = setAt(setAt(handA(), ['status'], 'draft'), ['showdown'], { shown: [], winners: [] });
    const draft = setAt(started, ['streets'], [{ street: 'preflop', actions: [{ seat: 1, act: 'fold' }] }]);
    expect(parseHand(draft).ok).toBe(true);
    expect(parseHand(setAt(draft, ['status'], 'ends-early')).ok).toBe(true);
    expect(parseHand(setAt(draft, ['streets'], [])).ok).toBe(true);
  });

  it('sorts seats and writes a seat name only when there is one', () => {
    const reversed = [...(handA().seats as JsonObject[])].reverse().map((s) => (s.seat === 6 ? { ...s, name: '  Dan  ' } : s));
    const result = parseHand({ ...handA(), seats: reversed });
    expect(result.ok && result.hand.seats.map((s) => s.seat)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(result.ok && result.hand.seats[5].name).toBe('Dan');
    expect(result.ok && 'name' in result.hand.seats[0]).toBe(false);
  });
});

describe('wrong types and values', () => {
  const cases: [string, Path, unknown][] = [
    ['format', ['format'], 'other'],
    ['format missing', ['format'], undefined],
    ['schemaVersion text', ['schemaVersion'], '1'],
    ['schemaVersion zero', ['schemaVersion'], 0],
    ['schemaVersion fraction', ['schemaVersion'], 1.5],
    ['minReaderVersion above schemaVersion', ['minReaderVersion'], 2],
    ['id with a slash', ['id'], 'a/b'],
    ['id with markup', ['id'], '<script>'],
    ['id too long', ['id'], 'a'.repeat(65)],
    ['id number', ['id'], 5],
    ['rev negative', ['rev'], -1],
    ['rev fraction', ['rev'], 1.5],
    ['createdAt not a time', ['createdAt'], 'yesterday'],
    ['updatedAt impossible day', ['updatedAt'], '2026-02-30T10:00:00Z'],
    ['updatedAt hour 25', ['updatedAt'], '2026-02-10T25:00:00Z'],
    ['status', ['status'], 'done'],
    ['kind', ['kind'], 'real'],
    ['playedOn impossible', ['playedOn'], '2026-13-01'],
    ['playedOn text', ['playedOn'], 'today'],
    ['title number', ['title'], 5],
    ['notes object', ['notes'], {}],
    ['game missing', ['game'], undefined],
    ['game array', ['game'], []],
    ['variant', ['game', 'variant'], 'plo'],
    ['tableSize 1', ['game', 'tableSize'], 1],
    ['tableSize 10', ['game', 'tableSize'], 10],
    ['tableSize text', ['game', 'tableSize'], '6'],
    ['unit', ['game', 'unit'], 'dollars'],
    ['small blind above big blind', ['game', 'smallBlind'], 2],
    ['big blind zero', ['game', 'bigBlind'], 0],
    ['ante type', ['game', 'ante', 'type'], 'all'],
    ['straddle not above big blind', ['game', 'straddle'], { amount: 1 }],
    ['straddle text', ['game', 'straddle'], 'yes'],
    ['button missing', ['button'], undefined],
    ['button not dealt in', ['button'], 7],
    ['button fraction', ['button'], 1.5],
    ['seats object', ['seats'], {}],
    ['seats one', ['seats'], [{ seat: 1, stack: 100 }]],
    ['seat zero', ['seats', 0, 'seat'], 0],
    ['seat beyond table', ['seats', 0, 'seat'], 7],
    ['seat fraction', ['seats', 0, 'seat'], 1.5],
    ['hero text', ['seats', 0, 'hero'], 'yes'],
    ['stack text', ['seats', 0, 'stack'], '100'],
    ['stack zero', ['seats', 0, 'stack'], 0],
    ['stack negative', ['seats', 0, 'stack'], -5],
    ['stack three decimals', ['seats', 0, 'stack'], 100.001],
    ['stack too large', ['seats', 0, 'stack'], 1e10],
    ['stack null', ['seats', 0, 'stack'], null],
    ['cards one', ['seats', 3, 'cards'], ['Ah']],
    ['cards three', ['seats', 3, 'cards'], ['Ah', 'Kd', 'Qs']],
    ['cards text', ['seats', 3, 'cards'], 'AhKd'],
    ['card not in the deck', ['seats', 3, 'cards'], ['Ah', 'Xd']],
    ['card ten as 10', ['seats', 3, 'cards'], ['Ah', '10d']],
    ['card lower case rank', ['seats', 3, 'cards'], ['ah', 'Kd']],
    ['card upper case suit', ['seats', 3, 'cards'], ['AH', 'Kd']],
    ['card number', ['seats', 3, 'cards'], [1, 2]],
    ['streets object', ['streets'], {}],
    ['street name', ['streets', 0, 'street'], 'pre'],
    ['street cards on preflop', ['streets', 0, 'cards'], ['Ah']],
    ['flop with two cards', ['streets', 1, 'cards'], ['Qs', '7d']],
    ['turn with two cards', ['streets', 2, 'cards'], ['5h', '6h']],
    ['actions text', ['streets', 0, 'actions'], 'fold'],
    ['action kind', ['streets', 0, 'actions', 0, 'act'], 'muck'],
    ['action seat zero', ['streets', 0, 'actions', 0, 'seat'], 0],
    ['action seat text', ['streets', 0, 'actions', 0, 'seat'], '1'],
    ['raise without amount', ['streets', 0, 'actions', 3, 'to'], undefined],
    ['raise negative', ['streets', 0, 'actions', 3, 'to'], -2.5],
    ['raise zero', ['streets', 0, 'actions', 3, 'to'], 0],
    ['raise text', ['streets', 0, 'actions', 3, 'to'], '2.5'],
    ['raise null', ['streets', 0, 'actions', 3, 'to'], null],
    ['allIn text', ['streets', 0, 'actions', 0, 'allIn'], 'yes'],
    ['showdown text', ['showdown'], 'none'],
    ['shown text', ['showdown', 'shown'], 'all'],
    ['winner pot negative', ['showdown', 'winners', 0, 'pot'], -1],
    ['winner seats text', ['showdown', 'winners', 0, 'seats'], '6'],
    ['actionNotes object', ['actionNotes'], {}],
    ['action note index fraction', ['actionNotes', 0, 'index'], 0.5],
    ['action note text number', ['actionNotes', 0, 'text'], 5],
    ['tags text', ['tags'], 'a'],
    ['tag number', ['tags', 0], 5],
    ['links text', ['links'], 'x'],
    ['lesson links text', ['links', 'lessons'], 'x'],
  ];

  it.each(cases)('rejects %s', (_label, path, value) => {
    expect(parseHand(setAt(handA(), path, value)).ok).toBe(false);
  });

  it.each([null, undefined, 0, 5, 'text', true, [], [handA()], () => 1, Symbol('x'), 10n, new Date(), new Map(), /x/])(
    'rejects input that is not an object (%s)',
    (value) => {
      failedWith(parseHand(value), 'invalid');
    },
  );

  it('rejects numbers that are not finite or not allowed', () => {
    for (const bad of [NaN, Infinity, -Infinity, -0.01, 1e9 + 1, 0.001, 1e21]) {
      expect(parseHand(setAt(handA(), ['seats', 0, 'stack'], bad)).ok).toBe(false);
      expect(parseHand(setAt(handA(), ['streets', 0, 'actions', 3, 'to'], bad)).ok).toBe(false);
    }
  });

  it('accepts the largest amounts and two decimals', () => {
    const input = setAt(setAt(handA(), ['seats', 0, 'stack'], 1_000_000_000), ['seats', 1, 'stack'], 99.99);
    expect(parseHand(input).ok).toBe(true);
  });

  it('refuses a repeated seat and more than one hero', () => {
    failedWith(parseHand(setAt(handA(), ['seats', 1, 'seat'], 1)), 'invalid', 'Seat 1 is used twice');
    failedWith(parseHand(setAt(handA(), ['seats', 0, 'hero'], true)), 'invalid', 'More than one seat is marked as the hero');
  });

  it('refuses a card that appears twice, wherever it is', () => {
    failedWith(parseHand(setAt(handA(), ['seats', 0, 'cards'], ['Ah', '9c'])), 'invalid', 'The card Ah appears twice');
    failedWith(parseHand(setAt(handA(), ['streets', 1, 'cards'], ['Qs', 'Qs', '2c'])), 'invalid', 'The card Qs appears twice');
    failedWith(parseHand(setAt(handA(), ['streets', 3, 'cards'], ['Qs'])), 'invalid', 'The card Qs appears twice');
    failedWith(parseHand(setAt(handA(), ['showdown', 'shown'], [{ seat: 6, cards: ['Ah', '2s'], mucked: false }])), 'invalid');
  });

  it('refuses streets out of order or repeated', () => {
    const streets = streetsOf(handA());
    failedWith(parseHand(setAt(handA(), ['streets'], [streets[1], streets[0]])), 'invalid', 'The streets are repeated or out of order');
    failedWith(parseHand(setAt(handA(), ['streets'], [streets[0], streets[0]])), 'invalid', 'The streets are repeated or out of order');
  });
});

describe('size limits', () => {
  it('refuses a text that is far too long without cutting it', () => {
    failedWith(parseHand(setAt(handA(), ['notes'], 'x'.repeat(10_000_001))), 'invalid');
    failedWith(parseHand(setAt(handA(), ['notes'], 'x'.repeat(HAND_LIMITS.rawStringChars + 1))), 'invalid');
  });

  it('cuts text to the limits of the format', () => {
    let input = setAt(handA(), ['notes'], 'n'.repeat(6000));
    input = setAt(input, ['title'], 't'.repeat(500));
    input = setAt(input, ['game', 'stakesLabel'], 's'.repeat(500));
    input = setAt(input, ['seats', 5, 'name'], 'p'.repeat(500));
    input = setAt(input, ['actionNotes', 0, 'text'], 'a'.repeat(5000));
    const result = parseHand(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.hand.notes).toHaveLength(HAND_LIMITS.notes);
    expect(result.hand.title).toHaveLength(HAND_LIMITS.title);
    expect(result.hand.game.stakesLabel).toHaveLength(HAND_LIMITS.stakesLabel);
    expect(result.hand.seats[5].name).toHaveLength(HAND_LIMITS.name);
    expect(result.hand.actionNotes[0].text).toHaveLength(HAND_LIMITS.actionNote);
  });

  it('keeps at most 20 tags of 32 characters, without repeats or empties', () => {
    const tags = [...Array.from({ length: 30 }, (_, i) => `tag ${i}`), 'tag 1', '', '   ', 'z'.repeat(100)];
    const result = parseHand(setAt(handA(), ['tags'], tags));
    expect(result.ok && result.hand.tags).toHaveLength(20);
    const long = parseHand(setAt(handA(), ['tags'], ['z'.repeat(100)]));
    expect(long.ok && long.hand.tags[0]).toHaveLength(HAND_LIMITS.tagLength);
  });

  it('refuses lists that are far too long', () => {
    const folds = (n: number) => Array.from({ length: n }, () => ({ seat: 1, act: 'fold' }));
    failedWith(parseHand(setAt(handA(), ['seats'], Array.from({ length: 10 }, (_, i) => ({ seat: i + 1, stack: 1 })))), 'invalid');
    failedWith(parseHand(setAt(handA(), ['streets', 0, 'actions'], folds(5000))), 'invalid');
    failedWith(parseHand(setAt(handA(), ['streets', 0, 'actions'], folds(301))), 'invalid');
    failedWith(parseHand(setAt(handA(), ['tags'], new Array(1_000_000).fill('t'))), 'invalid');
    failedWith(parseHand(setAt(handA(), ['streets'], new Array(5).fill({ street: 'preflop', actions: [] }))), 'invalid');
  });

  it('refuses a hand with too many actions in total', () => {
    const streets = ['preflop', 'flop', 'turn', 'river'].map((street) => ({
      street,
      actions: Array.from({ length: 300 }, () => ({ seat: 1, act: 'fold' })),
    }));
    failedWith(parseHand(setAt(handA(), ['streets'], streets)), 'invalid', 'The hand has too many actions');
  });

  it('refuses objects with too many keys and too many values in unknown fields', () => {
    const keys = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, 1]));
    failedWith(parseHand({ ...handA(), extra: keys }), 'invalid');
    const values = Array.from({ length: 30 }, () => Array.from({ length: 1000 }, () => 1));
    failedWith(parseHand({ ...handA(), extra: values }), 'invalid', 'The hand has too many values');
  });

  it('refuses nesting that is too deep, without overflowing the stack', () => {
    let deep: unknown = {};
    for (let i = 0; i < 100_000; i++) deep = { a: deep };
    failedWith(parseHand({ ...handA(), extra: deep }), 'invalid', 'The hand is nested too deeply');
    let list: unknown = [];
    for (let i = 0; i < 100_000; i++) list = [list];
    failedWith(parseHand({ ...handA(), extra: list }), 'invalid', 'The hand is nested too deeply');
    failedWith(parseHand(deep), 'invalid');
  });

  it('refuses a sparse list and values that are not JSON inside a list', () => {
    // eslint-disable-next-line no-sparse-arrays
    failedWith(parseHand({ ...handA(), tags: ['a', , 'b'] }), 'invalid');
    failedWith(parseHand({ ...handA(), extra: [undefined] }), 'invalid');
    failedWith(parseHand({ ...handA(), extra: { f: () => 1 } }), 'invalid');
    failedWith(parseHand({ ...handA(), extra: { n: NaN } }), 'invalid');
  });

  it('refuses a self-referencing object', () => {
    const loop: Record<string, unknown> = { ...handA() };
    loop.self = loop;
    failedWith(parseHand(loop), 'invalid', 'The hand is nested too deeply');
  });

  it('refuses a hand text over the limit before parsing it', () => {
    failedWith(parseHandText(' '.repeat(HAND_LIMITS.jsonChars + 1)), 'invalid', 'The hand file is too big');
  });
});

describe('input that is not JSON', () => {
  const sources = ['not json', '', '{', '[]', 'null', '{"a":', "{'format':'gto-libre-hand'}", '\u0000\u0001', '['.repeat(900_000), '{"a":'.repeat(100_000)];

  it.each(sources.map((s, i) => [i, s] as const))('rejects text %i', (_index, source) => {
    expect(parseHandText(source).ok).toBe(false);
  });

  it.each([undefined, null, 5, {}, [], true])('rejects a hand file that is not text (%s)', (source) => {
    failedWith(parseHandText(source), 'invalid', 'A hand file must be text');
  });
});

describe('prototype keys', () => {
  it('never copies __proto__, constructor or prototype, at any level', () => {
    const base = JSON.stringify(handA());
    const text = base
      .replace('"format"', '"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"prototype":{"polluted":true},"format"')
      .replace('"seat":1,', '"seat":1,"__proto__":{"polluted":true},')
      .replace('"notes"', '"extra":{"constructor":{"prototype":{"polluted":true}},"deep":{"__proto__":{"polluted":true}}},"notes"');
    const result = parseHandText(text);
    expect(result.ok).toBe(true);
    expect(({}) as Record<string, unknown>).not.toHaveProperty('polluted');
    expect(Object.prototype).not.toHaveProperty('polluted');
    if (!result.ok) return;
    const everyKey = (value: unknown): string[] =>
      isPlainObject(value) ? Object.keys(value).flatMap((k) => [k, ...everyKey(value[k])]) : Array.isArray(value) ? value.flatMap(everyKey) : [];
    const keys = everyKey(handToJson(result.hand, result.raw));
    expect(keys).not.toContain('__proto__');
    expect(keys).not.toContain('constructor');
    expect(keys).not.toContain('prototype');
    expect(keys).not.toContain('polluted');
    expect(Object.getPrototypeOf(result.raw)).toBe(Object.prototype);
  });

  it('is not fooled by a seat that carries inherited fields', () => {
    const inherited = Object.create({ stack: 5, hero: true }) as Record<string, unknown>;
    inherited.seat = 2;
    const rest = (handA().seats as JsonObject[]).slice(2);
    const result = parseHand({ ...handA(), seats: [{ seat: 1, stack: 100 }, inherited, ...rest] });
    expect(result.ok).toBe(false);
  });
});

describe('text and links', () => {
  it('removes control and bidirectional override characters', () => {
    const input = setAt(setAt(handA(), ['title'], 'a\u0000b\u202Ec\u2066d\u200Fe\u0007f\u0085g'), ['notes'], 'one\ttwo\r\nthree\u0000\u001B[31m');
    const result = parseHand(input);
    expect(result.ok && result.hand.title).toBe('abcdefg');
    expect(result.ok && result.hand.notes).toBe('one two\nthree[31m');
  });

  it('puts single line fields on one line and trims them', () => {
    const result = parseHand(setAt(handA(), ['title'], '  two\nlines\t here  '));
    expect(result.ok && result.hand.title).toBe('two lines here');
  });

  it('keeps markup as plain text, to be shown only as text', () => {
    const attack = '<img src=x onerror=alert(1)> [x](javascript:alert(1)) <script>alert(1)</script>';
    const result = parseHand(setAt(setAt(handA(), ['notes'], attack), ['tags'], ['<b>bold</b>']));
    expect(result.ok && result.hand.notes).toBe(attack);
    expect(result.ok && result.hand.tags).toEqual(['<b>bold</b>']);
  });

  it('removes a split surrogate pair left by cutting', () => {
    const input = setAt(handA(), ['game', 'stakesLabel'], `${'a'.repeat(39)}\u{1F600}`);
    const result = parseHand(input);
    expect(result.ok && result.hand.game.stakesLabel).toBe('a'.repeat(39));
    const lone = parseHand(setAt(handA(), ['title'], 'a\uD800b'));
    expect(lone.ok && lone.hand.title).toBe('ab');
  });

  it('keeps only link ids that cannot be addresses, and at most 20', () => {
    const lessons = ['pot-odds', 'javascript:alert(1)', 'https://example.com', '../x', '<b>', '/etc', 'a b', 'mdf', 'pot-odds', 'x'.repeat(65), '', 5, null];
    const spots = Array.from({ length: 40 }, (_, i) => `spot-${i}`);
    const result = parseHand(setAt(handA(), ['links'], { lessons, spots }));
    expect(result.ok && result.hand.links.lessons).toEqual(['pot-odds', 'mdf']);
    expect(result.ok && result.hand.links.spots).toHaveLength(20);
  });

  it('drops action notes that point at no action, are empty or repeat', () => {
    const notes = [
      { street: 'river', index: 0, text: 'kept' },
      { street: 'river', index: 0, text: 'repeat' },
      { street: 'river', index: 9, text: 'no such action' },
      { street: 'turn', index: 0, text: '' },
      { street: 'flop', index: 1, text: 'also kept' },
    ];
    const result = parseHand(setAt(handA(), ['actionNotes'], notes));
    expect(result.ok && result.hand.actionNotes.map((n) => n.text)).toEqual(['kept', 'also kept']);
  });
});

describe('illegal hands are rejected with a reason', () => {
  it('rejects a check while facing a bet', () => {
    failedWith(parseHand(setAt(handA(), ['streets', 0, 'actions', 0], { seat: 1, act: 'check' })), 'illegal', 'Seat 1 checks while facing a bet, preflop');
  });

  it('rejects an action out of turn', () => {
    failedWith(parseHand(setAt(handA(), ['streets', 0, 'actions', 0, 'seat'], 2)), 'illegal', 'Seat 2 acts out of turn, seat 1 is next, preflop');
  });

  it('rejects a raise below the minimum', () => {
    failedWith(parseHand(setAt(handA(), ['streets', 0, 'actions', 3, 'to'], 1.5)), 'illegal', 'Seat 4 raises less than the minimum, preflop');
  });

  it('rejects a bet that is more than the stack and a false all-in', () => {
    failedWith(parseHand(setAt(handA(), ['streets', 1, 'actions', 1, 'to'], 500)), 'illegal', 'Seat 4 bets more than their stack, flop');
    failedWith(parseHand(setAt(handA(), ['streets', 1, 'actions', 1, 'allIn'], true)), 'illegal', 'Seat 4 is marked all-in but has chips left, flop');
  });

  it('rejects a bet where a raise is needed', () => {
    failedWith(parseHand(setAt(handA(), ['streets', 0, 'actions', 3, 'act'], 'bet')), 'illegal', 'Seat 4 bets but must raise, preflop');
  });

  it('rejects an action after the betting is over and one before the cards', () => {
    const river = actionsOf(streetsOf(handA())[3]);
    const extra = setAt(handA(), ['streets', 3, 'actions'], [...river, { seat: 6, act: 'check' }]);
    failedWith(parseHand(extra), 'illegal', /after the hand is over/);
    const noFlop = setAt(handA(), ['streets', 1, 'cards'], undefined);
    failedWith(parseHand(noFlop), 'illegal', /acts on the flop but the hand is on the preflop/);
  });

  it('rejects a board card that matches a known hole card', () => {
    failedWith(parseHand(setAt(handA(), ['streets', 1, 'cards'], ['Ah', '7d', '2c'])), 'invalid', 'The card Ah appears twice');
  });

  it('rejects a complete hand that has not reached its end', () => {
    const cut = setAt(setAt(handA(), ['showdown'], { shown: [], winners: [] }), ['streets', 3, 'actions'], [{ seat: 6, act: 'bet', to: 6.8 }]);
    failedWith(parseHand(cut), 'illegal', 'The hand is marked complete but seat 4 is still to act');
    expect(parseHand(setAt(cut, ['status'], 'ends-early')).ok).toBe(true);
  });

  it('rejects a complete hand whose betting closed but whose board is not dealt', () => {
    const preflopOnly = setAt(setAt(handA(), ['showdown'], { shown: [], winners: [] }), ['streets'], [streetsOf(handA())[0]]);
    failedWith(parseHand(preflopOnly), 'illegal', 'The hand is marked complete but the board is not dealt');
    expect(parseHand(setAt(preflopOnly, ['status'], 'ends-early')).ok).toBe(true);
  });

  it('rejects a complete showdown with no winner, and winners that do not match the cards', () => {
    failedWith(parseHand(setAt(handA(), ['showdown', 'winners'], [])), 'illegal', 'The hand is marked complete but a pot has no winner');
    failedWith(parseHand(setAt(handA(), ['showdown', 'winners'], [{ pot: 0, seats: [1] }])), 'illegal', 'A winner of pot 0 is not in that pot');
    failedWith(parseHand(setAt(handA(), ['showdown', 'winners'], [{ pot: 3, seats: [6] }])), 'illegal');
    const known = setAt(setAt(handA(), ['seats', 5, 'cards'], ['Kc', '9c']), ['showdown', 'winners'], [{ pot: 0, seats: [6] }]);
    failedWith(parseHand(known), 'illegal', 'The stored winners of pot 0 do not match the cards');
    const right = setAt(known, ['showdown', 'winners'], [{ pot: 0, seats: [4] }]);
    expect(parseHand(right).ok).toBe(true);
  });

  it('rejects showdown details for a hand that ended on a fold', () => {
    const input = { ...handB(), showdown: { shown: [{ seat: 3, cards: null, mucked: false }], winners: [] } };
    failedWith(parseHand(input), 'illegal', 'Showdown details are given for a hand that did not reach a showdown');
  });

  it('can skip the replay when asked, for reading a hand the engine would refuse', () => {
    const input = setAt(handA(), ['streets', 0, 'actions', 0], { seat: 1, act: 'check' });
    expect(parseHand(input).ok).toBe(false);
    expect(parseHand(input, { replay: false }).ok).toBe(true);
  });
});

describe('versions and unknown fields', () => {
  const newer = (): JsonObject => ({
    ...handA(),
    schemaVersion: 2,
    minReaderVersion: 1,
    checks: [{ street: 'river', result: { call: 0.82 } }],
    game: { ...(handA().game as JsonObject), rake: { percent: 5, cap: 3 } },
  });

  it('opens a hand from a newer version read-only when it says this version can read it', () => {
    const result = parseHand(newer());
    expect(result.ok && result.readOnly).toBe(true);
    expect(result.ok && result.hand.schemaVersion).toBe(2);
  });

  it('opens a newer hand read-only without the replay, as its rules may be ones this engine lacks', () => {
    const input = setAt(newer(), ['streets', 0, 'actions', 0], { seat: 1, act: 'check' });
    const result = parseHand(input);
    expect(result.ok && result.readOnly).toBe(true);
  });

  it('still refuses a newer hand that repeats a card or breaks the format', () => {
    failedWith(parseHand(setAt(newer(), ['streets', 1, 'cards', 0], 'Ah')), 'invalid');
    failedWith(parseHand({ ...newer(), status: 'unknown' }), 'invalid');
  });

  it('lists a hand that needs a newer version and keeps it untouched', () => {
    const input: JsonObject = { ...newer(), minReaderVersion: 2, streets: 'a new shape' };
    const result = parseHand(input);
    failedWith(result, 'needs-newer-version', 'Needs a newer version of GTO Libre');
    expect(!result.ok && result.raw).toEqual(input);
  });

  it('refuses a version that is not a version', () => {
    for (const version of [0, -1, 1.5, '2', null, 2_000_000]) failedWith(parseHand({ ...handA(), schemaVersion: version }), 'invalid');
  });

  it('keeps unknown fields through parse, edit and save', () => {
    const result = parseHand(newer());
    if (!result.ok) throw new Error(result.reason);
    const edited = { ...result.hand, notes: 'changed', rev: result.hand.rev + 1 };
    const saved = handToJson(edited, result.raw);
    expect(saved.checks).toEqual([{ street: 'river', result: { call: 0.82 } }]);
    expect((saved.game as JsonObject).rake).toEqual({ percent: 5, cap: 3 });
    expect(saved.notes).toBe('changed');
    expect(saved.rev).toBe(5);
    const again = parseHand(saved);
    expect(again.ok && again.raw.checks).toEqual(newer().checks);
  });

  it('keeps unknown fields inside seats, streets, actions and notes, matched to the right item', () => {
    const input = structuredClone(handA()) as JsonObject;
    (input.seats as JsonObject[])[3].color = 'red';
    actionsOf(streetsOf(input)[1])[1].future = 'bet-flag';
    streetsOf(input)[1].sizing = 'third';
    (input.actionNotes as JsonObject[])[0].mood = 'unsure';
    const result = parseHand(input);
    if (!result.ok) throw new Error(result.reason);
    const saved = handToJson(result.hand, result.raw);
    expect((saved.seats as JsonObject[])[3].color).toBe('red');
    expect(actionsOf(streetsOf(saved)[1])[1].future).toBe('bet-flag');
    expect(streetsOf(saved)[1].sizing).toBe('third');
    expect((saved.actionNotes as JsonObject[])[0].mood).toBe('unsure');
  });

  it('does not attach an unknown action field to a different action after an edit', () => {
    const input = structuredClone(handA()) as JsonObject;
    actionsOf(streetsOf(input)[1])[1].future = 'bet-flag';
    const result = parseHand(input);
    if (!result.ok) throw new Error(result.reason);
    const flop = result.hand.streets[1];
    const withMiddle = (middle: { seat: number; act: 'bet' | 'check'; to?: number }) => ({
      ...result.hand,
      streets: [result.hand.streets[0], { ...flop, actions: [flop.actions[0], middle, flop.actions[2]] }, ...result.hand.streets.slice(2)],
    });
    const sameAction = handToJson(withMiddle({ seat: 4, act: 'bet', to: 2 }), result.raw);
    expect(actionsOf(streetsOf(sameAction)[1])[1].future).toBe('bet-flag');
    const changedAction = handToJson(withMiddle({ seat: 4, act: 'check' }), result.raw);
    expect(actionsOf(streetsOf(changedAction)[1])[1].future).toBeUndefined();
  });

  // An edit can remove a known optional field (hero, name, allIn). The stored copy of the
  // input must not put it back, or the saved hand says something else or no longer parses.
  it('does not bring back a known field that an edit removed', () => {
    const input = structuredClone(handA()) as JsonObject;
    (input.seats as JsonObject[])[0].name = 'Ann';
    const result = parseHand(input);
    if (!result.ok) throw new Error(result.reason);
    const seats = result.hand.seats.map((seat) => {
      if (seat.seat === 1) return { seat: seat.seat, stack: seat.stack, cards: seat.cards };
      if (seat.seat === 4) return { seat: seat.seat, stack: seat.stack, cards: seat.cards };
      if (seat.seat === 6) return { ...seat, hero: true as const };
      return seat;
    });
    const saved = handToJson({ ...result.hand, seats }, result.raw);
    const savedSeats = saved.seats as JsonObject[];
    expect(savedSeats.filter((seat) => seat.hero === true).map((seat) => seat.seat)).toEqual([6]);
    expect(savedSeats[0]).not.toHaveProperty('name');
    expect(parseHand(saved).ok).toBe(true);
  });

  it('does not bring back an all-in mark that an edit removed', () => {
    const allInHand = makeHand({ stacks: { 4: 30 }, status: 'draft', script: '1:f 2:f 3:f 4:r30! 5:f' });
    const result = parseHand(JSON.parse(JSON.stringify(allInHand)));
    if (!result.ok) throw new Error(result.reason);
    const preflop = result.hand.streets[0];
    const actions = preflop.actions.map((action) => (action.seat === 4 ? { seat: 4, act: 'raise' as const, to: 20 } : action));
    const saved = handToJson({ ...result.hand, streets: [{ ...preflop, actions }] }, result.raw);
    const raise = ((saved.streets as JsonObject[])[0].actions as JsonObject[])[3];
    expect(raise).not.toHaveProperty('allIn');
    expect(parseHand(saved).ok).toBe(true);
  });

  it('does not copy unknown fields from the input into the hand itself', () => {
    const seats = (handA().seats as JsonObject[]).map((s) => ({ ...s, extra: 1 }));
    const result = parseHand({ ...handA(), admin: true, seats });
    expect(result.ok && result.hand).not.toHaveProperty('admin');
    expect(result.ok && result.hand.seats[0]).not.toHaveProperty('extra');
  });

  it('writes the hand as plain JSON that parses back to the same hand', () => {
    const result = parseHand(handA());
    if (!result.ok) throw new Error(result.reason);
    const again = parseHandText(JSON.stringify(handToJson(result.hand, result.raw)));
    expect(again.ok && again.hand).toEqual(result.hand);
  });
});

describe('what parseHand accepts', () => {
  it('always replays', () => {
    for (const input of [handA(), handB()]) {
      const result = parseHand(input);
      if (!result.ok) throw new Error(result.reason);
      expect(validateHand(result.hand).ok).toBe(true);
    }
  });
});

describe('size of a stored hand', () => {
  const size = (input: unknown): number => {
    const result = parseHand(JSON.parse(JSON.stringify(input)));
    if (!result.ok) throw new Error(result.reason);
    return JSON.stringify(handToJson(result.hand, result.raw)).length;
  };

  // Measured 9 December 2026, compact JSON, no notes: Hand A 1,372 characters, Hand B 1,150,
  // a nine player hand with raises on every street 1,754. Indented for reading they are about twice that.
  it('is under 1.5 KB for the example hands and under 2 KB for a long nine player hand', () => {
    const multiway = makeHand({
      tableSize: 9,
      button: 7,
      stacks: 300,
      heroSeat: 3,
      heroCards: 'JhTh',
      script: '1:f 2:f 3:c 4:c 5:r4 6:c 7:c 8:c 9:r14 3:c 4:f 5:c 6:f 7:f 8:f / 9d 8c 3h / 9:x 3:b10 5:c 9:r30 3:c 5:f / 2s / 9:x 3:b60 9:c / 4c / 9:b100 3:f',
    });
    expect(size(builtHandA())).toBeLessThan(1500);
    expect(size(builtHandB())).toBeLessThan(1300);
    expect(size(multiway)).toBeLessThan(2000);
  });
});
