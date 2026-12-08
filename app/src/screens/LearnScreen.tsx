import {
  DEFAULT_OPEN_SIZE_BB,
  type PreflopChart,
  type Seat,
  type TableFormat,
} from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHART_STATE_HELP, ChartLegend } from '../components/learn/ChartLegend';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { HandDetailPanel, HandDetailSheet, type HandSpot } from '../components/HandDetailSheet';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { SeatSelector } from '../components/SeatSelector';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import { findOpenChart, listOpenSizes } from '../lib/charts';
import { explainSeat } from '../lib/explain';
import {
  DEFAULT_LEARN_PREFS,
  learnFormat,
  loadLearnPrefs,
  saveLearnPrefs,
  type LearnPrefs,
} from '../lib/learn-prefs';
import {
  formatPercent,
  getSeatInfo,
  openingPercentage,
  openingSeats,
  seatOpeningShares,
  seatPhrase,
  type AnyOpeningSeat,
} from '../lib/preflop';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { routeHref } from '../shell/routes';
import { useMediaQuery } from '../shell/useMediaQuery';
import { useOpeningDataset } from '../shell/useOpeningDataset';
import '../styles/learn.css';

/** The hand chosen in the chart, and whether its detail was opened as a dialog or in the panel. */
interface HandSelection {
  hand: string;
  shownIn: 'dialog' | 'panel';
}

/** From this width the hand detail sits beside the chart instead of opening as a dialog. */
const PANEL_QUERY = '(min-width: 1536px)';

function sizeSummary(seat: AnyOpeningSeat, openSizeBb: number, raiseLabel: string | undefined): string {
  if (seat === 'SB') return raiseLabel ?? 'Raise to a little more than the other seats';
  return `Raise size: ${openSizeBb} big blinds`;
}

/** The prefs after a change of table size. A seat the new table lacks falls back to the default. */
function withFormat(prefs: LearnPrefs, format: TableFormat): LearnPrefs {
  const seat = openingSeats(format).includes(prefs.seat) ? prefs.seat : DEFAULT_LEARN_PREFS.seat;
  const { openSizeBb } = prefs;
  return format === '9max' ? { seat, openSizeBb, format } : { seat, openSizeBb };
}

/** The wanted raise size if this seat has a chart for it, otherwise the nearest thing on offer. */
function sizeToShow(sizes: readonly number[], wanted: number): number {
  if (sizes.length === 0 || sizes.includes(wanted)) return wanted;
  return sizes.includes(DEFAULT_OPEN_SIZE_BB) ? DEFAULT_OPEN_SIZE_BB : sizes[0];
}

