import type { KeyboardEvent } from 'react';
import type { Preset, AmountUnit } from '../../lib/hand-builder/presets';
import { unitShort, unitWord, type DisplayUnit } from '../../lib/hands';
import '../../styles/hands.css';

export type MainAction = 'check' | 'call';

export interface SkipChip {
  seat: number;
  /** "BTN (you)". */
  text: string;
}

interface ActionPanelProps {
  phone: boolean;
  canFold: boolean;
  main: MainAction;
  /** "Check" or "Call 2". */
  mainText: string;
  /** "Bet" or "Raise to". */
  caption: string;
  /** Whether a bet or a raise is allowed at all. */
  canRaise: boolean;
  /** Up to six, in their fixed order. */
  presets: readonly Preset[];
  lastKey: string | null;
  amountText: string;
  unit: AmountUnit;
  displayUnit: DisplayUnit;
  /** "Raise to 8 BB", "All-in for $195", or "Raise to". */
  confirmText: string;
  confirmOk: boolean;
  /** The reserved line: an error, or the range when the field is empty. */
  line: string;
  lineIsError: boolean;
  allInText: string;
  chips: readonly SkipChip[];
  onFold: () => void;
  onMain: () => void;
  onPreset: (preset: Preset) => void;
  onAmountText: (text: string) => void;
  onUnit: (unit: AmountUnit) => void;
  onAllInField: () => void;
  onAllInNow: () => void;
  onConfirm: () => void;
  onOther: () => void;
  onClearAmount: () => void;
  onSkip: (seat: number) => void;
}

const SLOTS = 6;

/**
 * The action state of the panel. Every row is always here, in the same place and at the same
 * size: when something is not allowed it is disabled or left blank, never removed.
 */
export function ActionPanel(p: ActionPanelProps) {
  const onPresetKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const row = event.currentTarget.parentElement;
    const all = [...(row?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const at = all.indexOf(event.currentTarget);
    if (at < 0) return;
    event.preventDefault();
    all[(at + (event.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length].focus();
  };
  const slots = Array.from({ length: SLOTS }, (_, k) => (p.canRaise ? (p.presets[k] ?? null) : null));
  return (
    <div className="hb-view hb-action" data-view="action">
      <div className="hb-main">
        <button type="button" className="hb-act hb-act-fold btn-quiet focus-ring" data-act="fold" aria-keyshortcuts="F" disabled={!p.canFold} onClick={p.onFold}>
          <span>Fold</span>
          <kbd className="keycap" aria-hidden="true">
            F
          </kbd>
        </button>
        <button type="button" className="hb-act hb-act-call focus-ring" data-act="main" data-main-act={p.main} aria-keyshortcuts={p.main === 'check' ? 'X' : 'C'} onClick={p.onMain}>
          <span>{p.mainText}</span>
          <kbd className="keycap" aria-hidden="true">
            {p.main === 'check' ? 'X' : 'C'}
          </kbd>
        </button>
      </div>
      <div className="hb-sizes">
        <p className="hb-cap">{p.caption}</p>
        <div className="hb-presets" role="group" aria-label="Sizes" data-testid="presets">
          {slots.map((preset, k) => (
            <button
              // The slot number is the key: the six buttons never move, only their text changes.
              key={k}
              type="button"
              className={`hb-pre focus-ring${preset ? '' : p.canRaise || k >= 4 ? ' is-empty' : ''}`}
              data-preset={preset?.key}
              data-last={preset && preset.key === p.lastKey ? true : undefined}
              disabled={!preset}
              aria-label={preset ? `${preset.name}${preset.key === p.lastKey ? ', used last time' : ''}` : undefined}
              aria-hidden={preset ? undefined : true}
              onClick={() => preset && p.onPreset(preset)}
              onKeyDown={onPresetKey}
            >
              <b>{preset ? preset.label : '\u00a0'}</b>
              <span>{preset && preset.label !== preset.amount ? preset.amount : '\u00a0'}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="hb-amt">
        {p.phone ? (
          <div className="hb-amt-p">
            <button
              type="button"
              className="hb-btn btn-quiet focus-ring"
              disabled={!p.canRaise}
              aria-label={p.canRaise ? `All-in, ${p.displayUnit === 'usd' ? p.allInText : `${p.allInText} ${unitWord(p.displayUnit)}`}` : undefined}
              onClick={p.onAllInNow}
            >
              {`All-in ${p.allInText}`}
            </button>
            <button type="button" className="hb-btn btn-quiet focus-ring" data-other disabled={!p.canRaise} onClick={p.onOther}>
              Other amount
            </button>
          </div>
        ) : (
          <div className="hb-amt-d">
            <div className="hb-amt-line">
              <input
                className="hb-amt-in focus-ring"
                data-amt
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Other amount"
                aria-label="Other amount"
                aria-describedby="hb-line"
                aria-invalid={p.lineIsError ? true : undefined}
                disabled={!p.canRaise}
                value={p.amountText}
                onChange={(event) => p.onAmountText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    p.onConfirm();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    p.onClearAmount();
                  }
                }}
              />
              <div className="hb-unit" role="group" aria-label="Unit">
                {(['bb', 'pct'] as const).map((unit) => (
                  <button key={unit} type="button" className="focus-ring" disabled={!p.canRaise} aria-pressed={p.unit === unit} onClick={() => p.onUnit(unit)}>
                    {unit === 'bb' ? unitShort(p.displayUnit) : '% pot'}
                  </button>
                ))}
              </div>
            </div>
            <div className="hb-amt-line">
              <button type="button" className="hb-btn btn-quiet focus-ring" data-allin aria-keyshortcuts="A" disabled={!p.canRaise} onClick={p.onAllInField}>
                All-in
              </button>
              <button type="button" className="hb-btn btn-metal focus-ring" data-confirm disabled={!p.canRaise || !p.confirmOk} onClick={p.onConfirm}>
                {p.confirmText}
              </button>
            </div>
          </div>
        )}
      </div>
      <p className={`hb-err${p.lineIsError ? ' is-bad' : ''}`} id="hb-line" aria-live="polite">
        {p.line}
      </p>
      <div className="hb-skip">
        <span className="hb-skip-l" id="hb-skip-l">
          Skip to
        </span>
        <div className="hb-chips" role="group" aria-labelledby="hb-skip-l">
          {p.chips.length === 0 && <span className="hb-skip-none">Nothing to skip to</span>}
          {p.chips.map((chip) => (
            <button key={chip.seat} type="button" className="hb-chip focus-ring" data-skipto={chip.seat} onClick={() => p.onSkip(chip.seat)}>
              <span className="sr-only">Skip to </span>
              {chip.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
