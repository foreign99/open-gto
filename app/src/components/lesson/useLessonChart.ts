import type { PreflopDataset, TableFormat } from '@schema/preflop.types';
import { useEffect, useState } from 'react';
import { canDrillOn, loadOpeningDataset } from '../../lib/charts';
import { reportShownFormat } from '../../shell/shown-format';

/**
 * The opening chart set a lesson widget reads. A placeholder set is refused in a production
 * build, as the drill refuses it: its numbers are invented, and a lesson must never teach from
 * them. In development it is used, and the top bar says so.
 */
export type LessonChart =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'ready'; dataset: PreflopDataset }
  | { status: 'unavailable' };

/** Loads the chart set for a table size, but only while `enabled`. */
export function useLessonChart(format: TableFormat, enabled: boolean): LessonChart {
  const [loaded, setLoaded] = useState<PreflopDataset | null>(null);
  // The top bar warns about placeholder charts only while one is on screen.
  useEffect(() => (enabled ? reportShownFormat(format) : undefined), [format, enabled]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void loadOpeningDataset(format).then((dataset) => {
      if (active) setLoaded(dataset);
    });
    return () => {
      active = false;
    };
  }, [format, enabled]);
  if (!enabled) return { status: 'off' };
  if (loaded?.format !== format) return { status: 'loading' };
  return canDrillOn(loaded) ? { status: 'ready', dataset: loaded } : { status: 'unavailable' };
}
