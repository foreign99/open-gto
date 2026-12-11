import { OPEN_SIZES_BB, type TableFormat } from '@schema/preflop.types';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { ladderIds } from '../../lib/basics';
import { canShowFirstDrillNote } from '../../lib/basics-offer';
import { loadBasicsProgress } from '../../lib/basics-progress';
import type { EntryTarget } from '../../lib/basics-entry';
import { drillSeats, SESSION_SIZE, type DrillChart, type SeatChoice } from '../../lib/drill';
import { getSeatInfo } from '../../lib/preflop';
import {
  reviewForFormat,
  seatAccuracy,
  setupFormat,
  type DrillSetup as Setup,
  type Progress,
} from '../../lib/progress';
import { BasicsEntry } from '../basics/BasicsEntry';
import { TableSizeSwitch } from '../table/TableSizeSwitch';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './buttons';
import { PractiseStats } from './PractiseStats';
import { ANSWER_LABEL } from './grade-text';
import { GradeKey } from './GradeKey';
import { seatName } from './seat-info';

interface DrillSetupProps {
  charts: readonly DrillChart[];
  setup: Setup;
  progress: Progress;
  onChange: (setup: Setup) => void;
  onFormat: (format: TableFormat) => void;
  onStart: () => void;
  onStartReview: () => void;
  onOpenBasics: (target: EntryTarget) => void;
  onReset: () => void;
}

function sizeLabel(size: number): string {
  return `${size}bb`;
}

function sizeAccessibleName(size: number): string {
  return `${size} big blinds`;
}

