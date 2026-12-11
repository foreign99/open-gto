import { useSyncExternalStore } from 'react';
import type { ChartView } from './ev-view';

const KEY = 'gto-libre-chart-view';
const listeners = new Set<() => void>();
let current: ChartView = read();

function read(): ChartView {
  try {
    return window.sessionStorage.getItem(KEY) === 'ev' ? 'ev' : 'strategy';
  } catch {
    return 'strategy';
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The chosen view, Strategy or EV. Kept for the browser session and shared by every Learn mode. */
export function useChartView(): [ChartView, (view: ChartView) => void] {
  const view = useSyncExternalStore(subscribe, () => current, () => 'strategy' as ChartView);
  const set = (next: ChartView) => {
    current = next;
    try {
      window.sessionStorage.setItem(KEY, next);
    } catch {
      /* storage can be blocked; the choice then lasts until the page is reloaded */
    }
    listeners.forEach((listener) => listener());
  };
  return [view, set];
}
