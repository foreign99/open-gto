import { Play } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { HAND_PLAY_PARAM, routeHref } from '../../shell/routes';
import '../../styles/basics-entry.css';

/** The text on every entry into Play a hand. */
export const HAND_PLAY_ENTRY_LABEL = 'Play a hand';

/** A way into Play a hand. It is a real link, so middle click and copy link work. */
export function HandPlayEntry({ helper, fill = false }: { helper?: ReactNode; fill?: boolean }) {
  const helperId = useId();
  return (
    <div className="basics-entry" data-fill={fill || undefined}>
      <a
        href={routeHref('/learn', HAND_PLAY_PARAM)}
        aria-describedby={helper ? helperId : undefined}
        className="focus-ring btn-quiet basics-entry-btn"
      >
        <Play aria-hidden="true" />
        {HAND_PLAY_ENTRY_LABEL}
      </a>
      {helper && (
        <p id={helperId} className="basics-entry-helper">
          {helper}
        </p>
      )}
    </div>
  );
}
