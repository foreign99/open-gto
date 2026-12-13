import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { AmountUnit } from '../../lib/hand-builder/presets';
import { unitShort, type DisplayUnit } from '../../lib/hands';
import { reducedMotion } from './table-engine';
import '../../styles/hands.css';

interface AmountSheetProps {
  text: string;
  unit: AmountUnit;
  displayUnit: DisplayUnit;
  confirmText: string;
  confirmOk: boolean;
  /** The smallest amount, or the reason the typed one is not allowed. */
  hint: string;
  onKey: (key: string) => void;
  onUnit: (unit: AmountUnit) => void;
  onConfirm: () => void;
  onClose: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'] as const;

/**
 * The phone's way to type an amount: a sheet over the action dock only, so the table stays in
 * view, with a keypad of its own so the system keyboard never opens.
 */
export function AmountSheet({ text, unit, displayUnit, confirmText, confirmOk, hint, onKey, onUnit, onConfirm, onClose }: AmountSheetProps) {
  const body = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);

  useEffect(() => {
    if (!reducedMotion()) {
      body.current?.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      scrim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
    }
    body.current?.querySelector<HTMLElement>('[data-key="5"]')?.focus();
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (reducedMotion() || !body.current) return onClose();
    const a = body.current.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 140, easing: 'cubic-bezier(0.4, 0, 1, 1)' });
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'linear' });
    a.onfinish = onClose;
  };

  // Escape closes; the keyboard keeps working as an amount.
  useEffect(() => {
    const onDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        const all = [...(body.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
        if (all.length === 0) return;
        const first = all[0];
        const last = all[all.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onDown);
    return () => document.removeEventListener('keydown', onDown);
  });

  return (
    <div className="hb-sheet">
      <button ref={scrim} type="button" tabIndex={-1} aria-hidden="true" className="hb-scrim" onClick={close} />
      <div ref={body} className="hb-sheet-body" role="dialog" aria-modal="true" aria-label="Other amount">
        <div className="hb-sheet-top">
          <output className="hb-sheet-val" aria-live="polite">
            {text === '' ? (displayUnit === 'usd' && unit !== 'pct' ? '$0' : '0') : unit === 'pct' ? `${text}%` : displayUnit === 'usd' ? `$${text}` : text}
          </output>
          <div className="hb-unit" role="group" aria-label="Unit">
            {(['bb', 'pct'] as const).map((u) => (
              <button key={u} type="button" className="focus-ring" aria-pressed={unit === u} onClick={() => onUnit(u)}>
                {u === 'bb' ? unitShort(displayUnit) : '% pot'}
              </button>
            ))}
          </div>
          <button type="button" className="hb-sheet-x focus-ring" aria-label="Close" onClick={close}>
            <X className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
        <div className="hb-sheet-grid">
          <div className="hb-keys">
            {KEYS.map((key) => (
              <button key={key} type="button" className="hb-key focus-ring" data-key={key} aria-label={key === 'del' ? 'Delete' : undefined} onClick={() => onKey(key)}>
                {key === 'del' ? '\u232b' : key}
              </button>
            ))}
          </div>
          <div className="hb-sheet-side">
            <p className="hb-sheet-hint" aria-live="polite">
              {hint}
            </p>
            <button type="button" className="hb-btn hb-sheet-confirm btn-metal focus-ring" disabled={!confirmOk} onClick={onConfirm}>
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
