import { Layers } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { routeHref } from '../../shell/routes';
import '../../styles/basics-entry.css';

/** The text on every entry into the common spots. */
export const SPOTS_ENTRY_LABEL = 'Common spots';

interface SpotsEntryProps {
  /** A quiet button with the icon, or a text link. */
  variant: 'button' | 'text';
  helper?: ReactNode;
  fill?: boolean;
  label?: string;
  /** Runs when the link is followed, for example to close a drawer. */
  onOpen?: () => void;
}

/** A way into the common spots. It is a real link, so middle click and copy link work. */
export function SpotsEntry({ variant, helper, fill = false, label = SPOTS_ENTRY_LABEL, onOpen }: SpotsEntryProps) {
  const helperId = useId();
  const link = (
    <a
      href={routeHref('/spots')}
      aria-describedby={helper ? helperId : undefined}
      onClick={onOpen}
      className={`focus-ring ${variant === 'button' ? 'btn-quiet basics-entry-btn' : 'basics-entry-text'}`}
    >
      <Layers aria-hidden="true" />
      {label}
    </a>
  );
  if (variant === 'text' && !helper) return link;
  return (
    <div className="basics-entry" data-fill={fill || undefined}>
      {link}
      {helper && (
        <p id={helperId} className="basics-entry-helper">
          {helper}
        </p>
      )}
    </div>
  );
}
