/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACTION_KINDS,
  ANTE_TYPES,
  HAND_KINDS,
  HAND_LIMITS,
  HAND_STATUSES,
  HAND_UNITS,
  STREETS,
  type Hand,
} from '@schema/hand.types';
import { canonicalJson, contentHash, sha256Hex } from '../../src/lib/hands/hash';
import { MIGRATIONS, migrateHand, type Migration } from '../../src/lib/hands/migrate';
import { bbEquivalent, displayUnitOf, formatAmount, formatHundredths, fromHundredths, isRecordAmount, toHundredths } from '../../src/lib/hands/money';
import { handToJson, parseHand } from '../../src/lib/hands/parse';
import type { JsonObject } from '../../src/lib/hands/raw';
import { handA, handB } from './helpers';

const schema = JSON.parse(readFileSync(resolve(__dirname, '../../../schema/hand.schema.json'), 'utf8')) as Record<string, any>;

describe('money', () => {
  it('converts two decimals to whole hundredths and back without drift', () => {
    for (let hundredths = 0; hundredths <= 20_000; hundredths++) {
      expect(toHundredths(fromHundredths(hundredths))).toBe(hundredths);
      expect(isRecordAmount(fromHundredths(hundredths), 1e9)).toBe(true);
    }
    expect(toHundredths(1.1)).toBe(110);
    expect(toHundredths(0.1 + 0.2)).toBe(30);
    expect(toHundredths(1e9)).toBe(1e11);
    expect(toHundredths(999_999_999.99)).toBe(99_999_999_999);
  });

  it('sums exactly where decimal numbers would drift', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    const sum = [0.1, 0.2, 0.7, 1.1, 2.2].map(toHundredths).reduce((a, b) => a + b, 0);
    expect(sum).toBe(430);
    expect(formatHundredths(sum)).toBe('4.3');
  });

  it('formats amounts as plain text', () => {
    expect(formatHundredths(250)).toBe('2.5');
    expect(formatHundredths(1110)).toBe('11.1');
    expect(formatHundredths(-50)).toBe('-0.5');
    expect(formatHundredths(0)).toBe('0');
  });

  it('accepts only finite amounts in range with at most two decimals', () => {
    for (const ok of [0, 1, 2.5, 99.99, 1e9]) expect(isRecordAmount(ok, 1e9)).toBe(true);
    for (const bad of [-1, 1.001, 0.1 + 0.2, 1e9 + 0.01, NaN, Infinity, '1', null, undefined, {}]) expect(isRecordAmount(bad, 1e9)).toBe(false);
  });

  it('formats big blinds, chips, and dollars with BB equivalents', () => {
    expect(formatAmount(43000, 'usd', 'short')).toBe('$430');
    expect(formatAmount(43000, 'usd', 'unit')).toBe('$430');
    expect(formatAmount(20000, 'usd', 'short')).toBe('$200');
    expect(formatAmount(250, 'usd', 'short')).toBe('$2.50');
    expect(formatAmount(-250, 'usd', 'unit')).toBe('-$2.50');
    expect(formatAmount(125050, 'usd', 'short')).toBe('$1,250.50');
    expect(formatAmount(2000000, 'chips', 'short')).toBe('20,000');
    expect(formatAmount(2000000, 'chips', 'unit')).toBe('20,000 chips');
    expect(formatAmount(1110, 'bb', 'unit')).toBe('11.1 BB');
    expect(bbEquivalent(430, 2)).toBe('215 BB');
    expect(displayUnitOf({ unit: 'bb' })).toBe('bb');
    expect(displayUnitOf({ unit: 'chips' })).toBe('chips');
    expect(displayUnitOf({ unit: 'chips', currency: 'USD' })).toBe('usd');
    expect(displayUnitOf({ unit: 'chips', currency: 'EUR' })).toBe('chips');
  });
});

describe('sha256', () => {
  it('matches the published test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    expect(sha256Hex('a'.repeat(1000))).toBe('41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3');
  });

  it('hashes text outside ASCII as UTF-8', () => {
    expect(sha256Hex('é')).toBe('4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c');
    expect(sha256Hex('\u{1F600}')).toBe('f0443a342c5ef54783a111b51ba56c938e474c32324d90c3a60c9c8e3a37e2d9');
  });
});

