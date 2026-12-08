import { useState } from 'react';
import { findOpenChart, classifyOpen, raiseFrequency } from '../../lib/charts';
import { OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import { PlaceholderBanner } from '../../shell/PlaceholderBanner';
import { useOpeningDataset } from '../../shell/useOpeningDataset';
import { HandGrid } from './HandGrid';
import { describeHandReadout } from './handReadout';
import type { OpenState } from '../../lib/charts';

const LEGEND: OpenState[] = ['always', 'sometimes', 'never'];

function Legend() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--ink-muted)]">
      {LEGEND.map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-[3px] border border-[var(--border-strong)]"
            style={openStateStyle(state).style}
          />
          {OPEN_STATE_LABEL[state]}
        </li>
      ))}
    </ul>
  );
}

/** The live BTN 2.5bb chart on the landing page, with a one-line readout for the chosen hand. */
export function OpeningPreview() {
  const dataset = useOpeningDataset();
  const [selected, setSelected] = useState('AKs');
  const chart = dataset ? findOpenChart(dataset, 'BTN', 2.5) : undefined;
  const freq = chart?.hands[selected];
  const pct = freq ? raiseFrequency(freq) : 0;

  return (
    <section
      aria-labelledby="landing-chart-title"
      className="-mx-4 border-y border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border sm:p-5"
    >
      <h2 id="landing-chart-title" className="text-base font-semibold">
        Button, everyone folded to you
      </h2>
      <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
        What to do with each starting hand when you raise to 2.5 big blinds.
      </p>
      <div className="mt-3 rounded-lg border border-[var(--matrix-tray-border)] bg-[var(--matrix-tray)] p-1 -mx-3 sm:mx-0 sm:p-1.5">
        {chart ? (
          <HandGrid
            chart={chart}
            selected={selected}
            onSelect={setSelected}
            label="Opening chart for the button"
          />
        ) : (
          <div className="landing-grid-skeleton animate-pulse motion-reduce:animate-none" />
        )}
      </div>
      <p
        aria-live="polite"
        className="font-mono-num mt-3 min-h-6 text-sm font-semibold text-[var(--ink-primary)]"
      >
        {chart ? describeHandReadout(selected, pct, classifyOpen(pct)) : 'Loading the chart'}
      </p>
      <Legend />
      <PlaceholderBanner dataset={dataset} className="mt-3" />
    </section>
  );
}
