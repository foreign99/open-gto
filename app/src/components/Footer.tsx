import {
  FEEDBACK_LINK_LABEL,
  FEEDBACK_URL,
  SOURCE_URL,
  SUPPORT_ENABLED,
  SUPPORT_LINK_LABEL,
  SUPPORT_URL,
} from '../lib/brand';
import { routeHref } from '../shell/routes';

/**
 * Page footer: one quiet line. The study-only note on the left; About, what's next, feedback and the source
 * link on the right. The source link stays on every page because the app is AGPL-3.0.
 */
export function Footer({ supportEnabled = SUPPORT_ENABLED }: { supportEnabled?: boolean } = {}) {
  return (
    <footer className="shell-foot mt-10 w-full border-t border-[var(--border-hairline)]">
      <div className="page flex flex-col gap-2 py-5 text-[0.8125rem] text-[var(--ink-faint)] sm:flex-row sm:items-center sm:justify-between">
        <p>Study tool only. Do not use it during live or online play.</p>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <li>
            <a href={routeHref('/about')} className="focus-ring inline-flex min-h-10 items-center rounded">
              How the answers are computed
            </a>
          </li>
          <li>
            <a href={routeHref('/next')} className="focus-ring inline-flex min-h-10 items-center rounded">
              What's next
            </a>
          </li>
          <li>
            <a
              href={FEEDBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={FEEDBACK_LINK_LABEL}
              className="focus-ring inline-flex min-h-10 items-center rounded"
            >
              Feedback
            </a>
          </li>
          {supportEnabled && (
            <li>
              <a
                href={SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={SUPPORT_LINK_LABEL}
                className="focus-ring inline-flex min-h-10 items-center rounded"
              >
                Support
              </a>
            </li>
          )}
          <li>
            <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="focus-ring inline-flex min-h-10 items-center rounded">
              Source (AGPL-3.0)
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
