import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Called when Escape is pressed. Return true to keep the dialog open (something inside handled it). */
  onEscape?: () => boolean;
  children: ReactNode;
}

/**
 * A modal dialog on the native element: focus stays inside while it is open and goes back to
 * the button that opened it. A sheet from the bottom on phones, a centred panel on wide screens.
 */
export function Modal({ open, onClose, title, onEscape, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect, so the dialog is open (and visible) before any child's effect runs. A child
  // that moves focus on mount, like the card grid, would otherwise focus a hidden element and lose it.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  // A click on the dimmed backdrop lands on the dialog element itself, not on its content.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const closeOnBackdrop = (event: MouseEvent) => {
      if (event.target === element) onClose();
    };
    element.addEventListener('click', closeOnBackdrop);
    return () => element.removeEventListener('click', closeOnBackdrop);
  }, [onClose]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="explore-dialog"
      onCancel={(event) => {
        if (onEscape?.()) event.preventDefault();
      }}
      onClose={onClose}
    >
      {open && (
        <>
          <div className="explore-dialog-head">
            <h2 id={titleId} className="explore-dialog-title">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label="Close" className="explore-dialog-close focus-ring">
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div className="explore-dialog-body">{children}</div>
        </>
      )}
    </dialog>
  );
}
