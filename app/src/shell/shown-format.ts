import type { TableFormat } from '@schema/preflop.types';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Which table size the page on screen is showing charts for, so the top bar can say "placeholder
 * charts" only while placeholder charts are in view. A screen reports its format while it is
 * mounted; with no report (About, Explore) the bar shows nothing. Reports are counted, so two
 * components on one screen can report the same size and the first to go does not clear the other.
 * With two different sizes at once, the latest report wins.
 */
const reports: TableFormat[] = [];
let shown: TableFormat | null = null;
const listeners = new Set<() => void>();

function refresh(): void {
  const next = reports.length > 0 ? reports[reports.length - 1] : null;
  if (shown === next) return;
  shown = next;
  listeners.forEach((listener) => listener());
}

/** Reports a table size as shown. Returns the function that withdraws this one report. */
export function reportShownFormat(format: TableFormat): () => void {
  reports.push(format);
  refresh();
  let withdrawn = false;
  return () => {
    if (withdrawn) return;
    withdrawn = true;
    reports.splice(reports.lastIndexOf(format), 1);
    refresh();
  };
}

/** The table size currently reported, or null. */
export function currentShownFormat(): TableFormat | null {
  return shown;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Call from a screen that draws charts of `format`. Clears itself when the screen goes. */
export function useReportShownFormat(format: TableFormat): void {
  useEffect(() => reportShownFormat(format), [format]);
}

export function useShownFormat(): TableFormat | null {
  return useSyncExternalStore(subscribe, () => shown, () => null);
}