describe('content hash', () => {
  const read = (input: JsonObject): Hand => {
    const result = parseHand(input);
    if (!result.ok) throw new Error(result.reason);
    return result.hand;
  };
  const a = (): JsonObject => JSON.parse(readFileSync(resolve(__dirname, '../fixtures/hands/v1-hand-a.json'), 'utf8')) as JsonObject;

  it('ignores the id, rev, createdAt and updatedAt', () => {
    const base = contentHash(read(a()));
    const other = contentHash(read({ ...a(), id: 'another-device-id', rev: 9, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' }));
    expect(other).toBe(base);
  });

  it('changes when anything the hand says changes', () => {
    const base = contentHash(read(a()));
    expect(contentHash(read({ ...a(), notes: 'x' }))).not.toBe(base);
    expect(contentHash(read({ ...a(), tags: [] }))).not.toBe(base);
    expect(contentHash(read({ ...a(), title: 'A title' }))).not.toBe(base);
    expect(contentHash(handB())).not.toBe(base);
  });

  it('does not depend on the order of keys, and ignores fields this version does not know', () => {
    const base = contentHash(read(a()));
    const shuffled = Object.fromEntries(Object.entries(a()).reverse());
    expect(contentHash(read(shuffled))).toBe(base);
    expect(contentHash(read({ ...a(), futureField: { x: 1 } }))).toBe(base);
  });

  // A hand built in the app can carry keys set to undefined, which JSON leaves out. The same
  // hand read back from storage must hash the same, or the import duplicate rules misfire.
  it('hashes a hand the same as its stored JSON form', () => {
    const hand = read(a());
    const [preflop, ...rest] = hand.streets;
    const built = { ...hand, streets: [{ ...preflop, cards: undefined, actions: preflop.actions.map((x) => ({ ...x, to: x.to, allIn: x.allIn })) }, ...rest] };
    expect(contentHash(built as unknown as Hand)).toBe(contentHash(hand));
  });

  it('is 64 hex characters', () => {
    expect(contentHash(handA())).toMatch(/^[0-9a-f]{64}$/);
  });

  it('writes keys in sorted order at every level', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: null }], c: 'x' } })).toBe('{"a":{"c":"x","d":[3,{"y":null,"z":1}]},"b":1}');
  });

  it('pins the exact hash of existing bb and chips fixture hands without currency', () => {
    const bbFixture = read(a());
    const rawB = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/hands/v1-hand-b.json'), 'utf8')) as JsonObject;
    const chipsFixture = read({ ...rawB, game: { ...(rawB.game as JsonObject), unit: 'chips' } });
    expect(contentHash(bbFixture)).toBe('2476d94618b1a4303dd34d26d9fadf60dc7c03a1bae049412b8d2e713786ff84');
    expect(contentHash(chipsFixture)).toBe('2931f64f20ec992a4d254fab93a8a800de64fc7059d51f094471b63245a82f20');
  });
});

describe('migration chain', () => {
  const v1: JsonObject = { format: 'gto-libre-hand', schemaVersion: 1, minReaderVersion: 1, notes: 'a' };

  it('has no steps yet, because version 1 is the first version', () => {
    expect(Object.keys(MIGRATIONS)).toEqual([]);
  });

  it('runs each step in order and sets the version after each', () => {
    const table: Record<number, Migration> = {
      1: (hand) => ({ ...hand, notes: `${String(hand.notes)}+v2`, added2: true }),
      2: (hand) => ({ ...hand, notes: `${String(hand.notes)}+v3`, minReaderVersion: 3 }),
    };
    const result = migrateHand(v1, 1, 3, table);
    expect(result).toMatchObject({ schemaVersion: 3, minReaderVersion: 3, notes: 'a+v2+v3', added2: true });
    expect(migrateHand(v1, 1, 2, table)).toMatchObject({ schemaVersion: 2, minReaderVersion: 1, notes: 'a+v2' });
  });

  it('does not change its input', () => {
    const before = JSON.stringify(v1);
    migrateHand(v1, 1, 2, { 1: (hand) => ({ ...hand, extra: 1 }) });
    expect(JSON.stringify(v1)).toBe(before);
  });

  it('caps minReaderVersion at the version it migrated to', () => {
    const result = migrateHand({ ...v1, minReaderVersion: 5 }, 1, 2, { 1: (hand) => hand });
    expect(result.minReaderVersion).toBe(2);
  });

  it('does nothing when the hand is already current, and rejects a missing step', () => {
    expect(migrateHand(v1, 1, 1)).toBe(v1);
    expect(() => migrateHand(v1, 1, 2, {})).toThrow('This hand is from a version this app cannot read');
  });

  it('keeps the version 1 fixtures readable for good and round-trips optional currency', () => {
    for (const name of ['v1-hand-a', 'v1-hand-b']) {
      const input = JSON.parse(readFileSync(resolve(__dirname, `../fixtures/hands/${name}.json`), 'utf8')) as JsonObject;
      const result = parseHand(input);
      expect(result.ok).toBe(true);
      expect(result.ok && result.migratedFrom).toBeNull();
      expect(result.ok && result.hand.game.currency).toBeUndefined();
    }
    const base = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/hands/v1-hand-a.json'), 'utf8')) as JsonObject;
    const usdInput: JsonObject = { ...base, game: { ...(base.game as JsonObject), unit: 'chips', currency: 'USD' } };
    const parsed = parseHand(usdInput);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.hand.game.unit).toBe('chips');
    expect(parsed.hand.game.currency).toBe('USD');
    const roundTripped = parseHand(handToJson(parsed.hand));
    expect(roundTripped.ok && roundTripped.hand.game.currency).toBe('USD');

    // Removing currency on an edit must not be undone by withUnknownFields (SHAPES.game includes currency).
    const stripped: Hand = { ...parsed.hand, game: { ...parsed.hand.game } };
    delete stripped.game.currency;
    const exported = handToJson(stripped, parsed.raw);
    expect((exported.game as JsonObject).currency).toBeUndefined();

    // Unknown three-letter uppercase currency codes still open and display as plain numbers (no $).
    const eurInput: JsonObject = { ...base, game: { ...(base.game as JsonObject), unit: 'chips', currency: 'EUR' } };
    const eurParsed = parseHand(eurInput);
    expect(eurParsed.ok).toBe(true);
    if (eurParsed.ok) {
      expect(eurParsed.hand.game.currency).toBe('EUR');
      expect(displayUnitOf(eurParsed.hand.game)).toBe('chips');
    }

    expect(parseHand({ ...base, game: { ...(base.game as JsonObject), unit: 'chips', currency: 'usd' } }).ok).toBe(false);
    expect(parseHand({ ...base, game: { ...(base.game as JsonObject), unit: 'chips', currency: 'EURO' } }).ok).toBe(false);
    const badCurrency: JsonObject = { ...base, game: { ...(base.game as JsonObject), unit: 'bb', currency: 'USD' } };
    expect(parseHand(badCurrency).ok).toBe(false);
  });
});

