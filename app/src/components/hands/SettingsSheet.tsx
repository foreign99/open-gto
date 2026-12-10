import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { AnteType, HandKind } from '@schema/hand.types';
import type { EntrySetup } from '../../lib/hand-builder/entry';
import type { TableSize } from '../../lib/hand-builder/layout';
import '../../styles/hands.css';

interface SettingsSheetProps {
  setup: EntrySetup;
  /** True once an action is in: stacks, blinds and table size are then fixed. */
  locked: boolean;
  onApply: (setup: EntrySetup) => void;
  onClose: () => void;
}

const number = (text: string): number | null => {
  const clean = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 ? value : null;
};

/**
 * One place for table size, stacks, blinds, ante, straddle, played or built, date and stakes.
 * Applied together or not at all. After the first action only the kind, the date and the stakes
 * label can change.
 */
export function SettingsSheet({ setup, locked, onApply, onClose }: SettingsSheetProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<TableSize>(setup.tableSize);
  const [kind, setKind] = useState<HandKind>(setup.kind);
  const [stack, setStack] = useState(String(setup.stack));
  const [small, setSmall] = useState(String(setup.smallBlind));
  const [big, setBig] = useState(String(setup.bigBlind));
  const [anteType, setAnteType] = useState<AnteType>(setup.ante.type);
  const [ante, setAnte] = useState(String(setup.ante.amount || 1));
  const [straddle, setStraddle] = useState(setup.straddle ? String(setup.straddle.amount) : '');
  const [label, setLabel] = useState(setup.stakesLabel);
  const [date, setDate] = useState(setup.playedOn);
  const [error, setError] = useState('');

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('.hb-sheet-x')?.focus();
  }, []);

  const apply = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Pick a date.');
    if (locked) return onApply({ ...setup, kind, stakesLabel: label.trim().slice(0, 40), playedOn: date });
    const values = { stack: number(stack), small: number(small), big: number(big), ante: anteType === 'none' ? 0 : number(ante), straddle: straddle.trim() === '' ? 0 : number(straddle) };
    if (values.stack === null || values.small === null || values.big === null || values.ante === null || values.straddle === null) {
      return setError('Every amount needs a number above zero with at most two decimals.');
    }
    if (values.small > values.big) return setError('The small blind cannot be more than the big blind.');
    if (values.straddle > 0 && values.straddle <= values.big) return setError('A straddle must be more than the big blind.');
    onApply({
      ...setup,
      tableSize: size,
      kind,
      stack: values.stack,
      smallBlind: values.small,
      bigBlind: values.big,
      ante: { type: anteType, amount: values.ante },
      straddle: values.straddle > 0 ? { amount: values.straddle } : null,
      stakesLabel: label.trim().slice(0, 40),
      playedOn: date,
    });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Tab') {
      const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)') ?? [])];
      if (all.length === 0) return;
      if (event.shiftKey && document.activeElement === all[0]) {
        event.preventDefault();
        all[all.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === all[all.length - 1]) {
        event.preventDefault();
        all[0].focus();
      }
    }
  };

  const field = (name: string, text: string, value: string, set: (v: string) => void, extra: { numeric?: boolean; max?: number } = {}) => (
    <div className="hb-fieldrow">
      <label htmlFor={`${id}-${name}`} className="hb-lab">
        {text}
      </label>
      <input id={`${id}-${name}`} className="hb-field focus-ring" inputMode={extra.numeric === false ? undefined : 'decimal'} maxLength={extra.max} disabled={locked && name !== 'label'} value={value} onChange={(event) => set(event.target.value)} />
    </div>
  );

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape and the Tab trap for the dialog inside
    <div className="hb-dlg" onKeyDown={onKeyDown}>
      <button type="button" tabIndex={-1} aria-hidden="true" className="hb-scrim" onClick={onClose} />
      <div ref={box} className="hb-dlg-in" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
        <div className="hb-dlg-h">
          <h2 id={`${id}-t`}>Hand settings</h2>
          <button type="button" className="hb-sheet-x focus-ring" aria-label="Close" onClick={onClose}>
            <X className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
        <div className="hb-fieldrow" role="group" aria-labelledby={`${id}-size`}>
          <span className="hb-lab" id={`${id}-size`}>
            Table size
          </span>
          <div className="hb-seg">
            {([6, 9] as const).map((count) => (
              <button key={count} type="button" className="focus-ring" disabled={locked} aria-pressed={size === count} onClick={() => setSize(count)}>
                {`${count} players`}
              </button>
            ))}
          </div>
        </div>
        {locked && <p className="hb-small">Table size, stacks and blinds can change before the first action.</p>}
        {field('stack', 'Stack for everyone, in big blinds', stack, setStack)}
        {field('small', 'Small blind, in big blinds', small, setSmall)}
        {field('big', 'Big blind, in big blinds', big, setBig)}
        <div className="hb-fieldrow">
          <label htmlFor={`${id}-ante`} className="hb-lab">
            Ante
          </label>
          <select id={`${id}-ante`} className="hb-field focus-ring" disabled={locked} value={anteType} onChange={(event) => setAnteType(event.target.value as AnteType)}>
            <option value="none">None</option>
            <option value="every">Every player</option>
            <option value="bb">Big blind ante</option>
          </select>
        </div>
        {anteType !== 'none' && field('ante', 'Ante amount, in big blinds', ante, setAnte)}
        {field('straddle', 'Straddle under the gun, in big blinds (empty for none)', straddle, setStraddle)}
        <div className="hb-fieldrow" role="group" aria-labelledby={`${id}-kind`}>
          <span className="hb-lab" id={`${id}-kind`}>
            This hand
          </span>
          <div className="hb-seg">
            {(['played', 'built'] as const).map((value) => (
              <button key={value} type="button" className="focus-ring" aria-pressed={kind === value} onClick={() => setKind(value)}>
                {value === 'played' ? 'I played it' : 'I am building it'}
              </button>
            ))}
          </div>
        </div>
        {field('label', 'Stakes, for example 1/2 live', label, setLabel, { numeric: false, max: 40 })}
        <div className="hb-fieldrow">
          <label htmlFor={`${id}-date`} className="hb-lab">
            Played on
          </label>
          <input id={`${id}-date`} type="date" className="hb-field focus-ring" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <p className="hb-err is-bad" role="status">
          {error}
        </p>
        <button type="button" className="hb-btn btn-metal focus-ring" onClick={apply}>
          Use these
        </button>
      </div>
    </div>
  );
}
