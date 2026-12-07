import { SolverSpikeScreen } from '../components/SolverSpikeScreen';

/**
 * Stub. Task B16 writes the real page. The engine benchmark is reachable only from here,
 * behind a disclosure. (SolverSpikeScreen renders its own <main>, which B16 should change.)
 */
export function AboutScreen() {
  return (
    <main className="w-full px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight">About the solver</h1>
      <p className="mt-2 max-w-prose text-sm text-[var(--ink-muted)]">
        How the answers in Open GTO are computed, and where they are weak.
      </p>
      <details className="mt-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <summary className="focus-ring cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold">
          For the curious: engine benchmark
        </summary>
        <div className="border-t border-[var(--border-hairline)]">
          <SolverSpikeScreen />
        </div>
      </details>
    </main>
  );
}
