import { TriangleAlert } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { matchupLine, raiserTitle } from '../../lib/library/matchup';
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
  matchups: string[];
  matchup: string;
  onMatchup: (id: string) => void;
  /** The flop asked for, high to low. */
  cards: readonly number[];
  flopText: string;
  onFlop: (cards: number[]) => void;
  solved: readonly string[];
  /** The solved flop on screen, as its stored name. */
  shownFlop: string | null;
  onSolved: (flop: string) => void;
  onRandom: () => void;
  notice: FlopNotice | null;
  /** Under the controls: the progress of a flop that is loading, or an error. */
  children?: ReactNode;
}

/**
 * Match-up and flop controls, one compact row under the board. On a phone the flop controls
 * are one button that opens the picker as a sheet.
 */
export function LibraryPicker({
  matchups,
  matchup,
  onMatchup,
  cards,
  flopText,
  onFlop,
  solved,
  shownFlop,
  onSolved,
  onRandom,
  notice,
  children,
}: LibraryPickerProps) {
  const [sheet, setSheet] = useState<{ slot: number | null } | null>(null);
  const escape = useRef<() => boolean>(() => false);
  const close = () => setSheet(null);
  /** Opening a flop from the sheet closes the sheet. */
  const andClose = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => {
    close();
    action(...args);
  };

  return (
    <section aria-label="Choose a spot" className="explore-controls">
      <div className="explore-bar panel">
        <div className="explore-bar-group">
          <h2 className="eyebrow">Who raised</h2>
          <div role="group" aria-label="Who raised" className="explore-segments explore-segments-wrap">
            {matchups.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === matchup}
                onClick={() => onMatchup(id)}
                className="explore-segment focus-ring"
              >
                {raiserTitle(id)}
              </button>
            ))}
          </div>
          <p className="text-[0.8125rem] text-[var(--ink-muted)]">{matchupLine(matchup)}</p>
        </div>

        <div className="explore-bar-group explore-wide-only">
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
                  onClick={() => setSheet({ slot: i })}
                >
                  <span aria-hidden="true">{rank}</span>
                  <span aria-hidden="true">{symbol}</span>
                </button>
              );
            })}
          </div>
        </div>

        <FlopTextField value={flopText} onSubmit={onFlop} className="explore-bar-group explore-wide-only explore-field" />

        <div className="explore-bar-actions">
          <button type="button" className={`${BUTTON_BASE} explore-wide-only`} onClick={() => setSheet({ slot: null })}>
            Solved flops
          </button>
          <button type="button" className={`${BUTTON_BASE} explore-wide-only`} onClick={onRandom}>
            Random solved flop
          </button>
          <button type="button" className={`${BUTTON_BASE} btn-metal explore-narrow-only`} onClick={() => setSheet({ slot: null })}>
            Change flop
          </button>
        </div>
      </div>

      {/* Always mounted, so a screen reader hears the notice when it appears. */}
      <div role="status" aria-label="Flop notice" className={notice ? 'flop-notice' : 'sr-only'} data-level={notice?.level}>
        {notice?.level === 'strong' && (
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn-ink)]" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>
          {notice?.text}
          {notice?.detail && (
            <>
              {' '}
              <strong className="font-semibold">{notice.detail}</strong>
            </>
          )}
        </span>
      </div>

      {children}

      <Modal open={sheet !== null} onClose={close} title="Pick a flop" onEscape={() => escape.current()}>
        {sheet && (
          <FlopSheet
            cards={cards}
            initialSlot={sheet.slot}
            flopText={flopText}
            solved={solved}
            shownFlop={shownFlop}
            caption={matchupLine(matchup)}
            onApply={andClose(onFlop)}
            onSolved={andClose(onSolved)}
            onRandom={andClose(onRandom)}
            registerEscape={(handler) => {
              escape.current = handler;
            }}
          />
        )}
      </Modal>
    </section>
  );
}
