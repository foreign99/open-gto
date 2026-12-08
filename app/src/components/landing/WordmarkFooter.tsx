import { PRODUCT_NAME } from '../../lib/brand';

/** The oversized, low-contrast wordmark that bleeds off the bottom of the page. */
export function WordmarkFooter() {
  return (
    <footer className="landing-footer">
      <p className="mx-auto max-w-6xl px-4 text-sm text-[var(--ink-muted)] sm:px-6">
        Free and open source, under the AGPL-3.0 licence. For study only: please do not use it
        during live or online play.
      </p>
      <div className="landing-wordmark" aria-hidden="true">
        {PRODUCT_NAME.toUpperCase()}
      </div>
    </footer>
  );
}
