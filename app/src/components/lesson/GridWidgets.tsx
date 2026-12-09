import type { GridFindQuestion, GridFindStep, GridReadQuestion, GridReadStep, LessonGrid, TextStep } from '@schema/lesson.types';
import type { HandFrequencies, PreflopChart, Seat, TableFormat } from '@schema/preflop.types';
import { DEFAULT_OPEN_SIZE_BB } from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { findOpenChart } from '../../lib/charts';
import { closeThresholdOf, hasCloseHands } from '../../lib/close-mark';
import {
  drawReadHand,
  gridSeat,
  handReadout,
  isHandOfKind,
  kindNote,
  namedHands,
  type ReadAnswer,
  type ReadHand,
} from '../../lib/lesson-grid';
import { loadLearnPrefs } from '../../lib/learn-prefs';
import { handName, seatOpeningShares, type AnyOpeningSeat } from '../../lib/preflop';
import { HandCards } from '../drill/PlayingCard';
import { HandGrid, type HandGridCell } from '../grid/HandGrid';
import { ChartLegend, CloseLegend } from '../learn/ChartLegend';
import { PreflopMatrix } from '../PreflopMatrix';
import { SeatSelector } from '../SeatSelector';
import { ChoiceOptions, type OptionMark } from './ChoiceOptions';
import { StepControls, StepStage } from './slots';
import { useLessonChart } from './useLessonChart';
import type { QuestionWidgetProps, StepWidgetProps } from './widget-types';
import '../../styles/lesson-grid.css';

const GRID_LABEL = 'Starting hands, 13 by 13';
const READ_OPTIONS = ['Raise', 'Fold'] as const;
const NOT_THAT_ONE = 'Not that one. Try again.';

/** The grid of a hand-finding step, as the player sees it: no chart, a chart, or not ready. */
type GridView =
  | { status: 'plain' }
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; seat: Seat; chart: PreflopChart; shares: ReadonlyMap<Seat, string> };

interface GridState {
  view: GridView;
  seat: Seat | undefined;
  setSeat: (seat: Seat) => void;
}

/**
 * Loads the opening chart a grid draws. A grid with no `grid` is plain and loads nothing. The
 * lesson raise size is the same one the other lesson widgets use, so the grid and the table
 * shares agree.
 */
function useGridChart(grid: LessonGrid | undefined, format: TableFormat): GridState {
  const learnSeat = useMemo(() => loadLearnPrefs().seat as Seat, []);
  const base = grid ? gridSeat(grid, format, learnSeat) : undefined;
  const [picked, setPicked] = useState<Seat | null>(null);
  const seat = picked ?? base;
  const loaded = useLessonChart(format, grid !== undefined);
  const view = useMemo<GridView>(() => {
    if (!grid || seat === undefined) return { status: 'plain' };
    if (loaded.status === 'loading' || loaded.status === 'off') return { status: 'loading' };
    if (loaded.status === 'unavailable') return { status: 'unavailable' };
    const chart = findOpenChart(loaded.dataset, seat, DEFAULT_OPEN_SIZE_BB);
    if (!chart) return { status: 'unavailable' };
    return { status: 'ready', seat, chart, shares: seatOpeningShares(loaded.dataset, DEFAULT_OPEN_SIZE_BB) };
  }, [grid, seat, loaded]);
  return { view, seat, setSeat: setPicked };
}

const PLAIN_CELL: HandGridCell = { label: '', style: {}, className: 'lesson-cell-plain' };

interface GridDrawingProps {
  view: GridView;
  selectedHand: string | null;
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
  /** True when the cells cannot be chosen: they are drawn and named, not buttons. */
  readOnly?: boolean;
}

/** The grid: plain with no chart, or the player's two-colour chart with the close diamond. */
function GridDrawing({ view, selectedHand, onSelectHand, readOnly = false }: GridDrawingProps) {
  if (view.status === 'ready') {
    const showClose = hasCloseHands(view.chart.hands);
    return (
      <PreflopMatrix
        hands={view.chart.hands}
        showExact={false}
        selectedHand={selectedHand}
        opensDialog={false}
        onSelectHand={onSelectHand}
        label={GRID_LABEL}
        readOnly={readOnly}
        closeThresholdBb={showClose ? closeThresholdOf(view.chart) : undefined}
      />
    );
  }
  return (
    <HandGrid
      label={GRID_LABEL}
      selectedHand={selectedHand}
      cellFor={(hand) => ({ ...PLAIN_CELL, label: handName(hand), isStatic: readOnly })}
      onSelectHand={onSelectHand}
    />
  );
}

/** What the colours mean, under any grid that has a chart. */
function GridKey({ view }: { view: GridView }) {
  if (view.status !== 'ready') return null;
  return (
    <div className="lesson-grid-key">
      <ChartLegend showExact={false} />
      {hasCloseHands(view.chart.hands) && <CloseLegend thresholdBb={closeThresholdOf(view.chart)} />}
    </div>
  );
}

interface GridStageProps extends GridDrawingProps {
  /** A line under the grid, such as what the tapped hand is. */
  readout?: string;
}

