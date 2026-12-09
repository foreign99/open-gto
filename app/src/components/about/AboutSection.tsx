import type { ReactNode } from 'react';
import './about.css';

interface AboutSectionProps {
  id: string;
  title: string;
  /** The section's place in the page, shown as a small numeral over the title. */
  number: number;
  children: ReactNode;
}

/** A text link: champagne with a faint underline that firms up on hover. */
export const LINK_CLASS =
  'focus-ring pointer-coarse:py-3 rounded-sm font-medium text-[var(--brand-primary)] underline decoration-[rgb(214_188_139/0.35)] decoration-1 underline-offset-[3px] transition-colors hover:text-[var(--brand-hover)] hover:decoration-[var(--brand-hover)]';

/** One titled section of the About page. */
export function AboutSection({ id, title, number, children }: AboutSectionProps) {
  return (
    <section aria-labelledby={id} className="about-section">
      <p aria-hidden="true" className="font-mono text-xs font-medium tracking-[0.08em] text-[var(--brand-primary)]">
        {String(number).padStart(2, '0')}
      </p>
      <h2
        id={id}
        tabIndex={-1}
        className="display mt-3 text-[1.75rem] text-[var(--ink-primary)] sm:text-[2rem]"
      >
        {title}
      </h2>
      <div className="about-prose mt-5 space-y-4 text-base leading-[1.7] text-[var(--ink-muted)]">
        {children}
      </div>
    </section>
  );
}

interface ExternalLinkProps {
  href: string;
  children: ReactNode;
}

export function ExternalLink({ href, children }: ExternalLinkProps) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={LINK_CLASS}>
      {children}
    </a>
  );
}
