import { useRef } from 'react';
import { POT_KIND_NAMES, potLabel, type Pot, type PotType } from '../../lib/library/matchup';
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
  /** The pot kinds the library has. The kind group shows only when there is more than one. */
  kinds: readonly PotType[];
  kind: PotType;
  onKind: (kind: PotType) => void;
  /** The pots of the chosen kind. */
  pots: readonly Pot[];
  /** True when the opener alone names a pot (every pot is a raise the big blind called). */
  plainLabels: boolean;
  matchup: string;
  /** The preflop line of the chosen pot. */
  line: string;
  onMatchup: (id: string) => void;
  /** The flop asked for, high to low. */
  cards: readonly number[];
  flopText: string;
  onFlop: (cards: number[]) => void;
  onRandom: () => void;
  /** Opens the picker sheet on one card slot, or on the list of solved flops when the slot is null. */
  onOpenSheet: (slot: number | null) => void;
}

/**
 * Match-up and flop controls, as they sit in the Change menu of the setup row. The sheet that
 * lists the solved flops opens above the page, so it is rendered by the screen (see FlopSheetModal).
 */
export function LibraryPicker({ kinds, kind, onKind, pots, plainLabels, matchup, line, onMatchup, cards, flopText, onFlop, onRandom, onOpenSheet }: LibraryPickerProps) {
  return (
    <div className="explore-controls">
      <div className="explore-bar">
        {kinds.length > 1 && (
          <div className="explore-bar-group">
            <h2 className="eyebrow">Pot</h2>
            <div role="group" aria-label="Pot kind" className="explore-segments explore-segments-wrap">
              {kinds.map((k) => (
                <button key={k} type="button" aria-pressed={k === kind} onClick={() => onKind(k)} className="explore-segment focus-ring">
                  {POT_KIND_NAMES[k]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="explore-bar-group">
          <h2 className="eyebrow">{plainLabels ? 'Who raised' : 'Match-up'}</h2>
          <div role="group" aria-label={plainLabels ? 'Who raised' : 'Match-up'} className="explore-segments explore-segments-wrap">
            {pots.map((pot) => (
              <button
                key={pot.id}
                type="button"
                aria-pressed={pot.id === matchup}
                onClick={() => onMatchup(pot.id)}
                className="explore-segment focus-ring"
              >
                {potLabel(pot, plainLabels)}
              </button>
            ))}
          </div>
          <p className="text-[0.8125rem] text-[var(--ink-muted)]">{line}</p>
        </div>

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