/** The grid as the stage of a step or question: the grid, its key and an optional readout. */
function GridStage({ readout, ...drawing }: GridStageProps) {
  const { view } = drawing;
  const loading = view.status === 'loading';
  return (
    <StepStage>
      <div className="lesson-grid-stage" aria-busy={loading || undefined}>
        {loading ? <p className="lesson-table-note">Loading the chart.</p> : <GridDrawing {...drawing} />}
        <GridKey view={view} />
        {readout !== undefined && (
          <p className="lesson-grid-readout" aria-live="polite">
            {readout}
          </p>
        )}
      </div>
    </StepStage>
  );
}

/** Shown in place of a chart grid when this table size has no chart ready. Skipping is offered. */
function ChartNotReady({ onSkip, what }: { onSkip: () => void; what: string }) {
  return (
    <StepControls>
      <div className="lesson-unavailable" role="note">
        <p className="lesson-unavailable-title">The chart for this table size is not ready yet.</p>
        <button type="button" className="btn-quiet focus-ring lesson-btn" onClick={onSkip}>
          {what}
        </button>
      </div>
    </StepControls>
  );
}

const frequenciesOf = (view: GridView, hand: string): HandFrequencies | undefined =>
  view.status === 'ready' ? view.chart.hands[hand] : undefined;

/**
 * A `text` step that carries a grid: the player can tap any hand and read what the chart does
 * with it. With `seatSwitch` there is a seat selector, so the charts of the seats can be
 * compared. Nothing here is graded.
 */
export function TextGridStage({ step, format }: { step: TextStep & { grid: LessonGrid }; format: TableFormat }) {
  const { view, seat, setSeat } = useGridChart(step.grid, format);
  const [hand, setHand] = useState<string | null>(null);
  const select = useCallback((next: string) => setHand(next), []);
  const showClose = view.status === 'ready' && hasCloseHands(view.chart.hands);
  const readout = hand ? handReadout(hand, frequenciesOf(view, hand), showClose) : 'Tap a hand to read what the chart does with it.';
  // With no chart the grid would be plain while the text talks about its colours, so say why.
  if (view.status === 'unavailable') {
    return (
      <StepControls>
        <div className="lesson-unavailable" role="note">
          <p className="lesson-unavailable-title">The chart for this table size is not ready yet.</p>
        </div>
      </StepControls>
    );
  }
  return (
    <>
      {step.grid.seatSwitch && seat !== undefined && (
        <StepControls>
          <SeatSelector
            format={format}
            seat={seat as AnyOpeningSeat}
            onSelect={(next) => setSeat(next)}
            detail={(option) => (view.status === 'ready' ? view.shares.get(option) : undefined)}
          />
        </StepControls>
      )}
      <GridStage view={view} selectedHand={hand} onSelectHand={select} readout={readout} />
    </>
  );
}

/** Which hand the player tapped last, and which of the hands to find is next. */
function useFindProgress(hands: readonly string[] | null) {
  const [found, setFound] = useState(0);
  const target = hands ? hands[found] : undefined;
  return { found, target, advance: () => setFound((count) => count + 1), done: hands !== null && found >= hands.length };
}

function rightFeedback(onRight: string, note: string | undefined) {
  return { tone: 'ok' as const, text: onRight, ...(note ? { note } : {}) };
}

/**
 * A `grid-find` step: tap the named hands one after the other, or any hand of a kind. A wrong
 * tap says so and the player tries again. The grid is plain unless the step gives a chart.
 */
export function GridFindStepWidget({ step, format, onFeedback, onSolved }: StepWidgetProps<GridFindStep>) {
  const { view } = useGridChart(step.grid, format);
  const hands = namedHands(step.answer);
  const progress = useFindProgress(hands);
  const [tapped, setTapped] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);

  const pick = useCallback(
    (hand: string) => {
      if (solved) return;
      setTapped(hand);
      if (hands) {
        if (hand !== progress.target) return onFeedback({ tone: 'bad', text: NOT_THAT_ONE });
        if (progress.found + 1 < hands.length) {
          progress.advance();
          return onFeedback({ tone: 'ok', text: `${hand} found. Now ${hands[progress.found + 1]}.` });
        }
        setSolved(true);
        onFeedback({ tone: 'ok', text: step.onRight });
        return onSolved();
      }
      if (!('pick' in step.answer) || !isHandOfKind(step.answer.pick, hand, view.status === 'ready' ? view.chart.hands : undefined)) {
        return onFeedback({ tone: 'bad', text: NOT_THAT_ONE });
      }
      setSolved(true);
      onFeedback(rightFeedback(step.onRight, kindNote(step.answer.pick, hand, frequenciesOf(view, hand))));
      onSolved();
    },
    [solved, hands, progress, step, view, onFeedback, onSolved],
  );

  if (view.status === 'unavailable') return <ChartNotReady what="Skip this step" onSkip={onSolved} />;
  return <GridStage view={view} selectedHand={tapped} onSelectHand={pick} readOnly={solved} />;
}

