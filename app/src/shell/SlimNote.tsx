import type { ReactNode } from 'react';

interface SlimNoteProps {
  /** `warn` is the amber dot of the placeholder notice; `info` is the quiet dot of a chart note. */
  tone?: 'warn' | 'info';
  /** Set to "status" for a notice that appears or changes while the page is open. */
  role?: 'status';
  className?: string;
  children: ReactNode;
}

/** The slim one-line style used beside charts: a small dot and a few words in muted ink. */
export function SlimNote({ tone = 'warn', role, className = '', children }: SlimNoteProps) {
  const dot = tone === 'warn' ? 'notice-dot' : 'notice-dot notice-dot-info';
  return (
    <div role={role} className={`flex items-start gap-2.5 text-[0.8125rem] leading-snug text-[var(--ink-muted)] ${className}`}>
      <span className={`${dot} mt-[0.3rem]`} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
