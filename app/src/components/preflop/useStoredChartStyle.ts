import { useCallback, useState } from 'react';
import { loadChartStyle, saveChartStyle, type ChartStyle } from '../../lib/chart-style';

/** Simplified or Mixed, chosen last, shared by the three Learn modes and kept across reloads. */
export function useStoredChartStyle(): readonly [ChartStyle, (style: ChartStyle) => void] {
  const [style, setStyle] = useState<ChartStyle>(loadChartStyle);
  const choose = useCallback((next: ChartStyle) => {
    saveChartStyle(next);
    setStyle(next);
  }, []);
  return [style, choose] as const;
}
