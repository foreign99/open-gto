import type { MouseEvent } from 'react';
import { RELEASE_STAGE, type ReleaseStage } from '../lib/brand';
import { requestSection, takeRequestedSection } from './pending-section';
import { routeHref } from './routes';
import '../styles/shell.css';

/** The id of the About section the badge leads to. */
export const BETA_SECTION_ID = 'beta';

function openBetaSection(event: MouseEvent<HTMLAnchorElement>) {
  // Routes are hash routes: ask About to open at the section when it mounts. When About is
  // already open nothing mounts, so scroll to the section here and drop the request.
  requestSection(BETA_SECTION_ID);
  const heading = document.getElementById(BETA_SECTION_ID);
  if (!heading) return;
  event.preventDefault();
  takeRequestedSection();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  heading.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  heading.focus({ preventScroll: true });
}

/**
 * A small "Beta" pill next to the wordmark, a link to the About section that says what beta
 * means. It shows while the release stage is 'beta'.
 */
export function BetaBadge({ stage = RELEASE_STAGE }: { stage?: ReleaseStage }) {
  if (stage !== 'beta') return null;
  return (
    <a href={routeHref('/about')} aria-label="Beta: what that means" onClick={openBetaSection} className="beta-badge focus-ring">
      Beta
    </a>
  );
}
