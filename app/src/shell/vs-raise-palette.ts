import { Grid3x3 } from 'lucide-react';
import { loadVsRaiseLibraryOnce } from '../components/vsraise/useVsRaiseLibrary';
import { vsRaiseTitle } from '../lib/vs-raise-labels';
import type { PaletteAction } from './CommandPalette';
import { vsRaiseParam, type RoutePath } from './routes';

/**
 * One search entry for each ready chart after a raise. Loaded only when someone searches, in a
 * chunk of its own, and built from the library, so a chart switched on later appears here with
 * no code change.
 */
export async function vsRaiseChartActions(go: (path: RoutePath, param?: string) => void): Promise<PaletteAction[]> {
  const library = await loadVsRaiseLibraryOnce();
  return library.charts.map(
    (chart): PaletteAction => ({
      group: 'Charts after a raise',
      label: vsRaiseTitle(chart),
      hint: `${chart.heroSeat} vs ${chart.villainSeat}`,
      Icon: Grid3x3,
      run: () => go('/learn', vsRaiseParam(chart.id)),
    }),
  );
}
