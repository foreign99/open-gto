import { GraduationCap } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { ladderIds } from '../../lib/basics';
import { loadBasicsProgress } from '../../lib/basics-progress';
import { entryTarget, type EntryScreen, type EntryTarget } from '../../lib/basics-entry';
import { opensInThisTab } from '../../shell/link-click';
import '../../styles/basics-entry.css';

/** The text on every entry button, unless the screen has its own words. */
export const ENTRY_LABEL = 'Start from the basics';

/**
 * Where this screen's entry opens, or null when there are no lessons yet. Read once when the
 * screen opens: a lesson passed in another tab shows the next time the screen is visited.
 */
export function useEntryTarget(screen: EntryScreen): EntryTarget | null {
  const [progress] = useState(loadBasicsProgress);
  return useMemo(() => entryTarget(screen, ladderIds(), progress), [screen, progress]);
}

interface BasicsEntryProps {
  screen: EntryScreen;
  /** A quiet button with the cap icon, or a text link. */
  variant: 'button' | 'text';
  /** The link text. Defaults to "Start from the basics". */
  label?: string;
  /** A muted line under a button. */
  helper?: ReactNode;
  /**
   * Runs when the link is followed in this tab, before the browser moves, for example to save a
   * return ticket. Not run for a click that opens a new tab.
   */
  onOpen?: (target: EntryTarget) => void;
  /** A button that takes the full width of its container. */
  fill?: boolean;
}

/** An entry into the basics. It is a real link, so middle click and copy link work. */
export function BasicsEntry({ screen, variant, label = ENTRY_LABEL, helper, onOpen, fill = false }: BasicsEntryProps) {
  const target = useEntryTarget(screen);
  const helperId = useId();
  if (!target) return null;
  const link = (
    <a
      href={target.href}
      aria-describedby={helper ? helperId : undefined}
      onClick={(event) => {
        if (opensInThisTab(event)) onOpen?.(target);
      }}
      className={`focus-ring ${variant === 'button' ? 'btn-quiet basics-entry-btn' : 'basics-entry-text'}`}
    >
      <GraduationCap aria-hidden="true" />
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
