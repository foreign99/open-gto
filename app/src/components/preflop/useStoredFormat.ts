import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useState } from 'react';
import { learnFormat, loadLearnPrefs, saveFormatPref } from '../../lib/learn-prefs';

/** The table size the reader chose last, shared by the three preflop screens and kept across reloads. */
export function useStoredFormat(): readonly [TableFormat, (format: TableFormat) => void] {
  const [format, setFormat] = useState<TableFormat>(() => learnFormat(loadLearnPrefs()));
  const choose = useCallback((next: TableFormat) => {
    saveFormatPref(next);
    setFormat(next);
  }, []);
  return [format, choose] as const;
}
