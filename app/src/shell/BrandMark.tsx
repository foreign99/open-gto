import { PRODUCT_NAME, TAGLINE } from '../lib/brand';

/** Top-left corners of the five squares, on a 2 by 3 grid with the bottom-right cell left empty. */
const SQUARES: readonly (readonly [number, number])[] = [
  [0, 0],
  [10, 0],
  [0, 10],
  [10, 10],
  [0, 20],
];

/** The four-point spark, up and to the right of the squares. */
const SPARK =
  'M26 0c.7 3.9 1.6 4.8 5.5 5.5-3.9.7-4.8 1.6-5.5 5.5-.7-3.9-1.6-4.8-5.5-5.5 3.9-.7 4.8-1.6 5.5-5.5z';

/** The logo on its own: five ivory squares and a champagne spark. Decorative, never read out. */
export function LogoMark({ className = 'h-6 w-auto' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 28" className={className} aria-hidden="true" focusable="false">
      <g fill="var(--ink-primary)">
        {SQUARES.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="8" height="8" rx="1.8" />
        ))}
      </g>
      <path d={SPARK} fill="var(--brand-primary)" />
    </svg>
  );
}

interface BrandMarkProps {
  className?: string;
  /** Adds the tagline under the wordmark. Used in the landing page footer. */
  withTagline?: boolean;
}

/**
 * The logo and the wordmark, set in capitals in the mono face. The link to the landing page
 * is added by the caller (see AppShell).
 */
export function BrandMark({ className = '', withTagline = false }: BrandMarkProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={withTagline ? 'h-10 w-auto' : 'h-6 w-auto'} />
      <span className="flex flex-col">
        <span
          className={`font-wordmark font-semibold whitespace-nowrap uppercase tracking-[0.14em] ${withTagline ? 'text-xl' : 'text-base'}`}
        >
          {PRODUCT_NAME}
        </span>
        {withTagline && (
          <span className="text-sm font-medium text-[var(--brand-primary)]">{TAGLINE}</span>
        )}
      </span>
    </span>
  );
}
