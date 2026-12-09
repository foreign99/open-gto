import { DEFAULT_OPEN_SIZE_BB, type Seat, type TableFormat } from '@schema/preflop.types';
import type { LessonTable, TextStep, TableOrderStep, TableTapQuestion, TableTapStep } from '@schema/lesson.types';
import { Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSeatViews,
  potText,
  resolveFormat,
  showsDealer,
  showsLegend,
  showsShares,
  type SeatMark,
} from '../../lib/lesson-table';
import { seatOpeningShares } from '../../lib/preflop';
import { actionOrder, orderSentence, rightSeat } from '../../lib/seat-rules';
import { useMediaQuery } from '../../shell/useMediaQuery';
import { FeltContent, LessonTableView } from './LessonTable';
import { StepControls, StepStage } from './slots';
import { useLessonChart } from './useLessonChart';
import type { QuestionWidgetProps, StepWidgetProps } from './widget-types';

/** Milliseconds between one seat and the next when the order of action plays. */
const ORDER_STEP_MS = 700;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const SEATS_LABEL = 'Seats at the table';
/** The table a tap question gets when its file gives none: every seat named, nothing else. */
const PLAIN_TABLE: LessonTable = { format: 'player' };

interface TableStageProps {
  table: LessonTable;
  /** The table size the player uses; the table's own `format` may override it. */
  playerFormat: TableFormat;
  label: string;
  /** True once the step is answered right. */
  answered: boolean;
  /** Whether blinds and raise shares are printed. A tap holds them back until the answer. */
  showFigures: boolean;
  showBoard?: boolean;
  lit?: readonly Seat[];
  order?: readonly Seat[];
  marks?: ReadonlyMap<Seat, SeatMark>;
  picking?: { onPick: (seat: Seat) => void; locked: boolean };
}

/** The raise share of each seat from the chart, when the table prints them. */
function useShares(table: LessonTable, format: TableFormat) {
  const chart = useLessonChart(format, showsShares(table));
  const shares = useMemo(
    () => (chart.status === 'ready' ? seatOpeningShares(chart.dataset, DEFAULT_OPEN_SIZE_BB) : undefined),
    [chart],
  );
  return { shares, unavailable: chart.status === 'unavailable' };
}

/** A lesson table as the stage of a step: the seats, the felt and the list of names. */
function TableStage({ table, playerFormat, label, answered, showFigures, showBoard = true, lit, order, marks, picking }: TableStageProps) {
  const format = resolveFormat(table.format, playerFormat);
  const { shares, unavailable } = useShares(table, format);
  const views = buildSeatViews({ table, format, answered, showFigures, shares, lit, order, marks });
  return (
    <StepStage>
      <LessonTableView
        views={views}
        format={format}
        label={label}
        dealer={showsDealer(table)}
        legend={showsLegend(table)}
        picking={picking}
        felt={<FeltContent pot={potText(table, showFigures)} board={showBoard ? table.board : undefined} />}
      />
      {unavailable && <p className="lesson-table-note">The raise shares for this table size are not ready yet.</p>}
    </StepStage>
  );
}

/** A table that only shows something: a `choice` step or question can have one beside it. */
export function LookTable({ table, format }: { table: LessonTable; format: TableFormat }) {
  return <TableStage table={table} playerFormat={format} label={SEATS_LABEL} answered={false} showFigures />;
}

/** A `text` step: the screen draws its words, and a table it carries is shown here. */
export function TextStepWidget({ step, format }: StepWidgetProps<TextStep>) {
  return step.table ? <LookTable table={step.table} format={format} /> : null;
}

/**
 * A `table-tap` step. A wrong seat is crossed out and the player tries again until it is right.
 * The right seat lights up, the seats named by a right answer get their names, and the blinds
 * and raise shares appear.
 */
