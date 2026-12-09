import { useId, useState } from 'react';
import type { AnteType } from '@schema/hand.types';
import type { EntrySetup } from '../../lib/hand-builder/entry';
import { cardsLabel, faceOf } from '../../lib/hand-builder/cards';
import type { TableSize } from '../../lib/hand-builder/layout';
import { cardName, PlayingCard } from '../drill/PlayingCard';
import { TableSizeSwitch } from '../table/TableSizeSwitch';
import { CardPicker } from './CardPicker';
import '../../styles/hands.css';

interface SetupPanelProps {
  setup: EntrySetup;
  onChange: (setup: EntrySetup) => void;
  /** 0 or 1 while that card is being picked, null when neither is. */
  slot: 0 | 1 | null;
  onSlot: (slot: 0 | 1) => void;
  onPickCard: (card: string) => void;
  ready: boolean;
  onStart: () => void;
}

function blindsLine(setup: EntrySetup): string {
  const ante = setup.ante.type === 'none' ? 'No ante' : setup.ante.type === 'every' ? `Ante ${setup.ante.amount} from everyone` : `Big blind ante ${setup.ante.amount}`;
  const straddle = setup.straddle ? `Straddle ${setup.straddle.amount}` : 'No straddle';
  return `Blinds ${setup.smallBlind} / ${setup.bigBlind} BB. ${ante}. ${straddle}.`;
}

