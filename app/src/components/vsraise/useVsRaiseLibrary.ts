import { useCallback, useEffect, useState } from 'react';
import { loadVsRaiseLibrary, type VsRaiseLibrary } from '../../lib/vs-raise';

export type VsRaiseLibraryState =
  | { status: 'loading' }
  | { status: 'ready'; library: VsRaiseLibrary }
  | { status: 'error'; retry: () => void };

let cached: Promise<VsRaiseLibrary> | null = null;

/** The one load of the facing-a-raise charts. A failed load is forgotten so a retry can start over. */
export function loadVsRaiseLibraryOnce(): Promise<VsRaiseLibrary> {
  cached ??= loadVsRaiseLibrary().catch((error: unknown) => {
    cached = null;
    throw error;
  });
  return cached;
}

/**
 * Loads the facing-a-raise charts when a screen that needs them opens: the 2.4 MB data file is a
 * separate chunk that nothing else asks for.
 */
export function useVsRaiseLibrary(): VsRaiseLibraryState {
  const [state, setState] = useState<VsRaiseLibraryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  useEffect(() => {
    let active = true;
    loadVsRaiseLibraryOnce().then(
      (library) => active && setState({ status: 'ready', library }),
      () => active && setState({ status: 'error', retry }),
    );
    return () => {
      active = false;
    };
  }, [attempt, retry]);
  return state;
}
