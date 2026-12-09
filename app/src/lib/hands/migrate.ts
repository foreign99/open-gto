import { HAND_SCHEMA_VERSION } from '@schema/hand.types';
import { reject, type JsonObject } from './raw';

/** Turns a hand written by schema version N into one written by version N + 1. Pure. */
export type Migration = (hand: JsonObject) => JsonObject;

/**
 * The migration chain, keyed by the version each step starts from: `MIGRATIONS[1]` is
 * `migrateV1toV2`. Version 1 is the first version, so the chain is empty. When version 2
 * arrives, add `migrateV1toV2` here and keep a version 1 fixture in the tests for good.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

/**
 * Runs the chain from `from` up to `to`. After each step the version is set to the step's
 * target and `minReaderVersion` is capped at it. Rejects when a step is missing.
 */
export function migrateHand(
  hand: JsonObject,
  from: number,
  to: number = HAND_SCHEMA_VERSION,
  table: Readonly<Record<number, Migration>> = MIGRATIONS,
): JsonObject {
  let current = hand;
  for (let version = from; version < to; version++) {
    const step = table[version];
    if (!step) return reject('This hand is from a version this app cannot read');
    const next: JsonObject = { ...step(current), schemaVersion: version + 1 };
    const minReader = typeof next.minReaderVersion === 'number' ? next.minReaderVersion : 1;
    next.minReaderVersion = Math.min(minReader, version + 1);
    current = next;
  }
  return current;
}
