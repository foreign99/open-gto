import { IN_REVIEW_NOTE } from '../../lib/vs-raise-labels';
import '../../styles/vs-raise.css';

/**
 * A calm, always-visible note for charts from a solve that is still being checked. Plain text in
 * the page flow (not a live region), so a screen reader reads it once, in reading order.
 */
export function ReviewNote({ className }: { className?: string }) {
  return <p className={className ? `vr-review-note ${className}` : 'vr-review-note'}>{IN_REVIEW_NOTE}</p>;
}
