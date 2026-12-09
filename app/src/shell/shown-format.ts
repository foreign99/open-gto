import type { TableFormat } from '@schema/preflop.types';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Which table size the page on screen is showing charts for, so the top bar can say "placeholder
 * charts" only while placeholder charts are in view. A screen reports its format while it is
 * mounted; with no report (About, Explore) the bar shows nothing.
 */
let shown: TableFormat | null = null;
const listeners = new Set<() => void>();

function setShown(next: TableFormat | null): void {
  if (shown === next) return;
  shown = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Call from a screen that draws charts of `format`. Clears itself when the screen goes. */
export function useReportShownFormat(format: TableFormat): void {
  useEffect(() => {
    setShown(format);
    return () => setShown(null);
  }, [format]);
}

export function useShownFormat(): TableFormat | null {
  return useSyncExternalStore(subscribe, () => shown, () => null);
}
