import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { HAND_LIMITS } from '@schema/hand.types';
import { cardsLabel } from '../../lib/hand-builder/cards';
import { moneyText, type Namer } from '../../lib/hand-builder/describe';
import { type Entry } from '../../lib/hand-builder/entry';
import { type DisplayUnit, type Settlement } from '../../lib/hands';
import '../../styles/hands.css';

export const SUGGESTED_TAGS = ['bluff catch', 'hero call', 'big pot', 'ask a friend', 'review'] as const;

interface ShowdownProps {
  entry: Entry;
  displayUnit: DisplayUnit;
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

/** Left and Right move between the winner buttons. */
function onRowKey(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
  const at = all.indexOf(event.target as HTMLButtonElement);
  if (at < 0) return;
  event.preventDefault();
  all[(at + (event.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length].focus();
}

/**
 * Showdown: one question first, who won the pot. Under it, a quiet row for each opponent
 * whose cards were not shown: add them, or say they mucked.
 */
export function ShowdownPanel({ entry, displayUnit, heroSeat, contenders, settlement, namer, onAddCards, onMuck, onClear, onWinner }: ShowdownProps) {
  const who = (seat: number) => (seat === heroSeat ? 'You' : namer.long(seat));
  return (
    <div className="hb-view hb-end" data-view="end">
      {settlement?.pots.map((pot, index) => {
        if (pot.derived !== null) {
          return (
            <p key={index} className="hb-line">
              {`${potName(index)}, ${moneyText(pot.amount, displayUnit)}: ${pot.derived.map(who).join(' and ')} ${pot.derived.length > 1 ? 'split it' : 'wins'}.`}
            </p>
          );
        }
        const chosen = pot.stored;
        return (
          <div key={index} className="hb-winner">
            <h2 className="hb-end-q">{settlement.pots.length > 1 ? `Who won the ${potName(index).toLowerCase()}?` : 'Who won the pot?'}</h2>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys move between the buttons */}
            <div className="hb-winners" role="group" aria-label="Winner" onKeyDown={onRowKey}>
              {pot.eligible
                .filter((seat) => !entry.shown.some((item) => item.seat === seat && item.mucked))
                .map((seat) => (
                  <button key={seat} type="button" className="hb-btn btn-quiet focus-ring" data-win={seat} aria-pressed={chosen?.length === 1 && chosen[0] === seat} onClick={() => onWinner(index, [seat])}>
                    {who(seat)}
                  </button>
                ))}
              {pot.eligible.length > 1 && (
                <button type="button" className="hb-btn btn-quiet focus-ring" data-win="split" aria-pressed={chosen !== null && chosen.length > 1} onClick={() => onWinner(index, pot.eligible)}>
                  Split
                </button>
              )}
            </div>
          </div>
        );
      })}
      <div className="hb-opps">
        {contenders.map((seat) => {
          const shown = entry.shown.find((item) => item.seat === seat);
          const name = namer.long(seat);
          if (shown) {
            return (
              <p key={seat} className="hb-opp-l">
                {`${name}: ${shown.cards ? cardsLabel(shown.cards) : 'mucked'}`}{' '}
                <button type="button" className="hb-text focus-ring" onClick={() => onClear(seat)}>
                  {`Clear ${namer.short(seat)}`}
                </button>
              </p>
            );
          }
          return (
            <div key={seat} className="hb-opp-r">
              <span>{name}</span>
              <button type="button" className="hb-text focus-ring" onClick={() => onAddCards(seat)}>
                {`Add ${name}'s cards`}
              </button>
              <button type="button" className="hb-text focus-ring" onClick={() => onMuck(seat)}>
                {`${name} mucked`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface SaveDetails {
  title: string;
  notes: string;
  tags: readonly string[];
}

interface DoneProps {
  /** "Hand complete. You lost 11.1 BB." */
  result: string;
  /** The made-up title shown as the placeholder in the title field. */
  placeholder: string;
  playedOn: string;
  onPlayedOn: (date: string) => void;
  onSave: (details: SaveDetails) => void;
  /** Lets the screen save with Ctrl S, using what is typed here. */
  register: (save: (() => void) | null) => void;
  saving: boolean;
  error: string | null;
}

/**
 * The end of a hand: the result, then Save hand, then one collapsed row for a title, tags and a
 * note. The date is inside that row and defaults to today. Free text is only ever read back as text.
 */
export function DonePanel({ result, placeholder, playedOn, onPlayedOn, onSave, register, saving, error }: DoneProps) {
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
  const save = () => onSave({ title: title.trim(), notes, tags });
  useEffect(() => {
    register(save);
    return () => register(null);
  });
  const shown = [...SUGGESTED_TAGS, ...tags.filter((tag) => !(SUGGESTED_TAGS as readonly string[]).includes(tag))];
  return (
    <div className="hb-view hb-end" data-view="end">
      <p className="hb-done" role="status">
        {result}
      </p>
      <button type="button" className="hb-btn hb-save btn-metal focus-ring" data-save aria-keyshortcuts="Control+S" disabled={saving} onClick={save}>
        Save hand
      </button>
      {error && (
        <p className="hb-err is-bad" role="alert">
          {error}
        </p>
      )}
      <details className="hb-more">
        <summary className="focus-ring">Add a title, tags or a note</summary>
        <div className="hb-save">
          <label className="hb-lab" htmlFor={`${id}-title`}>
            Title
          </label>
          <input id={`${id}-title`} className="hb-field focus-ring" maxLength={HAND_LIMITS.title} value={title} placeholder={placeholder} onChange={(event) => setTitle(event.target.value)} />
          <div role="group" aria-label="Tags" className="hb-tagrow">
            <span className="hb-lab">Tags</span>
            {shown.map((tag) => (
              <button key={tag} type="button" className="hb-tag focus-ring" aria-pressed={tags.includes(tag)} onClick={() => toggle(tag)}>
                {tag}
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor={`${id}-tag`}>
            Add your own tag
          </label>
          <input
            id={`${id}-tag`}
            className="hb-field focus-ring"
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
          <label className="hb-lab" htmlFor={`${id}-note`}>
            Note
          </label>
          <textarea id={`${id}-note`} className="hb-field hb-note focus-ring" maxLength={HAND_LIMITS.notes} value={notes} onChange={(event) => setNotes(event.target.value)} />
          <label className="hb-lab" htmlFor={`${id}-date`}>
            Played on
          </label>
          <input id={`${id}-date`} type="date" className="hb-field focus-ring" value={playedOn} onChange={(event) => onPlayedOn(event.target.value)} />
        </div>
      </details>
    </div>
  );
}
