import { canDrillOn } from '../lib/charts';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { useOpeningDataset } from '../shell/useOpeningDataset';

/** Stub. Task B13 builds the drill. It already refuses placeholder data in production builds. */
export function PractiseScreen() {
  const dataset = useOpeningDataset();
  const canDrill = dataset !== null && canDrillOn(dataset);
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">Practise</h1>
      <p className="mt-2 text-base text-[var(--ink-muted)]">
        Raise or fold from each seat, and see how often the solver agrees with you.
      </p>
      <PlaceholderBanner dataset={dataset} className="mt-5" />
      {dataset !== null && !canDrill && (
        <p className="mt-4 text-sm text-[var(--ink-muted)]">The drill is not available yet.</p>
      )}
    </main>
  );
}
