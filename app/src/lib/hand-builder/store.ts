import { HAND_LIMITS, type Hand } from '@schema/hand.types';
import { cleanText, handToJson, parseHand, type JsonObject } from '../hands';
import { openHandsDb, type HandRow, type HandsDb } from './db';

/** A hand read back from storage: the parsed record, and the raw copy that keeps unknown fields. */
export interface StoredHand {
  hand: Hand;
  raw: JsonObject;
  readOnly: boolean;
}

export interface HandList {
  /** Newest first: by the day played, then by the last save. */
  hands: StoredHand[];
  /** Rows that did not pass the parser. They stay in storage untouched. */
  unreadable: number;
  /** False when hands are kept in memory because the browser would not open its database. */
  persistent: boolean;
}

export type SaveResult = { ok: true; hand: Hand } | { ok: false; reason: string };

function readRow(row: HandRow): StoredHand | null {
  const parsed = parseHand(row.json);
  return parsed.ok ? { hand: parsed.hand, raw: parsed.raw, readOnly: parsed.readOnly } : null;
}

const byNewest = (a: StoredHand, b: StoredHand): number =>
  b.hand.playedOn.localeCompare(a.hand.playedOn) || b.hand.updatedAt.localeCompare(a.hand.updatedAt);

export function createHandStore(open: () => Promise<HandsDb> = () => openHandsDb()) {
  let pending: Promise<HandsDb> | null = null;
  const listeners = new Set<() => void>();
  const db = (): Promise<HandsDb> => (pending ??= open());
  const changed = () => listeners.forEach((listener) => listener());

  return {
    /** Calls `listener` after every save, rename and delete. Returns the way to stop. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async list(): Promise<HandList> {
      const handsDb = await db();
      const rows = await handsDb.all();
      const read = rows.map(readRow);
      return {
        hands: read.filter((stored): stored is StoredHand => stored !== null).sort(byNewest),
        unreadable: read.filter((stored) => stored === null).length,
        persistent: handsDb.persistent,
      };
    },

    async load(id: string): Promise<StoredHand | null> {
      const row = await (await db()).get(id);
      return row ? readRow(row) : null;
    },

    /** Writes the hand through `handToJson`, after checking that it reads back. */
    async save(hand: Hand, raw: JsonObject | null = null): Promise<SaveResult> {
      const json = handToJson(hand, raw);
      const check = parseHand(json);
      if (!check.ok) return { ok: false, reason: check.reason };
      const handsDb = await db();
      await handsDb.put({ id: check.hand.id, playedOn: check.hand.playedOn, updatedAt: check.hand.updatedAt, json });
      void askToPersist(handsDb);
      changed();
      return { ok: true, hand: check.hand };
    },

    /** Changes the title. An empty title goes back to the one made from the cards. */
    async rename(id: string, title: string, now: string = new Date().toISOString()): Promise<SaveResult> {
      const stored = await this.load(id);
      if (!stored) return { ok: false, reason: 'That hand is no longer saved' };
      if (stored.readOnly) return { ok: false, reason: 'This hand was saved by a newer version and cannot be changed here' };
      const next: Hand = { ...stored.hand, title: cleanText(title, HAND_LIMITS.title), rev: stored.hand.rev + 1, updatedAt: now };
      return this.save(next, stored.raw);
    },

    async remove(id: string): Promise<void> {
      await (await db()).remove(id);
      changed();
    },
  };
}

/** Asks the browser once to keep the hands. Browsers decide by their own rules. */
async function askToPersist(handsDb: HandsDb): Promise<void> {
  try {
    if (!handsDb.persistent || (await handsDb.getMeta('persistAsked'))) return;
    await handsDb.setMeta('persistAsked', true);
    await navigator.storage?.persist?.();
  } catch {
    // Not available or refused: the hands are still saved.
  }
}

export type HandStore = ReturnType<typeof createHandStore>;

let shared: HandStore | null = null;

/** The one store the screens use. */
export function handStore(): HandStore {
  return (shared ??= createHandStore());
}

/** A new id: letters and digits, never a path or markup. */
export function newHandId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return `h${Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('')}`.slice(0, 20);
}
