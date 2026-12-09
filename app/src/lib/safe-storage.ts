/**
 * Browser storage that never throws. A browser can block storage, fill it, or hand back
 * something that is not text; the page must carry on in every case.
 */
export type StoreKind = 'local' | 'session';

function openStore(kind: StoreKind): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    // Reading the property itself throws when storage is blocked.
    return null;
  }
}

/** The stored text, or null when there is none, storage is blocked, or the value is not text. */
export function readItem(kind: StoreKind, key: string): string | null {
  try {
    const value = openStore(kind)?.getItem(key);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** Whether the text was saved. False when storage is blocked or full. */
export function writeItem(kind: StoreKind, key: string, value: string): boolean {
  try {
    const store = openStore(kind);
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeItem(kind: StoreKind, key: string): void {
  try {
    openStore(kind)?.removeItem(key);
  } catch {
    // Nothing to remove if storage is blocked.
  }
}
