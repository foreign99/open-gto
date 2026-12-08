import type { ReactNode } from 'react';

interface AboutSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

export const LINK_CLASS =
  'focus-ring pointer-coarse:py-3 font-medium text-[var(--brand-primary)] underline underline-offset-2 hover:text-[var(--brand-hover)]';

/** One titled section of the About page. */
export function AboutSection({ id, title, children }: AboutSectionProps) {
  return (
    <section aria-labelledby={id} className="border-t border-[var(--border-hairline)] py-8">
      <h2 id={id} className="text-xl font-bold tracking-tight">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-base leading-relaxed text-[var(--ink-muted)]">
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
