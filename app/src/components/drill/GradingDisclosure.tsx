import { ChevronUp } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { GradeKey } from './GradeKey';

/**
 * "How answers are graded" as a button that opens the grade key in a small panel above it.
 * Escape or a click anywhere else closes it; Escape puts focus back on the button.
 */
export function GradingDisclosure() {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="practise-grading">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className="practise-link focus-ring"
      >
        How answers are graded
        <ChevronUp className="practise-grading-chevron" aria-hidden="true" />
      </button>
      {isOpen && (
        <div id={panelId} role="region" aria-label="How answers are graded" className="practise-grading-panel panel">
          <GradeKey />
        </div>
      )}
    </div>
  );
}
