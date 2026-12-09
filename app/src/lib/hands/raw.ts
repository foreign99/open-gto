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

function sameKey(parsed: JsonObject, raw: JsonObject, key: string): boolean {
  return parsed[key] !== undefined && parsed[key] === raw[key];
}

/** Finds the raw list item that belongs to a parsed list item, or undefined. */
function matchingItem(parsedItem: JsonValue, index: number, rawList: JsonValue[]): JsonValue | undefined {
  if (!isPlainObject(parsedItem)) return undefined;
  const parsed = parsedItem as JsonObject;
  const rawItems = rawList.filter(isPlainObject) as JsonObject[];
  if (typeof parsed.act === 'string') {
    const same = rawList[index];
    return isPlainObject(same) && sameKey(parsed, same as JsonObject, 'seat') && sameKey(parsed, same as JsonObject, 'act') ? same : undefined;
  }
  if (typeof parsed.seat === 'number') return rawItems.find((item) => sameKey(parsed, item, 'seat'));
  if (typeof parsed.index === 'number') {
    return rawItems.find((item) => sameKey(parsed, item, 'street') && sameKey(parsed, item, 'index'));
  }
  if (typeof parsed.street === 'string') return rawItems.find((item) => sameKey(parsed, item, 'street'));
  return undefined;
}

function mergeValue(parsed: JsonValue, raw: JsonValue | undefined): JsonValue {
  if (Array.isArray(parsed)) {
    const rawList = Array.isArray(raw) ? raw : [];
    return parsed.map((item, index) => mergeValue(item, matchingItem(item, index, rawList)));
  }
  if (!isPlainObject(parsed) || !isPlainObject(raw)) return parsed;
  const merged: JsonObject = { ...(raw as JsonObject) };
  for (const [key, value] of Object.entries(parsed)) merged[key] = mergeValue(value, (raw as JsonObject)[key]);
  return merged;
}

/**
 * The object to store or export for a parsed hand: the hand's own fields, plus every field the
 * original had that this version does not know (added by a newer app), so a hand that passes
 * through an older app does not lose them. Unknown fields are kept at the top level and inside
 * `game`, `seats`, `streets`, `showdown`, actions and notes. `parsed` is the hand as JSON.
 */
export function withUnknownFields(parsed: JsonObject, raw: JsonObject | null): JsonObject {
  return raw ? (mergeValue(parsed, raw) as JsonObject) : parsed;
}
