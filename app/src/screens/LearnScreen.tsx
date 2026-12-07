import type { Seat6Max } from '@schema/preflop.types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChartLegend } from '../components/learn/ChartLegend';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { HandDetailSheet } from '../components/HandDetailSheet';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { SeatSelector } from '../components/SeatSelector';
import { findOpenChart } from '../lib/charts';
import { explainSeat } from '../lib/explain';
import { loadLearnPrefs, saveLearnPrefs, type LearnPrefs } from '../lib/learn-prefs';
import {
  formatPercent,
  getSeatInfo,
  openingPercentage,
  seatPhrase,
  type OpeningSeat,
} from '../lib/preflop';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { routeHref } from '../shell/routes';
import { useOpeningDataset } from '../shell/useOpeningDataset';
import '../styles/learn.css';

function sizeSummary(seat: Seat6Max, openSizeBb: number, raiseLabel: string | undefined): string {
  if (seat === 'SB') return raiseLabel ?? 'Raise to a little more than the other seats';
  return `Raise size: ${openSizeBb} big blinds`;
}

/** The opening charts: pick a seat and a raise size, read the 13 by 13 grid, tap a hand for detail. */
export function LearnScreen() {
  const dataset = useOpeningDataset();
  const [prefs, setPrefs] = useState<LearnPrefs>(loadLearnPrefs);
  const [showExact, setShowExact] = useState(false);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const returnFocusTo = useRef<HTMLButtonElement | null>(null);

  useEffect(() => saveLearnPrefs(prefs), [prefs]);

  const closeSheet = useCallback(() => {
    setSelectedHand(null);
    returnFocusTo.current?.focus();
  }, []);

  const chart = dataset ? findOpenChart(dataset, prefs.seat, prefs.openSizeBb) : undefined;
  const openPct = chart ? openingPercentage(chart) : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight">Opening charts</h1>
      <p className="mt-2 max-w-2xl text-base text-[var(--ink-muted)]">
        Which hands to raise when everyone before you has folded, in a six-player cash game with
        100 big blind stacks. Pick a seat and a raise size, then tap any hand.
      </p>

      <PlaceholderBanner dataset={dataset} className="mt-5" />

      {dataset === null ? (
        <p role="status" className="mt-8 text-sm text-[var(--ink-muted)]">
          Loading charts
        </p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-x-10">
          <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-1">
            <SeatSelector
              seat={prefs.seat}
              onSelect={(seat) => setPrefs({ ...prefs, seat: seat as OpeningSeat })}
            />
            <RaiseSizeControl
              seat={prefs.seat}
              openSizeBb={prefs.openSizeBb}
              onChange={(openSizeBb) => setPrefs({ ...prefs, openSizeBb })}
            />
            <p className="-mt-2 text-sm text-[var(--ink-muted)]">
              {sizeSummary(prefs.seat, prefs.openSizeBb, chart?.raiseLabel)}
            </p>
          </div>

          <section aria-label="Chart" className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {chart ? (
              <>
                <p className="text-lg font-semibold" aria-live="polite">
                  From {seatPhrase(prefs.seat)} you raise about {formatPercent(openPct ?? 0)} of
                  hands.
                </p>
                <p className="text-sm text-[var(--ink-muted)]">
                  Pairs run down the diagonal, suited hands sit above it and offsuit hands below.
                  Find a hand by its two ranks: the row gives one card and the column the other.
                </p>
                <PreflopMatrix
                  hands={chart.hands}
                  showExact={showExact}
                  selectedHand={selectedHand}
                  onSelectHand={(hand, cell) => {
                    returnFocusTo.current = cell;
                    setSelectedHand(hand);
                  }}
                />
                <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2.5 text-sm font-medium">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={showExact}
                    onChange={(event) => setShowExact(event.target.checked)}
                    className="focus-ring h-5 w-5 accent-[var(--brand-primary)]"
                  />
                  Show exact percentages
                </label>
                <ChartLegend showExact={showExact} />
              </>
            ) : (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
                <p className="text-lg font-semibold">Not available yet</p>
                <p className="mt-1 text-sm text-[var(--ink-muted)]">
                  The chart for {seatPhrase(prefs.seat)} at {prefs.openSizeBb} big blinds is not
                  ready. Try another seat or raise size.
                </p>
              </div>
            )}
          </section>

          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <SeatNotes seat={prefs.seat} />
          </div>
        </div>
      )}

      <HandDetailSheet
        hand={selectedHand}
        frequencies={selectedHand && chart ? (chart.hands[selectedHand] ?? null) : null}
        seat={prefs.seat}
        openSizeBb={prefs.openSizeBb}
        raiseLabel={chart?.raiseLabel ?? ''}
        onClose={closeSheet}
      />
    </main>
  );
}

function SeatNotes({ seat }: { seat: Seat6Max }) {
  return (
    <section aria-label={`About ${getSeatInfo(seat).name}`}>
      <h2 className="text-sm font-semibold">Why this seat plays as it does</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">{explainSeat(seat)}</p>
      <a
        href={routeHref('/about')}
        className="focus-ring mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--brand-primary)] underline underline-offset-2 hover:text-[var(--brand-hover)]"
      >
        How was this computed?
      </a>
    </section>
  );
}
