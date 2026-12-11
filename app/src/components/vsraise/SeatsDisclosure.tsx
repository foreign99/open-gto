import type { ReactNode } from 'react';
import { useMediaQuery } from '../../shell/useMediaQuery';
import '../../styles/vs-raise.css';

const STACKED_QUERY = '(max-width: 1099px)';

interface SeatsDisclosureProps {
  /** The spot in a few words, such as "BB vs BTN", shown on the closed summary. */
  current: string;
  children: ReactNode;
}

/**
 * The spot and seat pickers. On a phone or tablet they sit in a closed "Change seats" disclosure,
 * so the chart is not pushed a screen down the page; the table above already shows the seats and
 * the heading names them. On a wide screen they are plain and always open.
 */
export function SeatsDisclosure({ current, children }: SeatsDisclosureProps) {
  const isStacked = useMediaQuery(STACKED_QUERY);
  if (!isStacked) return <>{children}</>;
  return (
    <details className="pf-seats-disclosure">
      <summary className="focus-ring">
        <span>Change seats</span>
        <span className="pf-seats-current">{current}</span>
      </summary>
      <div className="pf-seats-body">{children}</div>
    </details>
  );
}
