import type { PreflopDataset, TableFormat } from '@schema/preflop.types';
import { useEffect, useState } from 'react';
import { loadOpeningDataset } from '../lib/charts';

/**
 * Loads the cash 100bb dataset for a table format (six-seat by default). Null until it has
 * loaded, and again while a new format loads.
 */
export function useOpeningDataset(format: TableFormat = '6max'): PreflopDataset | null {
  const [loaded, setLoaded] = useState<PreflopDataset | null>(null);
  useEffect(() => {
    let active = true;
    void loadOpeningDataset(format).then((dataset) => {
      if (active) setLoaded(dataset);
    });
    return () => {
      active = false;
    };
  }, [format]);
  return loaded?.format === format ? loaded : null;
}
