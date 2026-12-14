import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { AnteType, HandKind } from '@schema/hand.types';
import {
  convertSetupUnit,
  parsePositiveAmount,
  stackOf,
  validateStackValue,
  type EntrySetup,
} from '../../lib/hand-builder/entry';
import { layoutFor, type TableSize } from '../../lib/hand-builder/layout';
import { bbEquivalent, DISPLAY_UNITS, round2, unitWord, type DisplayUnit } from '../../lib/hands';
import '../../styles/hands.css';

interface SettingsSheetProps {
  setup: EntrySetup;
  /** True once an action is in: stacks, blinds, unit and table size are then fixed. */
  locked: boolean;
  onApply: (setup: EntrySetup) => void;
  onClose: () => void;
}

const UNIT_LABELS: Readonly<Record<DisplayUnit, string>> = {
  bb: 'Big blinds',
  chips: 'Chips',
  usd: '$',
};

function initialStackTexts(setup: EntrySetup, tableSize: TableSize): Record<number, string> {
  const out: Record<number, string> = {};
  for (const seat of layoutFor(tableSize).order) {
    out[seat] = String(stackOf(setup, seat));
  }
  return out;
}

/**
 * One place for table size, unit, blinds, per-seat stacks, ante, straddle, played or built,
 * date and stakes. Applied together or not at all. After the first action only the kind,
 * the date and the stakes label can change.
 */
