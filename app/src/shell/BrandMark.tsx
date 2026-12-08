import { PRODUCT_NAME } from '../lib/brand';

interface BrandMarkProps {
  className?: string;
}

/**
 * The product brand mark: a plain wordmark for now.
 *
 * LOGO SLOT: when the logo is ready, render it in the marked place below, before the
 * wordmark (or instead of it). Nothing else in the app depends on what this renders, and the
 * link to the landing page is added by the caller (see AppShell).
 */
export function BrandMark({ className = '' }: BrandMarkProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {/* LOGO SLOT: drop the logo component here. */}
      <span className="text-base font-bold tracking-tight">{PRODUCT_NAME}</span>
    </span>
  );
}
