import { describe, expect, it } from 'vitest';
import { offerAnnouncement, offerTitle } from '../src/components/drill/OfferCard';

describe('the struggle offer in words', () => {
  it('counts the real misses, from three to five', () => {
    expect(offerTitle(3)).toBe('Three misses in the last five hands.');
    expect(offerTitle(4)).toBe('Four misses in the last five hands.');
    expect(offerTitle(5)).toBe('Five misses in the last five hands.');
  });

  it('tells a screen reader the link is in this result without saying where', () => {
    // On a desktop the card sits above "Next hand", on a phone below it, and in reading order
    // always before it, so any direction would be wrong somewhere.
    const line = offerAnnouncement(3);
    expect(line.startsWith('Three misses in the last five hands. ')).toBe(true);
    expect(line).toContain('Start from the basics');
    expect(line).not.toMatch(/\b(below|above|under|over)\b/i);
  });
});
