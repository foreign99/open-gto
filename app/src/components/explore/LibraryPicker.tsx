import { useRef } from 'react';
import {
  hasOtherPlayers,
  openersOf,
  otherGroupName,
  othersOf,
  POT_KIND_NAMES,
  POT_TYPES,
  type Pot,
  type PotChange,
} from '../../lib/library/matchup';
import { seatTitle } from '../../lib/postflop';
import { BUTTON_BASE } from './cardStyle';
import { FlopSheet } from './FlopSheet';
import { FlopTextField } from './FlopTextField';
import { Modal } from './Modal';
import { cardParts, cardWords } from './pickerCards';

export interface FlopNotice {
  text: string;
  level: 'mild' | 'strong';
  /** What differs and how to read it: the second line of a strong notice. */
  detail?: string;
}

interface LibraryPickerProps {
  /** Every pot the library has. */
  pots: readonly Pot[];
  /** The pot on screen. */
  current: Pot;
  onChange: (change: PotChange) => void;
  /** The preflop line of the pot on screen. */
  line: string;
  /** The flop asked for, high to low. */
  cards: readonly number[];
  flopText: string;
  onFlop: (cards: number[]) => void;
  onRandom: () => void;
  /** Opens the picker sheet on one card slot, or on the list of solved flops when the slot is null. */
  onOpenSheet: (slot: number | null) => void;
}

interface SegmentsProps {
  label: string;
  options: readonly { id: string; text: string }[];
  selected: string;
  onPick: (id: string) => void;
}

/** One step of the pot picker: a row of buttons, one pressed. The panel stays open when one is picked. */
function Segments({ label, options, selected, onPick }: SegmentsProps) {
  return (
    <div className="explore-bar-group">
      <h2 className="eyebrow">{label}</h2>
      <div role="group" aria-label={label} data-keep-open="" className="explore-segments explore-segments-wrap">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === selected} onClick={() => onPick(o.id)} className="explore-segment focus-ring">
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

interface PotChoicesProps {
  pots: readonly Pot[];
  current: Pot;
  onChange: (change: PotChange) => void;
  line: string;
}

/** Pot kind, then who raised, then (when the library has callers other than the big blind) the other player. */
function PotChoices({ pots, current, onChange, line }: PotChoicesProps) {
  const kinds = POT_TYPES.filter((k) => pots.some((p) => p.potType === k));
  const seats = (ids: readonly string[]) => ids.map((id) => ({ id, text: seatTitle(id) }));
  const others = othersOf(pots, current.potType, current.opener);
  return (
    <div className="explore-bar-group explore-pot">
      {kinds.length > 1 && (
        <Segments
          label="Pot"
          options={kinds.map((k) => ({ id: k, text: POT_KIND_NAMES[k] }))}
          selected={current.potType}
          onPick={(id) => onChange({ kind: id as Pot['potType'] })}
        />
      )}
      <Segments label="Who raised" options={seats(openersOf(pots, current.potType))} selected={current.opener} onPick={(opener) => onChange({ opener })} />
      {hasOtherPlayers(pots) && (
        <Segments label={otherGroupName(current.potType)} options={seats(others)} selected={current.other} onPick={(other) => onChange({ other })} />
      )}
      <p className="text-[0.8125rem] text-[var(--ink-muted)]">{line}</p>
    </div>
  );
}

/**
 * Match-up and flop controls, as they sit in the Change menu of the setup row. The sheet that
 * lists the solved flops opens above the page, so it is rendered by the screen (see FlopSheetModal).
 */
export function LibraryPicker({ pots, current, onChange, line, cards, flopText, onFlop, onRandom, onOpenSheet }: LibraryPickerProps) {
  return (
    <div className="explore-controls">
      <div className="explore-bar">
        <PotChoices pots={pots} current={current} onChange={onChange} line={line} />

        <div className="explore-bar-group">
          <h2 className="eyebrow">Flop</h2>
          <div className="flex items-center gap-2">
            {cards.map((card, i) => {
              const { rank, symbol, suit } = cardParts(card);
              return (
                <button
                  key={i}
                  type="button"
                  className="pick-slot focus-ring"
                  data-suit={suit}
                  aria-label={`${['First', 'Second', 'Third'][i]} card: ${cardWords(card).toLowerCase()}. Change it`}
                  onClick={() => onOpenSheet(i)}
                >
                  <span aria-hidden="true">{rank}</span>
                  <span aria-hidden="true">{symbol}</span>
                </button>
              );
            })}
          </div>
        </div>

        <FlopTextField value={flopText} onSubmit={onFlop} className="explore-bar-group explore-field" />

        <div className="explore-bar-actions">
          <button type="button" className={BUTTON_BASE} onClick={() => onOpenSheet(null)}>
            Solved flops
          </button>
          <button type="button" className={BUTTON_BASE} onClick={onRandom}>
            Random solved flop
          </button>
        </div>
      </div>
    </div>
  );
}

interface FlopSheetModalProps {
  /** Null while the sheet is closed. */
  sheet: { slot: number | null } | null;
  onClose: () => void;
  cards: readonly number[];
  flopText: string;
  /** The preflop line of the pot, shown above the list of flops. */
  caption: string;
  solved: readonly string[];
  shownFlop: string | null;
  onFlop: (cards: number[]) => void;
  onSolved: (flop: string) => void;
  onRandom: () => void;
}

/** The sheet that picks a flop card by card, or from the list of solved flops. */
export function FlopSheetModal({ sheet, onClose, cards, flopText, caption, solved, shownFlop, onFlop, onSolved, onRandom }: FlopSheetModalProps) {
  const escape = useRef<() => boolean>(() => false);
  /** Opening a flop from the sheet closes the sheet. */
  const andClose = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => {
    onClose();
    action(...args);
  };
  return (
    <Modal open={sheet !== null} onClose={onClose} title="Pick a flop" onEscape={() => escape.current()}>
      {sheet && (
        <FlopSheet
          cards={cards}
          initialSlot={sheet.slot}
          flopText={flopText}
          solved={solved}
          shownFlop={shownFlop}
          caption={caption}
          onApply={andClose(onFlop)}
          onSolved={andClose(onSolved)}
          onRandom={andClose(onRandom)}
          registerEscape={(handler) => {
            escape.current = handler;
          }}
        />
      )}
    </Modal>
  );
}
