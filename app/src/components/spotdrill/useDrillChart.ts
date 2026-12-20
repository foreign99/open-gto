import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useState } from 'react';
import { canDrillOn, loadOpeningDataset } from '../../lib/charts';
import type { WalkChartRef } from '../../lib/hand-play';
import { getVsRaiseChart, vsRaiseReviewNote } from '../../lib/vs-raise';
import { loadVsRaiseLibraryOnce } from '../vsraise/useVsRaiseLibrary';

export type DrillChartState =
  | { status: 'loading' }
  | { status: 'ready'; ref: WalkChartRef; reviewNote?: string }
  | { status: 'missing' }
  | { status: 'error'; retry: () => void };

/** The facing-a-raise charts have "-vs-" in their id; every opening chart names its table size. */
export function isVsRaiseChartId(chartId: string): boolean {
  return chartId.includes('-vs-');
}

/** The table size an opening chart id names. The six-player ids carry "6max", the nine-player ones "9max". */
export function formatOfChartId(chartId: string): TableFormat {
  return chartId.includes('-9max-') ? '9max' : '6max';
}

interface FoundChart {
  ref: WalkChartRef;
  reviewNote?: string;
}

async function findChart(chartId: string): Promise<FoundChart | null> {
  if (isVsRaiseChartId(chartId)) {
    const library = await loadVsRaiseLibraryOnce();
    const chart = getVsRaiseChart(library, chartId);
    return chart ? { ref: { kind: 'vs-raise', chart }, reviewNote: vsRaiseReviewNote(library, chartId) } : null;
  }
  const dataset = await loadOpeningDataset(formatOfChartId(chartId));
  // Placeholder data is never drilled in a production build.
  if (!canDrillOn(dataset)) return null;
  const chart = dataset.charts.find((candidate) => candidate.id === chartId && candidate.situation === 'open');
  return chart ? { ref: { kind: 'open', chart } } : null;
}

/**
 * Loads the one chart a drill is for, from the data that holds it: the facing-a-raise file only
 * for a facing-a-raise chart, the right opening file for an opening chart.
 */
export function useDrillChart(chartId: string): DrillChartState {
  const [state, setState] = useState<DrillChartState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  useEffect(() => {
    let active = true;
    findChart(chartId).then(
      (found) => active && setState(found ? { status: 'ready', ...found } : { status: 'missing' }),
      () => active && setState({ status: 'error', retry }),
    );
    return () => {
      active = false;
    };
  }, [chartId, attempt, retry]);
  return state;
}