/** The setup: table size, the hero's cards, stacks and blinds, and whether the hand was played. */
export function SetupPanel({ setup, onChange, slot, onSlot, onPickCard, ready, onStart }: SetupPanelProps) {
  const [editing, setEditing] = useState(false);
  const used = new Set(setup.heroCards.filter((card): card is string => card !== null));
  return (
    <div className="hand-setup">
      <TableSizeSwitch
        name="hand-table-size"
        format={setup.tableSize === 9 ? '9max' : '6max'}
        onChange={(format) => onChange({ ...setup, tableSize: (format === '9max' ? 9 : 6) as TableSize, heroSeat: null })}
      />
      <section aria-labelledby="hand-cards-h" className="hand-section">
        <h2 id="hand-cards-h" className="eyebrow">
          Your cards
        </h2>
        <div className="hand-slots">
          {([0, 1] as const).map((index) => {
            const card = setup.heroCards[index];
            const label = card ? `Your ${index === 0 ? 'first' : 'second'} card: ${cardName(faceOf(card))}. Change it.` : `Your ${index === 0 ? 'first' : 'second'} card, empty. Pick it from the grid.`;
            return (
              <button
                key={index}
                type="button"
                className="hand-slot focus-ring"
                data-current={slot === index || undefined}
                data-empty={card === null || undefined}
                aria-label={label}
                onClick={() => onSlot(index)}
              >
                {card && <PlayingCard face={faceOf(card)} />}
              </button>
            );
          })}
          <p className="hand-muted hand-slot-text" aria-live="polite">
            {setup.heroCards[0] && setup.heroCards[1] ? cardsLabel([setup.heroCards[0], setup.heroCards[1]]) : ''}
          </p>
        </div>
        {slot !== null && <CardPicker label="Pick a card" used={used} onPick={onPickCard} />}
      </section>
      <section className="hand-section hand-lines" aria-label="Stacks and blinds">
        <div className="hand-line">
          <span>{`Everyone ${setup.stack} BB`}</span>
          <button type="button" className="hand-link focus-ring" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            Edit
          </button>
        </div>
        <div className="hand-line">
          <span>{blindsLine(setup)}</span>
          <button type="button" className="hand-link focus-ring" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            Edit
          </button>
        </div>
        {editing && <SetupEditor setup={setup} onApply={(next) => (onChange(next), setEditing(false))} onCancel={() => setEditing(false)} />}
      </section>
      <fieldset className="hand-section hand-kind">
        <legend className="eyebrow">This hand</legend>
        <div className="segments">
          {(['played', 'built'] as const).map((kind) => (
            <label key={kind} className="segment">
              <input type="radio" name="hand-kind" value={kind} checked={setup.kind === kind} onChange={() => onChange({ ...setup, kind })} />
              <span>{kind === 'played' ? 'I played it' : 'I am building it'}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="hand-start">
        {!ready && <p className="hand-muted">Pick your seat and both cards first.</p>}
        <button type="button" className="hand-confirm btn-metal focus-ring" disabled={!ready} onClick={onStart}>
          Start the action
        </button>
      </div>
    </div>
  );
}

interface EditorProps {
  setup: EntrySetup;
  onApply: (setup: EntrySetup) => void;
  onCancel: () => void;
}

const number = (text: string): number | null => {
  const clean = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 ? value : null;
};

/** The blinds, stacks, ante, straddle, stakes label and date. Applied together, or not at all. */
function SetupEditor({ setup, onApply, onCancel }: EditorProps) {
  const id = useId();
  const [stack, setStack] = useState(String(setup.stack));
  const [small, setSmall] = useState(String(setup.smallBlind));
  const [big, setBig] = useState(String(setup.bigBlind));
  const [anteType, setAnteType] = useState<AnteType>(setup.ante.type);
  const [ante, setAnte] = useState(String(setup.ante.amount || 1));
  const [straddle, setStraddle] = useState(setup.straddle ? String(setup.straddle.amount) : '');
  const [label, setLabel] = useState(setup.stakesLabel);
  const [date, setDate] = useState(setup.playedOn);
  const [error, setError] = useState('');

  const apply = () => {
    const values = { stack: number(stack), small: number(small), big: number(big), ante: anteType === 'none' ? 0 : number(ante), straddle: straddle.trim() === '' ? 0 : number(straddle) };
    if (values.stack === null || values.small === null || values.big === null || values.ante === null || values.straddle === null) {
      return setError('Every amount needs a number above zero with at most two decimals.');
    }
    if (values.small > values.big) return setError('The small blind cannot be more than the big blind.');
    if (values.straddle > 0 && values.straddle <= values.big) return setError('A straddle must be more than the big blind.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Pick a date.');
    onApply({
      ...setup,
      stack: values.stack,
      smallBlind: values.small,
      bigBlind: values.big,
      ante: { type: anteType, amount: values.ante },
      straddle: values.straddle > 0 ? { amount: values.straddle } : null,
      stakesLabel: label.trim().slice(0, 40),
      playedOn: date,
    });
  };

  const field = (name: string, text: string, value: string, set: (v: string) => void, extra: { numeric?: boolean; max?: number } = {}) => (
    <div className="hand-field">
      <label htmlFor={`${id}-${name}`} className="hand-field-label">
        {text}
      </label>
      <input
        id={`${id}-${name}`}
        className="hand-input focus-ring font-num"
        inputMode={extra.numeric === false ? undefined : 'decimal'}
        maxLength={extra.max}
        value={value}
        onChange={(event) => set(event.target.value)}
      />
    </div>
  );

  return (
    <div className="hand-editor" role="group" aria-label="Stacks, blinds and more">
      {field('stack', 'Stack for everyone, in BB', stack, setStack)}
      {field('small', 'Small blind, in BB', small, setSmall)}
      {field('big', 'Big blind, in BB', big, setBig)}
      <div className="hand-field">
        <label htmlFor={`${id}-ante`} className="hand-field-label">
          Ante
        </label>
        <select id={`${id}-ante`} className="hand-input focus-ring" value={anteType} onChange={(event) => setAnteType(event.target.value as AnteType)}>
          <option value="none">None</option>
          <option value="every">Every player</option>
          <option value="bb">Big blind ante</option>
        </select>
      </div>
      {anteType !== 'none' && field('ante', 'Ante amount, in BB', ante, setAnte)}
      {field('straddle', 'Straddle under the gun, in BB (leave empty for none)', straddle, setStraddle)}
      {field('label', 'Stakes label, for example 1/2 live', label, setLabel, { numeric: false, max: 40 })}
      <div className="hand-field">
        <label htmlFor={`${id}-date`} className="hand-field-label">
          Played on
        </label>
        <input id={`${id}-date`} type="date" className="hand-input focus-ring" value={date} onChange={(event) => setDate(event.target.value)} />
      </div>
      <p className="hand-error" role="status">
        {error}
      </p>
      <div className="hand-row">
        <button type="button" className="hand-chip hand-chip-main btn-metal focus-ring" onClick={apply}>
          Use these
        </button>
        <button type="button" className="hand-chip focus-ring" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