export function SettingsSheet({ setup, locked, onApply, onClose }: SettingsSheetProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<TableSize>(setup.tableSize);
  const [unit, setUnit] = useState<DisplayUnit>(setup.unit);
  const [kind, setKind] = useState<HandKind>(setup.kind);
  const [small, setSmall] = useState(String(setup.smallBlind));
  const [big, setBig] = useState(String(setup.bigBlind));
  const [stackTexts, setStackTexts] = useState<Record<number, string>>(() => initialStackTexts(setup, setup.tableSize));
  const [allStack, setAllStack] = useState('');
  const [allBad, setAllBad] = useState(false);
  const [anteType, setAnteType] = useState<AnteType>(setup.ante.type);
  const [ante, setAnte] = useState(String(setup.ante.amount || 1));
  const [straddle, setStraddle] = useState(setup.straddle ? String(setup.straddle.amount) : '');
  const [label, setLabel] = useState(setup.stakesLabel);
  const [date, setDate] = useState(setup.playedOn);
  const [error, setError] = useState('');

  const layout = layoutFor(size);
  const parsedBB = parsePositiveAmount(big) ?? setup.bigBlind;
  const word = unitWord(unit);
  const showPrefix = unit === 'usd';

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('.hb-sheet-x')?.focus();
  }, []);

  const changeSize = (nextSize: TableSize) => {
    if (nextSize === size) return;
    const fallback = String(parsePositiveAmount(stackTexts[layout.order[0]] ?? '') ?? setup.stack);
    const next: Record<number, string> = {};
    for (const seat of layoutFor(nextSize).order) {
      next[seat] = stackTexts[seat] ?? fallback;
    }
    setSize(nextSize);
    setStackTexts(next);
    setError('');
  };

  const changeUnit = (nextUnit: DisplayUnit) => {
    if (nextUnit === unit) return;
    const currentStacks: Record<number, number> = {};
    for (const seat of layout.order) {
      const parsed = parsePositiveAmount(stackTexts[seat] ?? '');
      if (parsed !== null) currentStacks[seat] = parsed;
    }
    const parsedAnte = anteType !== 'none' ? parsePositiveAmount(ante) : null;
    const parsedStraddle = straddle.trim() !== '' ? parsePositiveAmount(straddle) : null;
    const parsedAll = allStack.trim() !== '' ? parsePositiveAmount(allStack) : null;
    const converted = convertSetupUnit(
      {
        ...setup,
        tableSize: size,
        unit,
        stack: parsedAll ?? setup.stack,
        stacks: currentStacks,
        smallBlind: parsePositiveAmount(small) ?? setup.smallBlind,
        bigBlind: parsedBB,
        ante: anteType === 'none' ? { type: 'none', amount: 0 } : { type: anteType, amount: parsedAnte ?? setup.ante.amount },
        straddle: parsedStraddle !== null ? { amount: parsedStraddle } : null,
      },
      nextUnit,
    );
    const nextStacks: Record<number, string> = {};
    for (const seat of layout.order) {
      nextStacks[seat] = converted.stacks[seat] !== undefined ? String(converted.stacks[seat]) : (stackTexts[seat] ?? String(converted.stack));
    }
    setUnit(nextUnit);
    setSmall(String(converted.smallBlind));
    setBig(String(converted.bigBlind));
    setStackTexts(nextStacks);
    if (anteType !== 'none' && parsedAnte !== null) setAnte(String(converted.ante.amount));
    if (parsedStraddle !== null && converted.straddle) setStraddle(String(converted.straddle.amount));
    if (parsedAll !== null) setAllStack(String(converted.stack));
    setAllBad(false);
    setError('');
  };

  const updateSeatStack = (seat: number, value: string) => {
    setStackTexts((now) => ({ ...now, [seat]: value }));
    const check = validateStackValue(parsePositiveAmount(value), parsedBB);
    setError(check.ok ? '' : check.message);
  };

  const applyAllStacks = () => {
    const check = validateStackValue(parsePositiveAmount(allStack), parsedBB);
    if (!check.ok) {
      setAllBad(true);
      setError(check.message);
      return;
    }
    const next: Record<number, string> = {};
    for (const seat of layout.order) next[seat] = String(check.value);
    setStackTexts(next);
    setAllBad(false);
    setError('');
  };

  const apply = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Pick a date.');
    if (locked) return onApply({ ...setup, kind, stakesLabel: label.trim().slice(0, 40), playedOn: date });

    const sbVal = parsePositiveAmount(small);
    const bbVal = parsePositiveAmount(big);
    const anteVal = anteType === 'none' ? 0 : parsePositiveAmount(ante);
    const straddleVal = straddle.trim() === '' ? 0 : parsePositiveAmount(straddle);
    if (sbVal === null || bbVal === null || anteVal === null || straddleVal === null) {
      return setError('Every blind, ante and straddle needs a number above zero with at most two decimals.');
    }
    if (sbVal > bbVal) return setError('The small blind cannot be more than the big blind.');
    if (straddleVal > 0 && straddleVal <= bbVal) return setError('A straddle must be more than the big blind.');

    const nextStacks: Record<number, number> = {};
    for (const seat of layout.order) {
      const check = validateStackValue(parsePositiveAmount(stackTexts[seat] ?? ''), bbVal);
      if (!check.ok) return setError(check.message);
      nextStacks[seat] = check.value;
    }

    const firstStack = nextStacks[layout.order[0]] ?? setup.stack;
    onApply({
      ...setup,
      tableSize: size,
      unit,
      kind,
      stack: firstStack,
      stacks: nextStacks,
      smallBlind: sbVal,
      bigBlind: bbVal,
      ante: { type: anteType, amount: anteVal },
      straddle: straddleVal > 0 ? { amount: straddleVal } : null,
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

  const amountInput = (
    inputId: string,
    value: string,
    onChange: (v: string) => void,
    extra: { ariaLabel?: string; placeholder?: string; invalid?: boolean; disabled?: boolean } = {},
  ) => (
    <div className={`hb-prefix-wrap${showPrefix ? ' has-pre' : ''}`}>
      {showPrefix && (
        <span className="hb-prefix" aria-hidden="true">
          $
        </span>
      )}
      <input
        id={inputId}
        className={`hb-field focus-ring${extra.invalid ? ' is-bad' : ''}`}
        inputMode="decimal"
        autoComplete="off"
        placeholder={extra.placeholder}
        aria-label={extra.ariaLabel}
        aria-invalid={extra.invalid ? true : undefined}
        disabled={extra.disabled ?? locked}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  const allPlaceholder = unit === 'bb' ? '100' : String(round2(100 * parsedBB));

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
              <button key={count} type="button" className="focus-ring" disabled={locked} aria-pressed={size === count} onClick={() => changeSize(count)}>
                {`${count} players`}
              </button>
            ))}
          </div>
        </div>

        <div className="hb-fieldrow" role="group" aria-labelledby={`${id}-unit`}>
          <span className="hb-lab" id={`${id}-unit`}>
            Amounts in
          </span>
          <div className="hb-seg">
            {DISPLAY_UNITS.map((item) => (
              <button key={item} type="button" className="focus-ring" disabled={locked} aria-pressed={unit === item} onClick={() => changeUnit(item)}>
                {UNIT_LABELS[item]}
              </button>
            ))}
          </div>
        </div>

        {locked && <p className="hb-small">Table size, unit, stacks and blinds can change before the first action.</p>}

        <div className="hb-row2">
          <div className="hb-fieldrow">
            <label htmlFor={`${id}-small`} className="hb-lab">
              Small blind
            </label>
            {amountInput(`${id}-small`, small, setSmall, { invalid: !locked && parsePositiveAmount(small) === null })}
          </div>
          <div className="hb-fieldrow">
            <label htmlFor={`${id}-big`} className="hb-lab">
              Big blind
            </label>
            {amountInput(`${id}-big`, big, setBig, { invalid: !locked && parsePositiveAmount(big) === null })}
          </div>
        </div>

        <div className="hb-rule" aria-hidden="true" />

        <div className="hb-fieldrow">
          <span className="hb-lab">{`Stack at each seat, in ${word}`}</span>
          <div className="hb-stacks">
            {layout.order.map((seat) => {
              const pos = layout.names[seat];
              const raw = stackTexts[seat] ?? '';
              const parsed = parsePositiveAmount(raw);
              const check = validateStackValue(parsed, parsedBB);
              const isHero = setup.heroSeat === seat && size === setup.tableSize;
              const eq = unit === 'bb' || parsed === null ? '' : bbEquivalent(parsed, parsedBB);
              return (
                <div key={seat} className={`hb-srow${unit === 'bb' ? ' is-bb' : ''}`}>
                  <label className="hb-srow-nm" htmlFor={`${id}-seat-${seat}`}>
                    {pos}
                    {isHero && <em>You</em>}
                  </label>
                  {amountInput(`${id}-seat-${seat}`, raw, (val) => updateSeatStack(seat, val), {
                    ariaLabel: `${pos} stack in ${word}`,
                    invalid: !locked && !check.ok,
                  })}
                  {unit !== 'bb' && <span className="hb-srow-eq">{eq}</span>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="hb-allrow">
          <div className="hb-fieldrow">
            <label htmlFor={`${id}-all`} className="hb-lab">
              Same stack for everyone
            </label>
            {amountInput(
              `${id}-all`,
              allStack,
              (val) => {
                setAllStack(val);
                setAllBad(false);
              },
              { placeholder: allPlaceholder, invalid: allBad },
            )}
          </div>
          <button type="button" className="hb-btn btn-quiet focus-ring" disabled={locked} onClick={applyAllStacks}>
            Set all
          </button>
        </div>

        <div className="hb-rule" aria-hidden="true" />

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
        {anteType !== 'none' && (
          <div className="hb-fieldrow">
            <label htmlFor={`${id}-ante-amt`} className="hb-lab">{`Ante amount, in ${word}`}</label>
            {amountInput(`${id}-ante-amt`, ante, setAnte, { invalid: !locked && parsePositiveAmount(ante) === null })}
          </div>
        )}
        <div className="hb-fieldrow">
          <label htmlFor={`${id}-straddle`} className="hb-lab">{`Straddle under the gun, in ${word} (empty for none)`}</label>
          {amountInput(`${id}-straddle`, straddle, setStraddle, { invalid: !locked && straddle.trim() !== '' && parsePositiveAmount(straddle) === null })}
        </div>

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

        <div className="hb-fieldrow">
          <label htmlFor={`${id}-label`} className="hb-lab">
            Stakes, for example 1/2 live
          </label>
          <input id={`${id}-label`} className="hb-field focus-ring" maxLength={40} value={label} onChange={(event) => setLabel(event.target.value)} />
        </div>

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
