import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PreflopDataset, TableFormat } from '@schema/preflop.types';
import { hasRaiseCharts, type WalkSource } from '../../lib/preflop-walk';
import { loadVsRaiseWalkData, type VsRaiseWalkData } from '../../lib/vs-raise';
import { useOpeningDataset } from '../../shell/useOpeningDataset';

export type WalkSourceState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; source: WalkSource; dataset: PreflopDataset };

let cached: Promise<VsRaiseWalkData> | null = null;
const NONE_HELD: ReadonlyMap<string, string | null> = new Map();

/** One load of the facing-a-raise data. A failed load is forgotten so a retry starts over. */
function loadOnce(): Promise<VsRaiseWalkData> {
  cached ??= loadVsRaiseWalkData().catch((error: unknown) => {
    cached = null;
    throw error;
  });
  return cached;
}

type RaiseData = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; data: VsRaiseWalkData };

/**
 * The charts the preflop library walks: the opening charts of the table, and the facing-a-raise
 * data only where it applies (six players, 2.5bb), so other tables never download it.
 */
export function useWalkSource(format: TableFormat, openSizeBb: number): WalkSourceState {
  const opening = useOpeningDataset(format);
  const needsRaise = hasRaiseCharts(format, openSizeBb);
  const [raise, setRaise] = useState<RaiseData>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setRaise({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!needsRaise) return;
    let active = true;
    loadOnce().then(
      (data) => active && setRaise({ status: 'ready', data }),
      () => active && setRaise({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [needsRaise, attempt]);

  const data = needsRaise && raise.status === 'ready' ? raise.data : null;
  const source = useMemo<WalkSource | null>(
    () =>
      opening
        ? { format, openSizeBb, opening, vsRaise: data?.library ?? null, held: data?.held ?? NONE_HELD }
        : null,
    [format, openSizeBb, opening, data],
  );
  if (needsRaise && raise.status === 'error') return { status: 'error', retry };
  if (!opening || !source || (needsRaise && raise.status !== 'ready')) return { status: 'loading' };
  return { status: 'ready', source, dataset: opening };
}