/** A row of radio chips in a ruled box. Native radio inputs, so arrow keys and screen readers work. */
function OptionGroup<T extends string | number>({
  legend,
  name,
  options,
  value,
  isDisabled,
  label,
  accessibleName,
  onSelect,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T;
  isDisabled: (option: T) => boolean;
  label: (option: T) => string;
  accessibleName: (option: T) => string;
  onSelect: (option: T) => void;
}) {
  return (
    <div role="radiogroup" aria-labelledby={`${name}-label`} className="practise-field">
      <p id={`${name}-label`} className="eyebrow">
        {legend}
      </p>
      <div className="segments">
        {options.map((option) => (
          <label key={String(option)} className="segment">
            <input
              type="radio"
              name={name}
              checked={value === option}
              disabled={isDisabled(option)}
              aria-label={accessibleName(option)}
              onChange={() => onSelect(option)}
            />
            <span>{label(option)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** Which seat and size combinations have a chart, as text and as quick picks. */
function MissingChartNotice({
  charts,
  setup,
  onChange,
}: {
  charts: readonly DrillChart[];
  setup: Setup;
  onChange: (setup: Setup) => void;
}) {
  const what =
    setup.seat === 'all'
      ? `No charts for ${sizeLabel(setup.openSizeBb)} yet.`
      : `No chart for ${setup.seat} at ${sizeLabel(setup.openSizeBb)} yet.`;
  return (
    <div role="status" className="practise-missing">
      <p>{what} These seats and sizes are available:</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {charts.map((chart) => (
          <button
            key={`${chart.seat}@${chart.openSizeBb}`}
            type="button"
            onClick={() => onChange({ ...setup, seat: chart.seat, openSizeBb: chart.openSizeBb })}
            className="practise-missing-pick focus-ring"
          >
            {chart.seat} at {sizeLabel(chart.openSizeBb)}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProgressSummary({ progress, format }: { progress: Progress; format: TableFormat }) {
  return (
    <section aria-labelledby="practise-progress" className="practise-card panel">
      <h2 id="practise-progress" className="practise-card-title">
        Your answers so far
      </h2>
      <p className="practise-card-lede">
        Share of hands you got right the first time they came up. Stored in this browser only.
      </p>
      <ul className="practise-rows">
        {drillSeats(format).map((seat) => {
          const result = seatAccuracy(progress, seat, format);
          return (
            <li key={seat} className="practise-row">
              <span className="font-semibold">{seat}</span>
              {result.accuracyPct !== null && (
                <span className="practise-meter" aria-hidden="true">
                  <span style={{ width: `${result.accuracyPct}%` }} />
                </span>
              )}
              <span className="font-num text-[var(--ink-muted)]">
                {result.accuracyPct === null
                  ? 'No answers yet'
                  : `${result.accuracyPct}% (${result.correct} of ${result.answered})`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ReviewList({
  progress,
  format,
  onStartReview,
}: Pick<DrillSetupProps, 'progress' | 'onStartReview'> & { format: TableFormat }) {
  const review = reviewForFormat(progress, format);
  if (review.length === 0) return null;
  return (
    <section aria-labelledby="practise-review" className="practise-card panel">
      <h2 id="practise-review" className="practise-card-title">
        Hands to review ({review.length})
      </h2>
      <p className="practise-card-lede">
        Hands you got wrong. A hand leaves this list after you get it right twice in a row.
      </p>
      <ul className="practise-rows">
        {review.slice(0, 8).map((entry) => (
          <li key={`${entry.seat}@${entry.openSizeBb}:${entry.hand}`} className="practise-row practise-row-wrap">
            <span>
              <span className="font-num font-semibold">{entry.hand}</span> from{' '}
              {seatName(entry.seat)} (
              {entry.openSizeBb}bb)
            </span>
            <span className="text-sm text-[var(--ink-muted)]">
              You chose {ANSWER_LABEL[entry.answer]}
            </span>
          </li>
        ))}
      </ul>
      {review.length > 8 && (
        <p className="practise-card-lede">and {review.length - 8} more.</p>
      )}
      <button type="button" onClick={onStartReview} className={`${SECONDARY_BUTTON} mt-4 w-full sm:w-auto`}>
        Practise these hands
      </button>
    </section>
  );
}

/** The line for a first visit: no stored answers and no lesson opened yet. */
function FirstDrillNote({ progress }: { progress: Progress }) {
  const [show] = useState(() =>
    canShowFirstDrillNote({
      hasAnswers: Object.keys(progress.buckets).length > 0,
      progress: loadBasicsProgress(),
      ladder: ladderIds(),
    }),
  );
  if (!show) return null;
  return <p className="basics-first-note">First time here? The basics take about five minutes and make the drill easier.</p>;
}

function ResetControl({ onReset, hasProgress }: { onReset: () => void; hasProgress: boolean }) {
  const [confirming, setConfirming] = useState(false);
  if (!hasProgress) return null;
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="practise-link practise-reset focus-ring">
        Reset progress
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label="Confirm reset" className="practise-card practise-confirm panel">
      <p className="text-[0.9375rem]">Delete all saved answers and the hands to review? This cannot be undone.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            onReset();
            setConfirming(false);
          }}
          className={PRIMARY_BUTTON}
        >
          Yes, reset
        </button>
        <button type="button" onClick={() => setConfirming(false)} className={SECONDARY_BUTTON}>
          Keep my progress
        </button>
      </div>
    </div>
  );
}

/** Choose a seat (or all) and a raise size, then start. Also shows progress and review. */
export function DrillSetup({
  charts,
  setup,
  progress,
  onChange,
  onFormat,
  onStart,
  onStartReview,
  onOpenBasics,
  onReset,
}: DrillSetupProps) {
  const format = setupFormat(setup);
  const hasSeat = (seat: SeatChoice) => seat === 'all' || charts.some((c) => c.seat === seat);
  const hasSize = (size: number) => charts.some((c) => c.openSizeBb === size);
  const available = charts.filter(
    (c) => c.openSizeBb === setup.openSizeBb && (setup.seat === 'all' || c.seat === setup.seat),
  );
  const hasProgress = progress.review.length > 0 || Object.keys(progress.buckets).length > 0;
  return (
    <div className="practise-setup">
      <section className="practise-setup-controls panel" aria-labelledby="practise-setup-title">
        <h2 id="practise-setup-title" className="practise-setup-title display">
          Set up a session
        </h2>
        <p className="practise-setup-lede">
          You are first to open the pot: everyone before you has folded. Choose raise or fold, then see
          how often the solver does each. The solver is a program that works out how often each
          action should be used. Sizes such as 2.5bb are in big blinds (bb), the unit poker bets are measured in.
        </p>
        <FirstDrillNote progress={progress} />
        <BasicsEntry
          screen="practise-setup"
          variant="button"
          helper="Not sure what cutoff or hijack mean? Three minutes."
          onOpen={onOpenBasics}
        />

        <div className="practise-fields">
          <TableSizeSwitch name="practise-table-size" format={format} onChange={onFormat} />
          <OptionGroup<SeatChoice>
            legend="Seat"
            name="practise-seat"
            options={['all', ...drillSeats(format)]}
            value={setup.seat}
            isDisabled={(seat) => !hasSeat(seat)}
            label={(seat) => (seat === 'all' ? 'All seats' : seat)}
            accessibleName={(seat) => (seat === 'all' ? 'All seats' : getSeatInfo(seat, format).label)}
            onSelect={(seat) => onChange({ ...setup, seat })}
          />
          <OptionGroup
            legend="Raise size"
            name="practise-size"
            options={OPEN_SIZES_BB}
            value={setup.openSizeBb}
            isDisabled={(size) => !hasSize(size)}
            label={sizeLabel}
            accessibleName={sizeAccessibleName}
            onSelect={(openSizeBb) => onChange({ ...setup, openSizeBb })}
          />
        </div>

        {available.length === 0 && <MissingChartNotice charts={charts} setup={setup} onChange={onChange} />}

        <button
          type="button"
          disabled={available.length === 0}
          onClick={onStart}
          className={`${PRIMARY_BUTTON} practise-start`}
        >
          <Play className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          Start a 20 hand session
        </button>
        <p className="practise-start-note">{SESSION_SIZE} hands per session.</p>
      </section>

      <div className="practise-setup-side">
        <PractiseStats progress={progress} format={format} />
        <ProgressSummary progress={progress} format={format} />
        <ReviewList progress={progress} format={format} onStartReview={onStartReview} />
        <section aria-labelledby="practise-grades" className="practise-card panel">
          <h2 id="practise-grades" className="practise-card-title">
            How answers are graded
          </h2>
          <div className="mt-3">
            <GradeKey glossSolver={false} />
          </div>
        </section>
        <ResetControl onReset={onReset} hasProgress={hasProgress} />
      </div>
    </div>
  );
}