/** A `grid-find` question: one tap. Any hand of the kind is right. */
export function GridFindQuestionWidget({ question, format, onAnswer }: QuestionWidgetProps<GridFindQuestion>) {
  const { view } = useGridChart(question.grid, format);
  const [tapped, setTapped] = useState<string | null>(null);
  const hands = namedHands(question.answer);

  const pick = useCallback(
    (hand: string) => {
      if (tapped !== null) return;
      setTapped(hand);
      const right = hands
        ? hand === hands[0]
        : 'pick' in question.answer && isHandOfKind(question.answer.pick, hand, view.status === 'ready' ? view.chart.hands : undefined);
      onAnswer(right);
    },
    [tapped, hands, question, view, onAnswer],
  );

  if (view.status === 'unavailable') return <ChartNotReady what="Skip this question" onSkip={() => onAnswer(true)} />;
  return <GridStage view={view} selectedHand={tapped} onSelectHand={pick} readOnly={tapped !== null} />;
}

/** The dealt hand as two cards, and the chart it is read on, with the hand ringed. */
function ReadStage({ view, deal }: { view: GridView; deal: ReadHand }) {
  return (
    <StepStage>
      <div className="lesson-grid-stage">
        <div className="lesson-read-hand">
          <HandCards faces={deal.faces} />
        </div>
        <GridDrawing view={view} selectedHand={deal.hand} onSelectHand={() => {}} readOnly />
        <GridKey view={view} />
      </div>
    </StepStage>
  );
}

interface ReadState {
  view: GridView;
  deal: ReadHand | null;
  /** True when the chart loaded but has no clear hands to deal, so the question cannot be asked. */
  none: boolean;
}

/** Loads the chart of the seat and deals one hand of it the player has not seen. */
function useReadHand(seat: Seat, format: TableFormat): ReadState {
  const { view } = useGridChart({ seat }, format);
  const [deal, setDeal] = useState<ReadHand | null | undefined>(undefined);
  useEffect(() => {
    if (view.status === 'ready') setDeal((current) => current ?? drawReadHand(view.chart.hands));
  }, [view]);
  return { view, deal: deal ?? null, none: deal === null };
}

function readIndex(answer: ReadAnswer): number {
  return READ_OPTIONS.findIndex((option) => option.toLowerCase() === answer);
}

/**
 * A `grid-read` step: a hand is dealt, ringed on the chart of the seat, and the player says
 * raise or fold. Only hands the chart is sure about are dealt. A wrong answer says so and the
 * player tries again.
 */
export function GridReadStepWidget({ step, format, onFeedback, onSolved }: StepWidgetProps<GridReadStep>) {
  const { view, deal, none } = useReadHand(step.answer.seat, format);
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [solved, setSolved] = useState<number | null>(null);

  const choose = useCallback(
    (index: number) => {
      if (!deal || solved !== null) return;
      if (index !== readIndex(deal.answer)) {
        setWrong((tries) => (tries.includes(index) ? tries : [...tries, index]));
        return onFeedback({ tone: 'bad', text: NOT_THAT_ONE });
      }
      setSolved(index);
      onFeedback({ tone: 'ok', text: step.onRight });
      onSolved();
    },
    [deal, solved, step.onRight, onFeedback, onSolved],
  );

  if (view.status === 'unavailable' || none) {
    return <ChartNotReady what="Skip this step" onSkip={onSolved} />;
  }
  const marks = new Map<number, OptionMark>(wrong.map((index) => [index, 'wrong']));
  if (solved !== null) marks.set(solved, 'right');
  return (
    <>
      <StepControls>
        <ChoiceOptions options={READ_OPTIONS} marks={marks} locked={solved !== null || deal === null} onChoose={choose} />
      </StepControls>
      {deal ? <ReadStage view={view} deal={deal} /> : <GridStage view={view} selectedHand={null} onSelectHand={() => {}} readOnly />}
    </>
  );
}

/** A `grid-read` question: one answer, then the right option and a wrong choice are marked. */
export function GridReadQuestionWidget({ question, format, onAnswer }: QuestionWidgetProps<GridReadQuestion>) {
  const { view, deal, none } = useReadHand(question.answer.seat, format);
  const [chosen, setChosen] = useState<number | null>(null);

  const choose = useCallback(
    (index: number) => {
      if (!deal || chosen !== null) return;
      setChosen(index);
      onAnswer(index === readIndex(deal.answer));
    },
    [deal, chosen, onAnswer],
  );

  if (view.status === 'unavailable' || none) {
    return <ChartNotReady what="Skip this question" onSkip={() => onAnswer(true)} />;
  }
  const marks = new Map<number, OptionMark>();
  if (chosen !== null && deal) {
    const right = readIndex(deal.answer);
    marks.set(right, 'right');
    if (chosen !== right) marks.set(chosen, 'wrong');
  }
  return (
    <>
      <StepControls>
        <ChoiceOptions options={READ_OPTIONS} marks={marks} locked={chosen !== null || deal === null} onChoose={choose} />
      </StepControls>
      {deal ? <ReadStage view={view} deal={deal} /> : <GridStage view={view} selectedHand={null} onSelectHand={() => {}} readOnly />}
    </>
  );
}