export function TableTapStepWidget({ step, format, onFeedback, onSolved }: StepWidgetProps<TableTapStep>) {
  const tableFormat = resolveFormat(step.table.format, format);
  const right = useMemo(() => rightSeat(step.answer, tableFormat, step.table), [step, tableFormat]);
  const [wrong, setWrong] = useState<readonly Seat[]>([]);
  const [solved, setSolved] = useState(false);

  const pick = useCallback(
    (seat: Seat) => {
      if (seat === right) {
        setSolved(true);
        onFeedback({ tone: 'ok', text: step.onRight });
        onSolved();
        return;
      }
      setWrong((tries) => (tries.includes(seat) ? tries : [...tries, seat]));
      onFeedback({ tone: 'bad', text: 'Not that one. Try again.' });
    },
    [right, step.onRight, onFeedback, onSolved],
  );

  const marks = new Map<Seat, SeatMark>(wrong.map((seat) => [seat, 'wrong']));
  if (solved) marks.set(right, 'right');
  return (
    <TableStage
      table={step.table}
      playerFormat={format}
      label={SEATS_LABEL}
      answered={solved}
      showFigures={solved}
      lit={solved ? [right] : []}
      marks={marks}
      picking={{ onPick: pick, locked: solved }}
    />
  );
}

/** A `table-tap` question: one answer, then the right seat and a wrong choice are marked. */
export function TableTapQuestionWidget({ question, format, onAnswer }: QuestionWidgetProps<TableTapQuestion>) {
  const table = question.table ?? PLAIN_TABLE;
  const tableFormat = resolveFormat(table.format, format);
  const right = useMemo(() => rightSeat(question.answer, tableFormat, table), [question, table, tableFormat]);
  const [chosen, setChosen] = useState<Seat | null>(null);

  const pick = useCallback(
    (seat: Seat) => {
      if (chosen !== null) return;
      setChosen(seat);
      onAnswer(seat === right);
    },
    [chosen, right, onAnswer],
  );

  const marks = new Map<Seat, SeatMark>();
  if (chosen !== null) {
    marks.set(right, 'right');
    if (chosen !== right) marks.set(chosen, 'wrong');
  }
  return (
    <TableStage
      table={table}
      playerFormat={format}
      label={SEATS_LABEL}
      answered={chosen !== null}
      showFigures={chosen !== null}
      lit={chosen === null ? [] : [right]}
      marks={marks}
      picking={{ onPick: pick, locked: chosen !== null }}
    />
  );
}

/** How many seats of the order are numbered, and whether the player has pressed Play yet. */
interface Playback {
  shown: number;
  playing: boolean;
  played: boolean;
}

const NOT_PLAYED: Playback = { shown: 0, playing: false, played: false };

/**
 * Plays the order of action: one seat after another, each numbered, or all at once for a
 * player who asked for reduced motion. `onDone` runs once the whole order is on screen.
 */
function usePlayback(total: number, reduceMotion: boolean, onDone: () => void) {
  const [state, setState] = useState<Playback>(NOT_PLAYED);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current !== null) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const play = () => {
    if (state.playing) return;
    const finish = () => {
      stop();
      setState({ shown: total, playing: false, played: true });
      onDone();
    };
    if (reduceMotion) return finish();
    setState({ shown: 1, playing: true, played: state.played });
    let shown = 1;
    timer.current = setInterval(() => {
      shown += 1;
      if (shown >= total) return finish();
      setState({ shown, playing: true, played: state.played });
    }, ORDER_STEP_MS);
  };
  return { ...state, play };
}

/**
 * A `table-order` step: Play numbers the seats in the order they act. The same order is also
 * written out as a line of feedback, which is read aloud. With reduced motion there is no
 * animation: Play shows every number at once.
 */
export function TableOrderStepWidget({ step, format, onFeedback, onSolved }: StepWidgetProps<TableOrderStep>) {
  const tableFormat = resolveFormat(step.table.format, format);
  const order = useMemo(() => actionOrder(tableFormat, step.order, step.table.inHand), [step, tableFormat]);
  const reduceMotion = useMediaQuery(REDUCED_MOTION);
  const { shown, playing, played, play } = usePlayback(order.length, reduceMotion, () => {
    onFeedback({ tone: 'ok', text: orderSentence(order) });
    onSolved();
  });

  return (
    <>
      <StepControls>
        <button
          type="button"
          className="btn-quiet focus-ring lesson-btn lesson-play"
          aria-disabled={playing || undefined}
          onClick={play}
        >
          <Play aria-hidden="true" strokeWidth={1.75} />
          {played ? 'Play again' : 'Play'}
        </button>
      </StepControls>
      <TableStage
        table={step.table}
        playerFormat={format}
        label={SEATS_LABEL}
        answered={false}
        showFigures
        showBoard={shown > 0}
        order={order.slice(0, shown)}
        lit={playing && shown > 0 ? [order[shown - 1]] : []}
      />
    </>
  );
}
