import { ISSUES_URL, SOURCE_REPO_URL } from './about/format';
import { LINK_CLASS } from './about/AboutSection';
import { routeHref } from '../shell/routes';

/** Page footer: licence, source, feedback, where the answers come from, and the study-only line. */
export function Footer() {
  return (
    <footer className="mt-8 w-full border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="flex w-full flex-col gap-3 px-4 py-5 text-sm text-[var(--ink-muted)] sm:px-6 lg:px-8">
        <p>Study tool only. Do not use it during live or online play.</p>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <li>Licensed under AGPL-3.0</li>
          <li>
            <a href={SOURCE_REPO_URL} target="_blank" rel="noreferrer" className={LINK_CLASS}>
              Source on GitHub
            </a>
          </li>
          <li>
            <a href={ISSUES_URL} target="_blank" rel="noreferrer" className={LINK_CLASS}>
              Feedback and issues
            </a>
          </li>
          <li>
            <a href={routeHref('/about')} className={LINK_CLASS}>
              How the answers are computed
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
