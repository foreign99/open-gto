import { STORAGE_PREFIX } from '../brand';
import type { JsonObject } from '../hands';

/** The database holding saved hands. The name uses the app's storage prefix. */
export const HANDS_DB_NAME = `${STORAGE_PREFIX}.hands`;
export const HANDS_DB_VERSION = 1;
const HANDS = 'hands';
const META = 'meta';

/** One saved hand as stored: the record's JSON, and the two fields the list is ordered by. */
export interface HandRow {
  id: string;
  playedOn: string;
  updatedAt: string;
  json: JsonObject;
}

export interface HandsDb {
  /** False when the browser would not open its database and hands are kept in memory only. */
  readonly persistent: boolean;
  all(): Promise<HandRow[]>;
  get(id: string): Promise<HandRow | null>;
  put(row: HandRow): Promise<void>;
  remove(id: string): Promise<void>;
  getMeta(key: string): Promise<unknown>;
  setMeta(key: string, value: unknown): Promise<void>;
}

/** The fallback: hands live as long as the page. */
export function createMemoryDb(): HandsDb {
  const rows = new Map<string, HandRow>();
  const meta = new Map<string, unknown>();
  return {
    persistent: false,
    all: async () => [...rows.values()].map((row) => structuredClone(row)),
    get: async (id) => (rows.has(id) ? structuredClone(rows.get(id) as HandRow) : null),
    put: async (row) => void rows.set(row.id, structuredClone(row)),
    remove: async (id) => void rows.delete(id),
    getMeta: async (key) => meta.get(key),
    setMeta: async (key, value) => void meta.set(key, value),
  };
}

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });

const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });

function wrap(db: IDBDatabase): HandsDb {
  return {
    persistent: true,
    all: async () => (await done(db.transaction(HANDS, 'readonly').objectStore(HANDS).getAll())) as HandRow[],
    get: async (id) => ((await done(db.transaction(HANDS, 'readonly').objectStore(HANDS).get(id))) as HandRow | undefined) ?? null,
    put: async (row) => {
      const tx = db.transaction(HANDS, 'readwrite');
      tx.objectStore(HANDS).put(row);
      await finished(tx);
    },
    remove: async (id) => {
      const tx = db.transaction(HANDS, 'readwrite');
      tx.objectStore(HANDS).delete(id);
      await finished(tx);
    },
    getMeta: async (key) => (await done(db.transaction(META, 'readonly').objectStore(META).get(key))) as unknown,
    setMeta: async (key, value) => {
      const tx = db.transaction(META, 'readwrite');
      tx.objectStore(META).put(value, key);
      await finished(tx);
    },
  };
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(HANDS_DB_NAME, HANDS_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const hands = db.createObjectStore(HANDS, { keyPath: 'id' });
      hands.createIndex('playedOn', 'playedOn');
      hands.createIndex('updatedAt', 'updatedAt');
      db.createObjectStore(META);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB would not open'));
    request.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'));
  });
}

/** Opens the hands database, or a memory one when the browser will not. Never throws. */
export async function openHandsDb(factory: IDBFactory | null = globalThis.indexedDB ?? null): Promise<HandsDb> {
  if (!factory) return createMemoryDb();
  try {
    return wrap(await open(factory));
  } catch {
    return createMemoryDb();
  }
}
