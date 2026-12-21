import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import '../../styles/frame.css';

export interface SpotMenuItem {
  id: string;
  label: string;
  /** A small heading line above this item and the ones after it. */
  group?: string;
  current?: boolean;
}

export interface SetupChipProps {
  /** The setup in one line, such as "Cash 100bb · 6 players · opens to 2.5bb". */
  summary: string;
  /** What the Change control opens: table size and raise size. */
  settings: ReactNode;
  /** The name of the settings group, for screens whose settings are not table size and raise size. */
  settingsLabel?: string;
  /** Shortcuts to common spots. */
  spots: readonly SpotMenuItem[];
  onSpot: (id: string) => void;
  /** At the right end of the row: the tabs of the screen and its own buttons. */
  end?: ReactNode;
}

/** Closes an open popover on Escape (focus goes back to its button) and on a press outside it. */
function useDismiss(open: boolean, close: () => void, box: React.RefObject<HTMLElement | null>, button: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Escape inside a dialog opened from the popover closes the dialog, not the popover.
      if (event.target instanceof Element && event.target.closest('dialog, [role="dialog"]')) return;
      close();
      button.current?.focus();
    };
    const onPress = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || box.current?.contains(event.target)) return;
      // A dialog opened from inside the popover sits outside it; pressing in it is not a press away.
      if (event.target instanceof Element && event.target.closest('dialog, [role="dialog"]')) return;
      close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [open, close, box, button]);
}

const PHONE = '(max-width: 639px)';

/**
 * On a phone the popover covers the chart: once a choice is made in it, it closes. A group marked
 * data-keep-open is a step of a longer choice, so the popover stays open after it. The close waits
 * a tick so the control's own handler runs first.
 */
function useCloseAfterChoice(open: boolean, box: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const node = box.current;
    if (!open || !node) return;
    const onEvent = (event: Event) => {
      if (!window.matchMedia(PHONE).matches || !(event.target instanceof Element)) return;
      const picked =
        event.type === 'change' ? event.target.matches('input[type="radio"], input[type="checkbox"], select') : event.target.closest('.of-pop button[aria-pressed]') !== null && event.target.closest('[data-keep-open]') === null;
      if (picked) window.setTimeout(close, 0);
    };
    node.addEventListener('change', onEvent);
    node.addEventListener('click', onEvent);
    return () => {
      node.removeEventListener('change', onEvent);
      node.removeEventListener('click', onEvent);
    };
  }, [open, box, close]);
}

function Change({ settings, label }: { settings: ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, box, button);
  useCloseAfterChoice(open, box, close);
  return (
    <span ref={box} className="of-menu">
      <button ref={button} type="button" className="of-btn focus-ring" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Change
      </button>
      {open && (
        <div id={id} role="group" aria-label={label} className="of-pop">
          {settings}
        </div>
      )}
    </span>
  );
}

function Spots({ spots, onSpot }: Pick<SetupChipProps, 'spots' | 'onSpot'>) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useDismiss(open, () => setOpen(false), box, button);
  if (spots.length === 0) return null;
  return (
    <div ref={box} className="of-menu">
      <button ref={button} type="button" className="of-btn focus-ring" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Spots
      </button>
      {open && (
        <div id={id} role="group" aria-label="Spots" className="of-pop of-pop-list">
          {spots.map((item, index) => (
            <div key={item.id} className="contents">
              {item.group && item.group !== spots[index - 1]?.group && <p className="of-pop-group m-0">{item.group}</p>}
              <button
                type="button"
                className="of-pop-item focus-ring"
                aria-pressed={item.current === true}
                onClick={() => {
                  setOpen(false);
                  onSpot(item.id);
                }}
              >
                {item.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The slim setup row: one chip that states the setup with a Change control, and the Spots menu. */
export function SetupChip({ summary, settings, settingsLabel = 'Table settings', spots, onSpot, end }: SetupChipProps) {
  return (
    <div className="of-setup">
      <span className="of-chip">
        <span>{summary}</span>
        <Change settings={settings} label={settingsLabel} />
      </span>
      <Spots spots={spots} onSpot={onSpot} />
      {end && <div className="of-setup-end">{end}</div>}
    </div>
  );
}
