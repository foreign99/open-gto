import type { PreflopDataset } from '@schema/preflop.types';
import { useEffect, useState } from 'react';
import { loadOpeningDataset } from '../lib/charts';

/** Loads the release dataset (cash, 6-max, 100bb). Null until it has loaded. */
export function useOpeningDataset(): PreflopDataset | null {
  const [dataset, setDataset] = useState<PreflopDataset | null>(null);
  useEffect(() => {
    let active = true;
    void loadOpeningDataset().then((loaded) => {
      if (active) setDataset(loaded);
    });
    return () => {
      active = false;
    };
  }, []);
  return dataset;
}
