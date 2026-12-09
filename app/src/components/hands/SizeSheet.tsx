import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { bb } from '../../lib/hand-builder/describe';
import { isTextEntry } from '../../lib/hand-builder/keys';
import { checkAmount, parseAmount, type Preset, type SizeSpot } from '../../lib/hand-builder/presets';
import { formatHundredths } from '../../lib/hands';
import '../../styles/hands.css';

export interface SizeChoice {
  to: number;
  allIn: boolean;
  /** The preset key when a preset was used, so it can be remembered. */
  presetKey: string | null;
}

interface SizeSheetProps {
  /** "Button: raise to". */
  title: string;
  spot: SizeSpot;
  presets: readonly Preset[];
  /** The preset used last time in this spot: outlined, never moved. */
  lastKey: string | null;
  /** "Pot 1.5 BB. 100 BB behind." */
  context: string;
  onChoose: (choice: SizeChoice) => void;
  onCancel: () => void;
}

/**
 * Opens in place of the action bar when the player bets or raises. A preset confirms in one
 * tap. A typed amount needs the field and Confirm. Digits 1 to 6 pick a preset unless the
 * amount field has focus.
 */
export function SizeSheet({ title, spot, presets, lastKey, context, onChoose, onCancel }: SizeSheetProps) {
  const [text, setText] = useState('');
  const fieldId = useId();
  const errorId = useId();
  const firstPreset = useRef<HTMLButtonElement>(null);
  const verb = spot.kind === 'bet' ? 'Bet' : 'Raise to';

  useEffect(() => {
    firstPreset.current?.focus();
  }, []);

  const typed = text.trim() === '' ? null : checkAmount(spot, parseAmount(text));
  const message = typed && !typed.ok ? typed.message : null;

  const choose = (preset: Preset) => onChoose({ to: preset.to, allIn: preset.allIn, presetKey: preset.key });
  const confirm = () => {
    if (typed?.ok) onChoose({ to: typed.to, allIn: typed.allIn, presetKey: null });
  };

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (isTextEntry(event.target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const index = '123456'.indexOf(event.key);
      if (event.key.length === 1 && index >= 0 && presets[index]) {
        event.preventDefault();
        onChoose({ to: presets[index].to, allIn: presets[index].allIn, presetKey: presets[index].key });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [presets, onChoose, onCancel]);

  const onFieldKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      confirm();
    }
  };

  const confirmText = typed?.ok
    ? typed.allIn
      ? `All-in for ${bb(typed.to)}`
      : `${verb} ${bb(typed.to)}`
    : `${verb} an amount`;

  return (
    <div className="hand-size" role="group" aria-label={title}>
      <div className="hand-size-head">
        <h2 className="hand-size-title">{title}</h2>
        <button type="button" className="hand-link focus-ring" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="hand-size-context font-num">{context}</p>
      <div className="hand-presets">
        {presets.map((preset, index) => (
          <button
            key={preset.key}
            ref={index === 0 ? firstPreset : undefined}
            type="button"
            className="hand-preset focus-ring"
            data-last={preset.key === lastKey || undefined}
            aria-label={preset.name}
            aria-keyshortcuts={String(index + 1)}
            onClick={() => choose(preset)}
          >
            <span className="hand-preset-label">{preset.label}</span>
            <span className="hand-preset-amount font-num">{preset.label === preset.amount ? '' : preset.amount}</span>
          </button>
        ))}
      </div>
      <div className="hand-size-field">
        <label htmlFor={fieldId} className="hand-field-label">
          Or type an amount in BB
        </label>
        <div className="hand-size-row">
          <input
            id={fieldId}
            className="hand-input focus-ring font-num"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? errorId : undefined}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onFieldKey}
          />
          <button type="button" className="hand-chip focus-ring" onClick={() => setText(formatHundredths(spot.minTo))}>
            Min
          </button>
          <button type="button" className="hand-chip focus-ring" onClick={() => setText(formatHundredths(spot.maxTo))}>
            All-in
          </button>
        </div>
        <p id={errorId} className="hand-error" role="status">
          {message ?? ''}
        </p>
        <button type="button" className="hand-confirm btn-metal focus-ring" disabled={!typed?.ok} onClick={confirm}>
          {confirmText}
        </button>
      </div>
    </div>
  );
}
