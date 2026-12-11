import { useState } from 'react';
import '../styles/shell.css';

/** The key the dismissal is kept under. The e2e fixture seeds the same key. */
export const PHONE_NOTE_KEY = 'gto-libre.phoneNoteDismissed.v1';

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(PHONE_NOTE_KEY) === '1';
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    window.localStorage.setItem(PHONE_NOTE_KEY, '1');
  } catch {
    // No storage: the notice stays hidden for this visit only.
  }
}

/**
 * A slim notice under the top bar on phone-width screens only (CSS hides it from the width where
 * the top navigation appears, and in print). It is a plain region, read once, not a live region.
 */
export function PhoneNote() {
  const [hidden, setHidden] = useState(wasDismissed);
  if (hidden) return null;
  return (
    <section aria-label="Phone layout" className="phone-note">
      <p>The phone layout is still catching up. For now GTO Libre works best on a computer or tablet.</p>
      <button
        type="button"
        className="phone-note-button focus-ring"
        onClick={() => {
          remember();
          setHidden(true);
        }}
      >
        Got it
      </button>
    </section>
  );
}
