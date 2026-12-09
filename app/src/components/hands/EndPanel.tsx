import { useId, useState } from 'react';
import { HAND_LIMITS } from '@schema/hand.types';
import { cardsLabel } from '../../lib/hand-builder/cards';
import { bb, type Namer } from '../../lib/hand-builder/describe';
import { type Entry } from '../../lib/hand-builder/entry';
import { type Settlement } from '../../lib/hands';
import '../../styles/hands.css';

export const SUGGESTED_TAGS = ['bluff catch', 'hero call', 'big pot', 'ask a friend', 'review'] as const;

interface ShowdownProps {
  entry: Entry;
  heroSeat: number;
  /** Opponents still in the hand. */
  contenders: readonly number[];
  settlement: Settlement | null;
  namer: Namer;
  onAddCards: (seat: number) => void;
  onMuck: (seat: number) => void;
  onClear: (seat: number) => void;
  onWinner: (pot: number, seats: readonly number[]) => void;
}

const potName = (index: number): string => (index === 0 ? 'Main pot' : `Side pot ${index}`);

/** Showdown: who showed what, and who won each pot the cards cannot decide. */
export function ShowdownPanel({ entry, heroSeat, contenders, settlement, namer, onAddCards, onMuck, onClear, onWinner }: ShowdownProps) {
  const who = (seat: number) => (seat === heroSeat ? 'You' : namer.long(seat));
  return (
    <section className="hand-section" aria-labelledby="hand-showdown-h">
      <h2 id="hand-showdown-h" className="hand-panel-title">
        Showdown
      </h2>
      <ul className="hand-showdown-rows">
        {contenders.map((seat) => {
          const shown = entry.shown.find((item) => item.seat === seat);
          return (
            <li key={seat} className="hand-showdown-row">
              <span>
                {namer.long(seat)}: {shown?.cards ? cardsLabel(shown.cards) : shown?.mucked ? 'Mucked' : 'Cards not shown'}
              </span>
              <span className="hand-row">
                {shown ? (
                  <button type="button" className="hand-chip focus-ring" onClick={() => onClear(seat)}>
                    {`Clear ${namer.short(seat)}`}
                  </button>
                ) : (
                  <>
                    <button type="button" className="hand-chip focus-ring" onClick={() => onAddCards(seat)}>
                      {`Add cards for ${namer.long(seat).toLowerCase()}`}
                    </button>
                    <button type="button" className="hand-chip focus-ring" onClick={() => onMuck(seat)}>
                      {`${namer.long(seat)} mucked`}
                    </button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {settlement?.pots.map((pot, index) => {
        if (pot.derived !== null) {
          return (
            <p key={index} className="hand-says">
              {`${potName(index)}, ${bb(pot.amount)}: ${pot.derived.map(who).join(' and ')} ${pot.derived.length > 1 ? 'split it' : 'wins'}.`}
            </p>
          );
        }
        const chosen = pot.stored;
        return (
          <fieldset key={index} className="hand-winner">
            <legend className="hand-field-label">{`Who won the ${potName(index).toLowerCase()}?`}</legend>
            <div className="hand-row">
              {pot.eligible
                .filter((seat) => !entry.shown.some((item) => item.seat === seat && item.mucked))
                .map((seat) => (
                  <button
                    key={seat}
                    type="button"
                    className="hand-chip hand-chip-wide focus-ring"
                    aria-pressed={chosen?.length === 1 && chosen[0] === seat}
                    onClick={() => onWinner(index, [seat])}
                  >
                    {who(seat)}
                  </button>
                ))}
              {pot.eligible.length > 1 && (
                <button
                  type="button"
                  className="hand-chip hand-chip-wide focus-ring"
                  aria-pressed={chosen !== null && chosen.length > 1}
                  onClick={() => onWinner(index, pot.eligible)}
                >
                  Split
                </button>
              )}
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}

export interface SaveDetails {
  title: string;
  notes: string;
  tags: readonly string[];
}

interface SaveBlockProps {
  /** The made-up title shown as the placeholder. */
  placeholder: string;
  playedOn: string;
  onPlayedOn: (date: string) => void;
  onSave: (details: SaveDetails) => void;
  saving: boolean;
  error: string | null;
}

/** Title, tags, note and date, then "Save hand". Free text is only ever read back as text. */
export function SaveBlock({ placeholder, playedOn, onPlayedOn, onSave, saving, error }: SaveBlockProps) {
  const id = useId();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const toggle = (tag: string) => setTags((now) => (now.includes(tag) ? now.filter((t) => t !== tag) : now.length < HAND_LIMITS.tags ? [...now, tag] : now));
  const addCustom = () => {
    const tag = custom.trim().slice(0, HAND_LIMITS.tagLength);
    if (tag && !tags.includes(tag)) toggle(tag);
    setCustom('');
  };
  const shown = [...SUGGESTED_TAGS, ...tags.filter((tag) => !(SUGGESTED_TAGS as readonly string[]).includes(tag))];
  return (
    <section className="hand-section hand-save" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="hand-panel-title">
        Save this hand
      </h2>
      <div className="hand-field">
        <label htmlFor={`${id}-title`} className="hand-field-label">
          Title
        </label>
        <input
          id={`${id}-title`}
          className="hand-input focus-ring"
          maxLength={HAND_LIMITS.title}
          value={title}
          placeholder={placeholder}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="hand-field" role="group" aria-label="Tags">
        <span className="hand-field-label">Tags</span>
        <div className="hand-row hand-tags">
          {shown.map((tag) => (
            <button key={tag} type="button" className="hand-chip focus-ring" aria-pressed={tags.includes(tag)} onClick={() => toggle(tag)}>
              {tag}
            </button>
          ))}
        </div>
        <div className="hand-row">
          <label htmlFor={`${id}-tag`} className="sr-only">
            Add your own tag
          </label>
          <input
            id={`${id}-tag`}
            className="hand-input focus-ring"
            maxLength={HAND_LIMITS.tagLength}
            value={custom}
            placeholder="Add your own tag, then press Enter"
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addCustom();
              }
            }}
          />
        </div>
      </div>
      <div className="hand-field">
        <label htmlFor={`${id}-note`} className="hand-field-label">
          Note
        </label>
        <textarea id={`${id}-note`} className="hand-input hand-note focus-ring" maxLength={HAND_LIMITS.notes} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </div>
      <div className="hand-field">
        <label htmlFor={`${id}-date`} className="hand-field-label">
          Played on
        </label>
        <input id={`${id}-date`} type="date" className="hand-input focus-ring" value={playedOn} onChange={(event) => onPlayedOn(event.target.value)} />
      </div>
      {error && (
        <p className="hand-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="hand-confirm btn-metal focus-ring" disabled={saving} onClick={() => onSave({ title: title.trim(), notes, tags })}>
        Save hand
      </button>
    </section>
  );
}