/** The opening charts: pick a table, a seat and a raise size, read the grid, tap a hand for detail. */
export function LearnScreen() {
  const [prefs, setPrefs] = useState<LearnPrefs>(loadLearnPrefs);
  const format = learnFormat(prefs);
  const dataset = useOpeningDataset(format);
  const [showExact, setShowExact] = useState(false);
  const [selection, setSelection] = useState<HandSelection | null>(null);
  const returnFocusTo = useRef<HTMLButtonElement | null>(null);
  const hasPanel = useMediaQuery(PANEL_QUERY);

  useEffect(() => saveLearnPrefs(prefs), [prefs]);

  const closeSheet = useCallback(() => {
    setSelection(null);
    returnFocusTo.current?.focus();
  }, []);

  const { seat } = prefs;
  const sizes = useMemo(() => (dataset ? listOpenSizes(dataset, seat) : []), [dataset, seat]);
  const openSizeBb = sizeToShow(sizes, prefs.openSizeBb);
  const shares = useMemo(
    () => (dataset ? seatOpeningShares(dataset, openSizeBb) : new Map<Seat, string>()),
    [dataset, openSizeBb],
  );
  const chart = dataset ? findOpenChart(dataset, seat, openSizeBb) : undefined;
  const spot: HandSpot = { format, seat, openSizeBb, raiseLabel: chart?.raiseLabel ?? '' };
  // A hand picked in the panel must not pop the dialog open when the window gets narrower.
  const isShown = selection !== null && (hasPanel || selection.shownIn === 'dialog');
  const selectedHand = isShown ? selection.hand : null;
  const frequencies = selectedHand && chart ? (chart.hands[selectedHand] ?? null) : null;

  return (
    <main className="page py-6 sm:py-8">
      <div className="learn-layout">
        <header className="learn-intro">
          <h1 className="text-2xl font-bold tracking-tight">Opening charts</h1>
          <p className="mt-2 max-w-2xl text-base text-[var(--ink-muted)]">
            Which hands to raise when everyone before you has folded, in a {tableSizeWord(format)}{' '}
            cash game with 100 big blind stacks. Pick a seat and a raise size, then tap any hand.
          </p>
          <PlaceholderBanner dataset={dataset} className="mt-5 max-w-3xl" />
        </header>

        <div className="learn-side">
          <TableSizeSwitch
            name="learn-table-size"
            format={format}
            onChange={(next) => setPrefs(withFormat(prefs, next))}
          />
          <SeatSelector
            format={format}
            seat={seat}
            onSelect={(next) => setPrefs({ ...prefs, seat: next })}
            detail={(option) => shares.get(option)}
          />
          {sizes.length > 0 && (
            <div>
              <RaiseSizeControl
                seat={seat}
                sizes={sizes}
                openSizeBb={openSizeBb}
                onChange={(next) => setPrefs({ ...prefs, openSizeBb: next })}
              />
              <p className="mt-2 text-sm text-[var(--ink-muted)]">
                {sizeSummary(seat, openSizeBb, chart?.raiseLabel)}
              </p>
            </div>
          )}
        </div>

        <section aria-label="Chart" className="learn-chart">
          <ChartSection
            isLoading={dataset === null}
            chart={chart}
            seat={seat}
            openSizeBb={openSizeBb}
            showExact={showExact}
            onShowExact={setShowExact}
            selectedHand={selectedHand}
            opensDialog={!hasPanel}
            onSelectHand={(hand, cell) => {
              returnFocusTo.current = cell;
              setSelection({ hand, shownIn: hasPanel ? 'panel' : 'dialog' });
            }}
          />
        </section>

        {hasPanel && (
          <div className="learn-detail">
            <HandDetailPanel hand={selectedHand} frequencies={frequencies} spot={spot} />
          </div>
        )}

        <div className="learn-notes">
          <SeatNotes seat={seat} format={format} />
        </div>
      </div>

      <HandDetailSheet
        hand={hasPanel ? null : selectedHand}
        frequencies={hasPanel ? null : frequencies}
        spot={spot}
        onClose={closeSheet}
      />
    </main>
  );
}

interface ChartSectionProps {
  isLoading: boolean;
  chart: PreflopChart | undefined;
  seat: AnyOpeningSeat;
  openSizeBb: number;
  showExact: boolean;
  onShowExact: (showExact: boolean) => void;
  selectedHand: string | null;
  opensDialog: boolean;
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
}

function ChartSection({
  isLoading,
  chart,
  seat,
  openSizeBb,
  showExact,
  onShowExact,
  selectedHand,
  opensDialog,
  onSelectHand,
}: ChartSectionProps) {
  if (isLoading) {
    return (
      <p role="status" className="text-sm text-[var(--ink-muted)]">
        Loading charts
      </p>
    );
  }
  if (!chart) {
    return (
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <p className="text-lg font-semibold">Not available yet</p>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          The chart for {seatPhrase(seat)} at {openSizeBb} big blinds is not ready. Try another seat
          or raise size.
        </p>
      </div>
    );
  }
  return (
    <>
      <div className="learn-chart-head">
        <h2 className="text-lg font-semibold" aria-live="polite">
          From {seatPhrase(seat)} you raise about {formatPercent(openingPercentage(chart))} of hands.
        </h2>
        <ChartLegend showExact={showExact} />
      </div>
      <PreflopMatrix
        hands={chart.hands}
        showExact={showExact}
        selectedHand={selectedHand}
        opensDialog={opensDialog}
        onSelectHand={onSelectHand}
      />
      <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2.5 text-sm font-medium">
        <input
          type="checkbox"
          role="switch"
          checked={showExact}
          onChange={(event) => onShowExact(event.target.checked)}
          className="focus-ring h-5 w-5 accent-[var(--brand-primary)]"
        />
        Show exact percentages
      </label>
      <p className="max-w-2xl text-sm text-[var(--ink-muted)]">
        Pairs run down the diagonal, suited hands sit above it and offsuit hands below. Find a hand
        by its two ranks: the row gives one card and the column the other. {CHART_STATE_HELP}
      </p>
    </>
  );
}

function SeatNotes({ seat, format }: { seat: AnyOpeningSeat; format: TableFormat }) {
  return (
    <section aria-label={`About ${getSeatInfo(seat, format).name}`}>
      <h2 className="text-sm font-semibold">Why this seat plays as it does</h2>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)]">
        {explainSeat(seat, format)}
      </p>
      <a
        href={routeHref('/about')}
        className="focus-ring mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--brand-primary)] underline underline-offset-2 hover:text-[var(--brand-hover)]"
      >
        How was this computed?
      </a>
    </section>
  );
}
