import { HAND_LIMITS } from '@schema/hand.types';

/** A value that came from JSON. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

/** Thrown inside the parser for any problem with the input; `parseHand` turns it into a result. */
export class Rejected extends Error {}

export const reject = (reason: string): never => {
  throw new Rejected(reason);
};

/** Keys that are never copied from input: they could change an object's prototype or constructor. */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

interface Budget {
  nodes: number;
}

function cloneValue(value: unknown, depth: number, budget: Budget): JsonValue {
  if (depth > HAND_LIMITS.depth) return reject('The hand is nested too deeply');
  if (++budget.nodes > HAND_LIMITS.nodes) return reject('The hand has too many values');
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : reject('The hand has a number that is not finite');
  if (typeof value === 'string') {
    return value.length <= HAND_LIMITS.rawStringChars ? value : reject('The hand has a text that is far too long');
  }
  if (Array.isArray(value)) {
    if (value.length > HAND_LIMITS.arrayItems) return reject('The hand has a list that is far too long');
    // Array.from visits holes of a sparse list as undefined, which is then refused.
    return Array.from(value, (item) => cloneValue(item, depth + 1, budget));
  }
  if (!isPlainObject(value)) return reject('The hand has a value that is not JSON');
  const keys = Object.keys(value);
  if (keys.length > HAND_LIMITS.keys) return reject('The hand has an object with too many keys');
  const copy: JsonObject = {};
  for (const key of keys) {
    if (!FORBIDDEN_KEYS.has(key)) copy[key] = cloneValue(value[key], depth + 1, budget);
  }
  return copy;
}

/**
 * A safe deep copy of untrusted input: plain JSON values only, within the size limits, with
 * the keys `__proto__`, `constructor` and `prototype` left out at every level. Throws
 * `Rejected` when the input is too big, too deep or not JSON.
 */
export function cloneJson(value: unknown): JsonValue {
  return cloneValue(value, 0, { nodes: 0 });
}

/** Kinds of object in a hand record, for keeping unknown fields in the right place. */
type Kind = 'hand' | 'game' | 'ante' | 'straddle' | 'seat' | 'street' | 'action' | 'showdown' | 'shown' | 'winners' | 'note' | 'links';

/**
 * The keys this version knows for each kind of object, and the kind of each child object or
 * list item. A known key is always written from the parsed hand, never from the raw copy, so
 * an edit that removes an optional field (a seat's hero mark or name, an action's all-in mark)
 * is not undone when the hand is saved.
 */
const SHAPES: Readonly<Record<Kind, { keys: readonly string[]; children?: Readonly<Record<string, Kind>> }>> = {
  hand: {
    keys: ['format', 'schemaVersion', 'minReaderVersion', 'id', 'rev', 'createdAt', 'updatedAt', 'status', 'kind', 'playedOn', 'title', 'game', 'button', 'seats', 'streets', 'showdown', 'notes', 'actionNotes', 'tags', 'links'],
    children: { game: 'game', seats: 'seat', streets: 'street', showdown: 'showdown', actionNotes: 'note', links: 'links' },
  },
  game: {
    keys: ['variant', 'tableSize', 'unit', 'currency', 'smallBlind', 'bigBlind', 'ante', 'straddle', 'stakesLabel'],
    children: { ante: 'ante', straddle: 'straddle' },
  },
  ante: { keys: ['type', 'amount'] },
  straddle: { keys: ['amount'] },
  seat: { keys: ['seat', 'stack', 'hero', 'name', 'cards'] },
  street: { keys: ['street', 'cards', 'actions'], children: { actions: 'action' } },
  action: { keys: ['seat', 'act', 'to', 'allIn'] },
  showdown: { keys: ['shown', 'winners'], children: { shown: 'shown', winners: 'winners' } },
  shown: { keys: ['seat', 'cards', 'mucked'] },
  winners: { keys: ['pot', 'seats'] },
  note: { keys: ['street', 'index', 'text'] },
  links: { keys: ['lessons', 'spots'] },
};

function sameKey(parsed: JsonObject, raw: JsonObject, key: string): boolean {
  return parsed[key] !== undefined && parsed[key] === raw[key];
}

/** Finds the raw list item that belongs to a parsed list item of the given kind, or undefined. */
function matchingItem(parsed: JsonObject, index: number, rawList: JsonValue[], kind: Kind): JsonObject | undefined {
  const rawItems = rawList.filter(isPlainObject) as JsonObject[];
  if (kind === 'action') {
    const same = rawList[index];
    return isPlainObject(same) && sameKey(parsed, same as JsonObject, 'seat') && sameKey(parsed, same as JsonObject, 'act') ? (same as JsonObject) : undefined;
  }
  if (kind === 'seat' || kind === 'shown') return rawItems.find((item) => sameKey(parsed, item, 'seat'));
  if (kind === 'note') return rawItems.find((item) => sameKey(parsed, item, 'street') && sameKey(parsed, item, 'index'));
  if (kind === 'street') return rawItems.find((item) => sameKey(parsed, item, 'street'));
  if (kind === 'winners') return rawItems.find((item) => sameKey(parsed, item, 'pot'));
  return undefined;
}

function mergeList(parsed: JsonValue[], raw: JsonValue | undefined, kind: Kind | undefined): JsonValue[] {
  const rawList = Array.isArray(raw) ? raw : [];
  if (!kind) return parsed;
  return parsed.map((item, index) => (isPlainObject(item) ? mergeObject(item as JsonObject, matchingItem(item as JsonObject, index, rawList, kind), kind) : item));
}

/** The parsed object's own fields, then the raw object's fields this version does not know. */
function mergeObject(parsed: JsonObject, raw: JsonValue | undefined, kind: Kind): JsonObject {
  const shape = SHAPES[kind];
  const rawObject = isPlainObject(raw) ? (raw as JsonObject) : {};
  const merged: JsonObject = {};
  for (const [key, value] of Object.entries(parsed)) {
    const child = shape.children?.[key];
    if (Array.isArray(value)) merged[key] = mergeList(value, rawObject[key], child);
    else if (child && isPlainObject(value)) merged[key] = mergeObject(value as JsonObject, rawObject[key], child);
    else merged[key] = value;
  }
  for (const [key, value] of Object.entries(rawObject)) {
    if (!shape.keys.includes(key) && !(key in merged)) merged[key] = value;
  }
  return merged;
}

/**
 * The object to store or export for a parsed hand: the hand's own fields, plus every field the
 * original had that this version does not know (added by a newer app), so a hand that passes
 * through an older app does not lose them. Unknown fields are kept at the top level and inside
 * every object of the record. Known fields always come from `parsed`, so an edit that removes
 * one sticks. `parsed` is the hand as JSON.
 */
export function withUnknownFields(parsed: JsonObject, raw: JsonObject | null): JsonObject {
  return raw ? mergeObject(parsed, raw, 'hand') : parsed;
}
