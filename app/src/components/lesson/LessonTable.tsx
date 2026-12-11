import type { Seat, TableFormat } from '@schema/preflop.types';
import { Check, X } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { parseCard, seatAriaLabel, tableSummary, type SeatView } from '../../lib/lesson-table';
import { seatFullName } from '../../lib/seat-rules';
import { PlayingCard } from '../drill/PlayingCard';
import { pointStyle, SeatFace } from '../table/SeatTable';
import '../../styles/lesson-table.css';

/** Pot and board, printed on the felt. */
export function FeltContent({ pot, board }: { pot?: string; board?: readonly string[] }) {
  const faces = (board ?? []).flatMap((text) => parseCard(text) ?? []);
  return (
    <>
      {pot && <span className="lesson-pot font-num">{pot}</span>}
      {faces.length > 0 && (
        <div role="group" aria-label={`Board: ${faces.length} cards`} className="lesson-board">
          {faces.map((face) => (
            <PlayingCard key={`${face.rank}${face.suit}`} face={face} />
          ))}
        </div>
      )}
    </>
  );
}

function SeatBadge({ view }: { view: SeatView }) {
  if (view.mark === 'right') return <Check aria-hidden="true" strokeWidth={3} className="lesson-seat-badge" data-kind="right" />;
  if (view.mark === 'wrong') return <X aria-hidden="true" strokeWidth={3} className="lesson-seat-badge" data-kind="wrong" />;
  if (view.order === undefined) return null;
  return (
    <span className="lesson-seat-badge font-num" data-kind="order" aria-hidden="true">
      {view.order}
    </span>
  );
}

function seatState(view: SeatView): string | undefined {
  if (view.hero) return 'hero';
  return view.folded ? 'folded' : undefined;
}

function seatAttributes(view: SeatView, style: CSSProperties) {
  return {
    className: 'seat-table-seat lesson-seat',
    style,
    'data-state': seatState(view),
    'data-lit': view.lit || undefined,
    'data-unnamed': !view.named || undefined,
    'data-mark': view.mark,
  };
}

interface Picking {
  onPick: (seat: Seat) => void;
  /** True once nothing more can be chosen. Seats stay focusable, so focus is never lost. */
  locked: boolean;
}

interface LessonTableProps {
  views: readonly SeatView[];
  format: TableFormat;
  /** The picture or group name for a screen reader. */
  label: string;
  /** False leaves the D disc off the button seat. */
  dealer: boolean;
  felt?: ReactNode;
  /** Lists the full name of each named seat under the table. */
  legend?: boolean;
  /** With it the seats are buttons; without it the table is a picture. */
  picking?: Picking;
  /** Added to the end of a picture's description (the order of action, for example). */
  summaryExtra?: string;
}

function LegendList({ views }: { views: readonly SeatView[] }) {
  const named = views.filter((view) => view.named);
  if (named.length === 0) return null;
  return (
    <ul aria-label="Seat names" className="lesson-legend">
      {named.map((view) => (
        <li key={view.seat}>
          <b className="font-num">{view.seat}</b>
          <span>{seatFullName(view.seat)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The seats the player can move to: those still in the hand. A seat already tried wrong stays
 * a focusable button (marked, with aria-disabled), so focus is never lost when it is marked.
 */
function inPlay(view: SeatView): boolean {
  return !view.folded;
}

/**
 * Arrow keys move focus around the table, in the order the seats act, and wrap at the ends.
 * Home and End jump to the first and last seat. Moving focus never chooses a seat: only Space
 * or Enter does, because the seats are plain buttons.
 */
function targetSeat(key: string, from: Seat, seats: readonly Seat[]): Seat | undefined {
  const at = seats.indexOf(from);
  if (key === 'ArrowRight' || key === 'ArrowDown') return seats[(at + 1) % seats.length];
  if (key === 'ArrowLeft' || key === 'ArrowUp') return seats[(at - 1 + seats.length) % seats.length];
  if (key === 'Home') return seats[0];
  return key === 'End' ? seats[seats.length - 1] : undefined;
}

function PickableSeat({
  view,
  style,
  format,
  picking,
  tabbable,
  buttonRef,
  onKeyDown,
  onFocus,
  dealer,
}: {
  view: SeatView;
  style: CSSProperties;
  format: TableFormat;
  picking: Picking;
  tabbable: boolean;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onFocus: () => void;
  dealer: boolean;
}) {
  const unavailable = picking.locked || view.mark === 'wrong';
  return (
    <button
      ref={buttonRef}
      type="button"
      {...seatAttributes(view, style)}
      className="seat-table-seat lesson-seat focus-ring"
      aria-label={seatAriaLabel(view, format)}
      aria-disabled={unavailable || undefined}
      tabIndex={tabbable ? 0 : -1}
      onClick={() => !unavailable && picking.onPick(view.seat)}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
    >
      <SeatFace seat={view.seat} text={view.named ? view.seat : '?'} detail={view.caption} dealer={dealer} />
      <SeatBadge view={view} />
    </button>
  );
}

/**
 * A lesson's table on its felt, for six or nine seats at every width. As a picture it is one
 * image with the whole table in its description. With `picking` the seats are buttons in one
 * labelled group with a single tab stop: arrow keys move between seats and Space or Enter
 * chooses, so moving focus never answers. Seat names never include the answer.
 */
export function LessonTableView({ views, format, label, dealer, felt, legend, picking, summaryExtra }: LessonTableProps) {
  const hint = useId();
  const refs = useRef(new Map<Seat, HTMLButtonElement | null>());
  const choosable = views.filter(inPlay).map((view) => view.seat);
  const [focused, setFocused] = useState<Seat | null>(null);
  const tabStop = focused !== null && choosable.includes(focused) ? focused : choosable[0];

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, from: Seat) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = targetSeat(event.key, from, choosable);
    if (target === undefined) return;
    event.preventDefault();
    refs.current.get(target)?.focus();
  };

  const body = (
    <div className="seat-table lesson-table" data-seats={views.length} {...(picking ? { role: 'group', 'aria-label': label, 'aria-describedby': hint } : { role: 'img', 'aria-label': `${label}. ${tableSummary(views, format, summaryExtra)}` })}>
      <div className="seat-table-felt" aria-hidden="true">
        {felt}
      </div>
      {views.map((view, index) => {
        const style = pointStyle(index, views.length);
        if (picking && inPlay(view)) {
          return (
            <PickableSeat
              key={view.seat}
              view={view}
              style={style}
              format={format}
              picking={picking}
              tabbable={view.seat === tabStop}
              buttonRef={(el) => void refs.current.set(view.seat, el)}
              onKeyDown={(event) => onKeyDown(event, view.seat)}
              onFocus={() => setFocused(view.seat)}
              dealer={dealer}
            />
          );
        }
        // Inside a group of buttons a seat that cannot be chosen is still named, as a picture.
        const named = picking ? { role: 'img', 'aria-label': seatAriaLabel(view, format) } : {};
        return (
          <span key={view.seat} {...seatAttributes(view, style)} {...named}>
            <SeatFace seat={view.seat} text={view.named ? view.seat : '?'} detail={view.caption} dealer={dealer} />
            <SeatBadge view={view} />
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="lesson-table-stage">
      <div className="seat-table-wrap lesson-table-wrap">{body}</div>
      {picking && (
        <p id={hint} className="sr-only">
          Use the arrow keys to move between seats. Press Space or Enter to choose a seat.
        </p>
      )}
      {legend && <LegendList views={views} />}
    </div>
  );
}