describe('the JSON schema file agrees with the types', () => {
  const defs = schema.$defs as Record<string, any>;

  it('lists the same names', () => {
    expect(schema.properties.status.enum).toEqual([...HAND_STATUSES]);
    expect(schema.properties.kind.enum).toEqual([...HAND_KINDS]);
    expect(defs.game.properties.unit.enum).toEqual([...HAND_UNITS]);
    expect(defs.game.properties.currency.pattern).toBe('^[A-Z]{3}$');
    expect(defs.game.if).toEqual({ required: ['currency'] });
    expect(defs.game.then).toEqual({ properties: { unit: { const: 'chips' } } });
    expect(defs.game.properties.ante.properties.type.enum).toEqual([...ANTE_TYPES]);
    expect(defs.street.properties.street.enum).toEqual([...STREETS]);
    expect(defs.actionNote.properties.street.enum).toEqual([...STREETS]);
    expect(defs.action.properties.act.enum).toEqual([...ACTION_KINDS]);
  });

  it('has the same limits', () => {
    expect(schema.properties.title.maxLength).toBe(HAND_LIMITS.title);
    expect(schema.properties.notes.maxLength).toBe(HAND_LIMITS.notes);
    expect(defs.actionNote.properties.text.maxLength).toBe(HAND_LIMITS.actionNote);
    expect(schema.properties.actionNotes.maxItems).toBe(HAND_LIMITS.actionNotes);
    expect(defs.seat.properties.name.maxLength).toBe(HAND_LIMITS.name);
    expect(defs.game.properties.stakesLabel.maxLength).toBe(HAND_LIMITS.stakesLabel);
    expect(schema.properties.tags.maxItems).toBe(HAND_LIMITS.tags);
    expect(schema.properties.tags.items.maxLength).toBe(HAND_LIMITS.tagLength);
    expect(schema.properties.links.properties.lessons.maxItems).toBe(HAND_LIMITS.links);
    expect(schema.properties.seats.maxItems).toBe(HAND_LIMITS.maxSeats);
    expect(defs.street.properties.actions.maxItems).toBe(HAND_LIMITS.actionsPerStreet);
    expect(defs.amount.maximum).toBe(HAND_LIMITS.maxAmount);
    expect(schema.properties.id.pattern).toBe('^[A-Za-z0-9_-]{1,64}$');
    expect(defs.card.pattern).toBe('^[AKQJT2-9][shdc]$');
  });

  it('requires the fields the parser requires', () => {
    expect(schema.required).toEqual([
      'format', 'schemaVersion', 'minReaderVersion', 'id', 'rev', 'createdAt', 'updatedAt', 'status', 'kind', 'playedOn', 'game', 'button', 'seats', 'streets',
    ]);
    const missing = (key: string): boolean => parseHand({ ...JSON.parse(readFileSync(resolve(__dirname, '../fixtures/hands/v1-hand-a.json'), 'utf8')), [key]: undefined }).ok;
    for (const key of schema.required as string[]) expect(missing(key)).toBe(false);
  });

  it('describes the plan example hand (the fixture) as an object with the required keys', () => {
    const fixtureHand = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/hands/v1-hand-a.json'), 'utf8')) as Record<string, unknown>;
    for (const key of schema.required as string[]) expect(fixtureHand).toHaveProperty(key);
    for (const key of Object.keys(fixtureHand)) expect(Object.keys(schema.properties)).toContain(key);
  });
});
